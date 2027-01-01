"""Payment rules shared by the three delivery completion paths."""
from django.utils import timezone

from . import gateway
from .models import Checkout, Payment, Status


def additional_charges():
    """Other successful checkouts on a payment already tied to a refund."""
    return Checkout.objects.filter(state='success', payment__refund__isnull=False,
                                   refund__isnull=True).order_by().values('payment_id')


def payment_data(order, *, staff=False):
    payment = getattr(order, 'payment', None)
    if not payment:
        return None
    online = payment.method == Payment.Method.MOMO
    attempt = payment.attempts.first() if online else None
    if payment.review or (order.status == Status.CANCELLED and payment.paid_at):
        state = 'review'
    elif order.status == Status.CANCELLED:
        state = 'cancelled'
    elif payment.paid_at:
        state = 'paid'
    elif not payment.amount:
        state = 'quote'
    elif not online:
        state = 'cash'
    elif attempt:
        state = 'pending' if attempt.state == 'starting' else attempt.state
    else:
        state = 'due'
    data = {
        'method': payment.method, 'state': state, 'amount': payment.amount,
        'paidAt': payment.paid_at, 'enabled': gateway.enabled(),
        'sample': bool(order.fare and order.fare.get('sample') and not payment.quoted_by_id),
    }
    if order.status == Status.CANCELLED:
        refund = getattr(payment, 'refund', None)
        if refund:
            data['refund'] = {
                'status': refund.state, 'amount': refund.amount, 'approved': refund.approved_at,
                'processed': refund.processed_at,
            }
            data['state'] = 'refunded' if refund.processed_at else (
                'refunding' if refund.state in ('submitting', 'pending', 'processing') else 'review')
            if payment.attempts.filter(state='success').exclude(pk=refund.checkout_id).exists():
                data['state'] = 'review'
                data['refund']['additionalCharge'] = True
            if staff:
                data['refund'].update(reference=refund.reference,
                                      approver=refund.approved_by.username if refund.approved_by else '')
        elif online and payment.paid_at:
            from .cancellations import eligible
            charge = eligible(payment)
            data['refund'] = {'status': 'awaiting' if charge else 'manual', 'amount': payment.amount}
            if staff and charge:
                attempt = charge
        elif online and attempt and attempt.state in ('pending', 'starting'):
            data['unconfirmed'] = True
    if staff:
        data['reference'] = attempt.reference if attempt else ''
        user = payment.collected_by
        data['collector'] = (user.get_full_name() or user.username) if user else ''
    return data


def payment_problem(order, status, collected=None):
    payment = getattr(order, 'payment', None)
    if not payment or status not in (Status.PICKED_UP, Status.IN_TRANSIT, Status.DELIVERED):
        return None
    if payment.review:
        return 'Dispatch must review this payment before proceeding.'
    if not payment.amount:
        return 'Dispatch must set the delivery fee before pickup.'
    if payment.method == Payment.Method.MOMO and not payment.paid_at:
        return 'Mobile Money payment must be verified before pickup.'
    if status == Status.DELIVERED and payment.method == Payment.Method.CASH:
        if collected != format(payment.amount, '.2f'):
            return 'Confirm the full cash amount collected before saving proof.'
    return None


def record_collection(order, actor):
    payment = getattr(order, 'payment', None)
    if order.status == Status.DELIVERED and payment and payment.method == Payment.Method.CASH:
        payment.paid_at = timezone.now()
        payment.collected_by = actor
        payment.save(update_fields=['paid_at', 'collected_by'])
