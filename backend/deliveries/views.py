import json
from decimal import Decimal
from uuid import UUID

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.http import FileResponse, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from .forms import BookingForm, HandoverForm
from . import gateway, pricing
from .settlement import payment_data, payment_problem, record_collection
from .models import Delivery, Payment, SERVICES, STAGES, Status


@never_cache
@require_GET
def home(request):
    page = settings.DIST / 'index.html'
    if not page.is_file():
        return HttpResponse('Run npm run build in PhoenixRide-React first.', status=503)
    return FileResponse(page.open('rb'), content_type='text/html; charset=utf-8')


@never_cache
@require_GET
def csrf(request):
    return JsonResponse({'token': get_token(request)})


def error(message, status=400, **extra):
    return JsonResponse({'error': message, **extra}, status=status)


def parse_request(request, limit):
    # Per-process limit for local use. A public deployment needs a shared limiter.
    key = f'pr:{request.path}:{request.META.get("REMOTE_ADDR", "")}'
    if not cache.add(key, 1, timeout=60) and cache.incr(key) > limit:
        return error('Too many requests. Please wait a minute before trying again.', 429)
    if request.content_type != 'application/json':
        return error('Send JSON data.', 415)
    try:
        if int(request.META.get('CONTENT_LENGTH') or 0) > 16384:
            return error('Request too large.', 413)
        data = json.loads(request.body.decode('utf-8'))
    except (ValueError, RecursionError):
        return error('Invalid JSON.')
    if not isinstance(data, dict) or any(not isinstance(v, str) for v in data.values()):
        return error('Expected text fields.')
    try:
        for value in data.values():
            value.encode('utf-8')
    except UnicodeEncodeError:
        return error('Invalid text.')
    return data


@never_cache
@require_POST
def book(request):
    return create_booking(request)


def create_booking(request, actor=None):
    data = parse_request(request, 60 if actor else 12)
    if isinstance(data, HttpResponse):
        return data
    try:
        key = UUID(data.pop('requestId', ''))
        if key.version != 4:
            raise ValueError
    except ValueError:
        return error('A valid request ID is required.')
    from .payments import grant
    from .customers import account
    owner = None if actor else account(request.user)
    expected = data.pop('account', None)
    if expected is not None and expected != (owner.code if owner else ''):
        return error('The signed-in account changed. Reload before booking.', 409)
    method = data.pop('paymentMethod', 'cash')
    if method not in Payment.Method.values:
        return error('Choose Cash on delivery or Mobile Money.')
    version = data.pop('fareVersion', None)
    if data.keys() - set(BookingForm.Meta.fields):
        return error('Unexpected booking field.')
    form = BookingForm(data)
    if not form.is_valid():
        return error('Please check your delivery details.', fields=dict(form.errors))

    # Retrying a request after a dropped connection returns the same number.
    with transaction.atomic():
        existing = Delivery.objects.filter(request_id=key).first()
        if existing:
            if existing.customer_id != (owner.pk if owner else None):
                return error('This request belongs to another session. Check your history.', 409)
            if any(getattr(existing, k) != v for k, v in form.cleaned_data.items()):
                return error('This request ID is already in use.', 409)
            if hasattr(existing, 'payment') and existing.payment.method != method:
                return error('This request has a different payment method.', 409)
            if not actor:
                grant(request, existing)
            return JsonResponse({'number': existing.number, 'fare': existing.fare,
                                 'payment': payment_data(existing)})
        card = pricing.current()
        if version is not None and version != card['version']:
            return error('Rates have changed. Check the new estimate before submitting.', 409,
                         fareChanged=True)
        fare = pricing.calculate(form.cleaned_data, card)
        if method == 'momo' and (not gateway.enabled() or
                                 (fare['total'] and Decimal(fare['total']) < Decimal('0.10'))):
            return error('Mobile Money is unavailable. Choose cash on delivery.', 409)
        order = Delivery.objects.create(request_id=key, customer=owner, fare=fare, **form.cleaned_data)
        Payment.objects.create(delivery=order, method=method,
                               amount=Decimal(fare['total']) if fare['total'] else None)
        if not actor:
            grant(request, order)
            if not owner:
                # Only the initial guest booking grants GPS access, never a payment lookup.
                request.session['live_bookings'] = [*request.session.get('live_bookings', [])[-9:], order.pk]
        order.record_status(actor)
    return JsonResponse({'number': order.number, 'fare': order.fare,
                         'payment': payment_data(order)}, status=201)


@never_cache
@require_POST
def track(request):
    data = parse_request(request, 90)
    if isinstance(data, HttpResponse):
        return data
    code = ''.join(data.get('number', '').upper().split()).replace('-', '')
    if not code:
        return error('Enter a tracking number.')
    raw = code[2:] if code.startswith('PR') else code
    number = 'PR-' + '-'.join(raw[i:i+5] for i in range(0, len(raw), 5))
    order = Delivery.objects.filter(number=number).first() if len(raw) == 20 else None
    if not order:
        return error('No delivery found. Check the number on your receipt.', 404)

    # Only public milestones. Never serialize the booking or staff records.
    return JsonResponse({
        'number': order.number,
        'status': order.get_status_display(),
        'updatedAt': order.updated_at,
        'steps': [stage.label for stage in STAGES],
        'currentStep': STAGES.index(order.status) if order.status in STAGES else None,
        'cancelled': order.status == Status.CANCELLED,
        'final': not order.allowed_next(),
        'hasPayment': hasattr(order, 'payment'),
    })


CANCELLATION_REASONS = ('Plans changed', 'Incorrect pickup or drop-off', 'Duplicate booking',
                        'Delivery timing', 'Payment issue', 'Other')
STAFF_REASONS = ('Customer request', 'Rider unavailable', 'Service unavailable', 'Cancelled by dispatch')


def save_transition(order, data, actor):
    """Called inside each dashboard's locked transaction after transition checks."""
    proof = {}
    if data['status'] == Status.CANCELLED:
        reason = data.get('reason', 'Cancelled by dispatch')
        if reason not in CANCELLATION_REASONS + STAFF_REASONS:
            return error('Select a cancellation reason.')
        proof['cancellation_reason'] = reason
    if data['status'] == Status.DELIVERED:
        form = HandoverForm(data)
        if not form.is_valid():
            return error(next(iter(form.errors.values()))[0], fields=dict(form.errors))
        proof = form.proof(actor)
    problem = payment_problem(order, data['status'], data.get('cashCollected'))
    if problem:
        return error(problem)
    order.status = data['status']
    order.save(update_fields=['status', 'updated_at'])
    record_collection(order, actor)
    order.record_status(actor, **proof)
    return None


@never_cache
@require_GET
def fare_areas(request):
    entries = pricing.areas(pricing.current()['settings'])
    return JsonResponse({'areas': sorted(name for name, _ in entries)})


@never_cache
@require_POST
def estimate(request):
    data = parse_request(request, 180)
    if isinstance(data, HttpResponse):
        return data
    if set(data) != {'pickup', 'destination', 'type'} or data['type'] not in SERVICES:
        return error('Choose a service and enter both locations.')
    start, end = data['pickup'].strip(), data['destination'].strip()
    if not start or not end or max(len(start), len(end)) > 100 or start.casefold() == end.casefold():
        return error('Enter two different addresses, up to 100 characters each.')
    from .customers import account
    owner = account(request.user)
    return JsonResponse({'fare': pricing.calculate(data, pricing.current()), 'momo': gateway.enabled(),
                         'account': owner.code if owner else '',
                         'customerName': request.user.first_name if owner else ''})
