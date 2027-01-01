"""Customer checkout, signed gateway events and staff reconciliation."""
import json
import re
import secrets
from datetime import timedelta
from decimal import Decimal

from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse, JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from . import gateway
from .dashboard import detail, staff_api
from .models import Checkout, Delivery, Payment, Status
from .settlement import additional_charges, payment_data
from .views import error, parse_request


def ledger(data):
    rows = Payment.objects.select_related('delivery', 'collected_by').order_by('-pk')
    term = data.get('q', '').strip()[:100]
    if term:
        rows = rows.filter(Q(delivery__number__icontains=term)
                           | Q(attempts__reference__icontains=term)).distinct()
    category = data.get('status')
    cancelled = Q(delivery__status=Status.CANCELLED)
    review = Q(review=True) | (cancelled & Q(paid_at__isnull=False))
    refunded = Q(refund__state='processed')
    progress = Q(refund__state__in=['pending', 'processing', 'submitting'])
    extra = Q(pk__in=additional_charges())
    refunded &= ~extra
    progress &= ~extra
    review &= ~refunded & ~progress
    if category == 'refunded':
        rows = rows.filter(refunded)
    elif category == 'refunding':
        rows = rows.filter(progress)
    elif category == 'review':
        rows = rows.filter(review)
    elif category == 'paid':
        rows = rows.exclude(review | cancelled).filter(paid_at__isnull=False)
    elif category == 'due':
        rows = rows.exclude(review | cancelled).filter(paid_at=None, amount__isnull=False)
    elif category == 'quote':
        rows = rows.exclude(cancelled).filter(amount=None)
    if data.get('service') in Payment.Method.values:
        rows = rows.filter(method=data['service'])
    pages = Paginator(rows, 12)
    page = pages.get_page(data.get('page', '1')[:9])
    return {'rows': [{'id': p.delivery_id, 'number': p.delivery.number, 'service': p.delivery.type,
                      **payment_data(p.delivery, staff=True)} for p in page],
            'total': pages.count, 'page': page.number, 'pages': pages.num_pages}


def verify(attempt):
    # Never hold the SQLite write lock during an external request.
    state = gateway.verified_state(attempt)
    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(pk=attempt.payment_id)
        locked = Checkout.objects.select_for_update().get(pk=attempt.pk)
        if locked.state == 'success' and state != 'reversed':
            return
        if locked.state == 'reversed' or state == 'pending':
            return
        locked.state = state
        locked.verified_at = timezone.now()
        locked.url = ''
        locked.save(update_fields=['state', 'verified_at', 'url'])
        if state == 'success':
            if payment.paid_at or payment.delivery.status == Status.CANCELLED:
                payment.review = True
            payment.paid_at = payment.paid_at or locked.verified_at
        elif state == 'reversed':
            payment.review = True
        payment.save(update_fields=['review', 'paid_at'])


def initialize(order, email):
    with transaction.atomic():
        payment = Payment.objects.select_for_update().get(delivery_id=order.pk)
        if (payment.delivery.status == Status.CANCELLED or payment.method != 'momo'
                or payment.paid_at or payment.review or not payment.amount):
            return error('This delivery is not available for checkout.', 409)
        if not gateway.enabled() or payment.pesewas < 10:
            return error('Mobile Money is unavailable for this payment. Contact dispatch.', 409)
        attempt = payment.attempts.filter(state__in=['starting', 'pending']).first()
        if attempt and attempt.state == 'starting':
            if timezone.now() - attempt.created_at < timedelta(seconds=45):
                return error('Checkout is being prepared. Try again shortly.', 409)
            attempt.state = 'failed'
            attempt.save(update_fields=['state'])
            attempt = None
        if not attempt:
            try:
                validate_email(email)
            except ValidationError:
                return error('Enter an email address for the Paystack receipt.')
            attempt = Checkout.objects.create(payment=payment, reference='PR-' + secrets.token_hex(18))
    if attempt.state == 'pending':
        # Resume the same checkout, never initialize two for the same pending transfer.
        verify(attempt)
        attempt.refresh_from_db()
        url = attempt.url
    else:
        try:
            url = gateway.initialize(attempt, email)
        except gateway.GatewayError:
            Checkout.objects.filter(pk=attempt.pk, state='starting').update(state='failed')
            raise
        if not Checkout.objects.filter(pk=attempt.pk, state='starting').update(state='pending', url=url):
            url = ''
    order.refresh_from_db()
    info = payment_data(order)
    return JsonResponse({'number': order.number, 'payment': info,
                         'checkout': url if info['state'] == 'pending' else ''})


