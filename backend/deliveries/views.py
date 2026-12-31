import json
from uuid import UUID

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.http import FileResponse, HttpResponse, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from .forms import BookingForm, HandoverForm
from .models import Delivery, STAGES, Status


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
    if data.keys() - set(BookingForm.Meta.fields):
        return error('Unexpected booking field.')
    form = BookingForm(data)
    if not form.is_valid():
        return error('Please check your delivery details.', fields=dict(form.errors))

    # Retrying a request after a dropped connection returns the same number.
    with transaction.atomic():
        order, created = Delivery.objects.get_or_create(request_id=key, defaults=form.cleaned_data)
        if created:
            order.events.create(status=order.status, actor=actor)
        elif any(getattr(order, k) != v for k, v in form.cleaned_data.items()):
            return error('This request ID is already in use.', 409)
    return JsonResponse({'number': order.number}, status=201 if created else 200)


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
    })


def save_transition(order, data, actor):
    """Called inside each dashboard's locked transaction after transition checks."""
    proof = {}
    if data['status'] == Status.DELIVERED:
        form = HandoverForm(data)
        if not form.is_valid():
            return error(next(iter(form.errors.values()))[0], fields=dict(form.errors))
        proof = form.proof(actor)
    order.status = data['status']
    order.save(update_fields=['status', 'updated_at'])
    order.events.create(status=order.status, actor=actor, **proof)
    return None
