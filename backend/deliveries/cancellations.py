"""Customer cancellation, dispatch queue and test-only Paystack reconciliation."""
import secrets

from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST

from . import gateway
from .customers import account, summary
from .dashboard import detail, staff_api
from .models import Checkout, Delivery, Payment, Refund, Status
from .settlement import additional_charges, payment_data
from .views import CANCELLATION_REASONS, error, parse_request, save_transition


@never_cache
@require_POST
@transaction.atomic
def cancel(request):
    owner = account(request.user)
    if not owner:
        return error('Sign in as the booking customer.', 401)
    data = parse_request(request, 25)
    if isinstance(data, HttpResponse):
        return data
    if set(data) != {'number', 'expected', 'reason'} or data['reason'] not in CANCELLATION_REASONS:
        return error('Select a cancellation reason.')
    order = Delivery.objects.select_for_update().filter(
        number=data['number'], customer=owner).first()
    if not order:
        return error('Delivery not found.', 404)
    if order.status == Status.CANCELLED:
        return JsonResponse(summary(order))
    if order.status not in (Status.RECEIVED, Status.CONFIRMED):
        return error('Pickup has already happened. Contact dispatch for help.', 409)
    if order.status != data['expected']:
        return error('Delivery status changed. Reopen the delivery and confirm again.', 409)
    problem = save_transition(order, {'status': Status.CANCELLED, 'reason': data['reason']}, request.user)
    if problem is not None:
        return problem
    return JsonResponse(summary(order))


def queue(data):
    orders = Delivery.objects.filter(status=Status.CANCELLED).select_related(
        'payment__refund__approved_by').prefetch_related('events').order_by('-updated_at', '-pk')
    term = data.get('q', '').strip()[:100]
    if term:
        orders = orders.filter(Q(number__icontains=term) | Q(name__icontains=term)
                               | Q(payment__refund__reference__icontains=term))
    done = Q(payment__refund__state=Refund.State.PROCESSED)
    active = Q(payment__refund__state__in=[Refund.State.PENDING, Refund.State.PROCESSING,
                                           Refund.State.SUBMITTING])
    extra = Q(payment__pk__in=additional_charges())
    done &= ~extra
    active &= ~extra
    pending = Checkout.objects.filter(state__in=['pending', 'starting']).values('payment_id')
    check = (Q(payment__paid_at__isnull=False) | Q(payment__review=True)
             | Q(payment__pk__in=pending))
    groups = {'action': check & ~done & ~active, 'progress': active, 'done': done,
              'unpaid': ~check}
    counts = orders.aggregate(**{k: Count('pk', filter=v) for k, v in groups.items()})
    if data.get('status') in groups:
        orders = orders.filter(groups[data['status']])
    page = Paginator(orders, 12).get_page(data.get('page', '1')[:8])
    rows = []
    for order in page:
        event = next((e for e in order.events.all() if e.status == Status.CANCELLED), None)
        rows.append({'id': order.pk, 'number': order.number, 'name': order.name,
                     'time': order.updated_at, 'reason': event.cancellation_reason if event else '',
                     'payment': payment_data(order, staff=True)})
    return {'rows': rows, 'page': page.number, 'pages': page.paginator.num_pages,
            'total': page.paginator.count, 'groups': counts}


def eligible(payment):
    if (payment.delivery.status != Status.CANCELLED or not payment.paid_at or not payment.amount
            or payment.method != Payment.Method.MOMO or hasattr(payment, 'refund')):
        return None
    # Ambiguous charges and reversals require investigation outside this workflow.
    attempts = list(payment.attempts.exclude(state__in=['failed', 'abandoned'])[:2])
    if len(attempts) != 1 or attempts[0].state != 'success':
        return None
    return attempts[0]


def sync(refund, *, create=False):
    # External calls are always outside SQLite's write transaction.
    try:
        status = gateway.refund_status(refund, create=create)
    except gateway.GatewayError:
        if create:
            Refund.objects.filter(pk=refund.pk, state=Refund.State.SUBMITTING).update(
                state=Refund.State.UNKNOWN, updated_at=timezone.now())
        raise
    with transaction.atomic():
        row = Refund.objects.select_for_update().get(pk=refund.pk)
        if row.state == Refund.State.PROCESSED:
            return
        if row.state != refund.state and status != Refund.State.PROCESSED:
            return  # A newer lookup or webhook won the race.
        if row.state in (Refund.State.PROCESSING, Refund.State.FAILED) and status == 'pending':
            return
        row.state = status
        if status == Refund.State.PROCESSED:
            row.processed_at = timezone.now()
        row.save(update_fields=['state', 'processed_at', 'updated_at'])


def webhook(payload):
    if not isinstance(payload, dict):
        return HttpResponse(status=400)
    reference = payload.get('refund_reference') or payload.get('reference')
    transaction_ref = payload.get('transaction_reference')
    rows = Refund.objects.select_related('checkout')
    if isinstance(transaction_ref, str) and transaction_ref:
        rows = rows.filter(checkout__reference=transaction_ref)
    elif isinstance(reference, str) and reference:
        rows = rows.filter(reference=reference)
    else:
        return HttpResponse()
    row = rows.first()
    if row and row.state != Refund.State.PROCESSED:
        try:
            sync(row)  # Signed event triggers an independent provider lookup.
        except gateway.GatewayError:
            return HttpResponse(status=503)
    return HttpResponse()


@staff_api
@require_POST
def manage(request, pk):
    if not request.user.has_perm('deliveries.change_refund'):
        return error('You cannot manage refunds.', 403)
    data = parse_request(request, 30)
    if isinstance(data, HttpResponse):
        return data
    payment = Payment.objects.select_related('delivery').filter(delivery_id=pk).first()
    if not payment or payment.delivery.status != Status.CANCELLED:
        return error('No cancelled payment found.', 404)
    if not gateway.enabled():
        return error('Configure Paystack test mode before checking refunds.', 409)
    if data == {'action': 'check'}:
        row = getattr(payment, 'refund', None)
        if not row:
            return error('There is no refund to check.', 409)
        if row.state != Refund.State.PROCESSED:
            try:
                sync(row)
            except gateway.GatewayError:
                return error('Paystack could not confirm the refund. Check its reference before retrying.', 502)
    elif data.get('action') == 'approve' and set(data) == {'action', 'amount', 'reference'}:
        attempt = eligible(payment)
        if (not attempt or data['amount'] != format(payment.amount, '.2f')
                or data['reference'] != attempt.reference):
            return error('The charge changed or is not eligible. Reopen this delivery.', 409)
        try:
            tx_id = gateway.refundable_transaction(attempt)
        except gateway.GatewayError:
            return error('Unable to confirm the original test payment. No refund was submitted.', 502)
        with transaction.atomic():
            locked = Payment.objects.select_for_update().get(pk=payment.pk)
            current = eligible(locked)
            if not current or current.pk != attempt.pk or locked.amount != payment.amount:
                return error('Payment changed. Refresh the delivery.', 409)
            row = Refund.objects.create(payment=locked, checkout=current,
                                        reference='pr-refund-' + secrets.token_hex(16),
                                        transaction_id=tx_id, amount=locked.amount,
                                        approved_by=request.user)
        try:
            sync(row, create=True)
        except gateway.GatewayError:
            # Keep the reservation even when the network dropped after a successful POST.
            # A second approval must never issue a second refund.
            pass
    else:
        return error('Choose a valid refund action.')
    return JsonResponse(detail(Delivery.objects.get(pk=pk), request.user))