@never_cache
@require_POST
def customer(request):
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    if data.keys() - {'number', 'action', 'phone', 'email'}:
        return error('Unexpected payment field.')
    action = data.get('action', 'status')
    if action not in ('start', 'status', 'check'):
        return error('Choose a payment action.')
    order = Delivery.objects.filter(number=data.get('number', ''), payment__isnull=False).first()
    if not order:
        return error('Payment unavailable.', 404)
    if order.customer_id:
        from .customers import account
        owner = account(request.user)
        if not owner or owner.pk != order.customer_id:
            return JsonResponse({'number': order.number, 'locked': True, 'signIn': True})
    elif order.pk not in request.session.get('bookings', []):
        phone = re.sub(r'[\s()-]', '', data.get('phone', ''))
        if not phone:
            return JsonResponse({'number': order.number, 'locked': True})
        key = f'payment-access:{order.pk}:{request.META.get("REMOTE_ADDR", "")}'
        if not cache.add(key, 1, timeout=60) and cache.incr(key) > 6:
            return error('Too many attempts. Try again in a minute.', 429)
        if phone != order.phone:
            return error('Enter the phone number used to book this delivery.')
        cache.delete(key)
        grant(request, order)
    try:
        if action == 'start':
            return initialize(order, data.get('email', '').strip())
        if action == 'check' and order.payment.method == 'momo':
            attempt = order.payment.attempts.filter(state='pending').first()
            if attempt:
                verify(attempt)
                order.refresh_from_db()
    except gateway.GatewayError:
        return error('Paystack could not confirm this request. Check the payment before trying again.', 502)
    return JsonResponse({'number': order.number, 'payment': payment_data(order)})


def grant(request, order):
    ids = [pk for pk in request.session.get('bookings', []) if pk != order.pk]
    request.session['bookings'] = [*ids[-9:], order.pk]


@never_cache
@require_GET
def returned(request):
    # Only the verify endpoint or a verified webhook can confirm payment.
    return redirect('/#payment-return')


@csrf_exempt
@require_POST
def webhook(request):
    try:
        size = int(request.META.get('CONTENT_LENGTH') or 0)
    except ValueError:
        return HttpResponse(status=400)
    if size > 256000:
        return HttpResponse(status=413)
    if not gateway.signed(request.body, request.headers):
        return HttpResponse(status=401)
    try:
        event = json.loads(request.body)
        if str(event.get('event', '')).startswith('refund.'):
            from .cancellations import webhook as refund_webhook
            return refund_webhook(event.get('data'))
        if event.get('event') != 'charge.success':
            return HttpResponse()
        ref = event['data']['reference']
        if not isinstance(ref, str):
            return HttpResponse(status=400)
    except (KeyError, TypeError, ValueError, AttributeError, RecursionError):
        return HttpResponse(status=400)
    attempt = Checkout.objects.select_related('payment').filter(reference=ref).first()
    if attempt and attempt.state != 'success':
        try:
            verify(attempt)
        except gateway.GatewayError:
            return HttpResponse(status=503)
        attempt.refresh_from_db()
        if attempt.state not in ('success', 'reversed'):
            return HttpResponse(status=503)
    return HttpResponse()


@staff_api
@require_POST
def manage(request, pk):
    if not request.user.has_perm('deliveries.change_delivery'):
        return error('You cannot manage payments.', 403)
    data = parse_request(request, 45)
    if isinstance(data, HttpResponse):
        return data
    if data.get('action') == 'quote':
        value = data.get('amount', '').strip()
        if not re.fullmatch(r'[0-9]{1,6}(?:\.[0-9]{1,2})?', value) or Decimal(value) < Decimal('0.10'):
            return error('Enter a fee from GH₵0.10 to GH₵999,999.99.')
        with transaction.atomic():
            payment = Payment.objects.select_for_update().filter(delivery_id=pk).first()
            if (not payment or payment.amount is not None or
                    payment.delivery.status not in (Status.RECEIVED, Status.CONFIRMED)):
                return error('This fee is already set or the booking has closed.', 409)
            payment.amount = Decimal(value)
            payment.quoted_by = request.user
            payment.save(update_fields=['amount', 'quoted_by'])
    elif data.get('action') == 'check':
        attempt = Checkout.objects.filter(payment__delivery_id=pk).first()
        if not attempt:
            return error('No Paystack transaction to check.')
        try:
            verify(attempt)
        except gateway.GatewayError:
            return error('Unable to verify the transaction with Paystack.', 502)
    else:
        return error('Choose a payment action.')
    return JsonResponse(detail(Delivery.objects.get(pk=pk), request.user))
