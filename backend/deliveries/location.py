"""One opt-in, short-lived GPS fix per rider. Never store a route in SQLite."""
import math
import secrets
import time

from django.core.cache import cache
from django.db import transaction
from django.http import HttpResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST

from .customers import account as customer_account
from .models import Delivery, Status
from .portal import rider_required
from .views import error, parse_request

MOVING = (Status.PICKED_UP, Status.IN_TRANSIT)
LIFETIME = 60


def key(rider_id):
    return f'live:rider:{rider_id}'


def binding(order, account):
    return (order.pk, order.assignment_version, order.customer_id, account.pk,
            account.revision, account.rider.revision)


def clear_share(rider_id, delivery_id=None):
    item = cache.get(key(rider_id))
    if item and (delivery_id is None or item['binding'][0] == delivery_id):
        cache.delete(key(rider_id))


@require_POST
@transaction.atomic
@rider_required
def publish(request, account, pk):
    """SQLite IMMEDIATE transactions serialize start, stop and late updates."""
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    order = Delivery.objects.select_for_update().filter(pk=pk, rider=account.rider).first()
    if not order:
        return error('This delivery is no longer assigned to you.', 404)
    if (not account.rider.on_duty or order.status not in MOVING
            or data.get('version') != str(order.assignment_version)):
        return error('Delivery or duty status changed. Refresh your jobs.', 409)

    name = key(account.rider_id)
    bound = binding(order, account)
    action = data.get('action')
    now = time.time()
    if action == 'start':
        token = secrets.token_hex(16)
        cache.set(name, {'binding': bound, 'token': token, 'until': now + LIFETIME}, LIFETIME)
        return JsonResponse({'share': token})

    item = cache.get(name)
    if (not item or item['binding'] != bound or item['until'] <= now
            or data.get('share') != item['token']):
        return error('Sharing ended. Start again to share your location.', 409)
    if action == 'stop':
        cache.delete(name)
        return JsonResponse({'stopped': True})
    if action != 'update':
        return error('Unknown location action.')
    try:
        lat, lng, accuracy, age = (float(data[k]) for k in ('lat', 'lng', 'accuracy', 'age'))
    except (KeyError, ValueError, OverflowError):
        return error('Missing or invalid position.')
    if not (-90 <= lat <= 90 and -180 <= lng <= 180 and 0 < accuracy <= 50000
            and 0 <= age <= 15):
        return error('Request a fresh, more precise location.')
    captured = now - age
    if captured <= item.get('at', 0):
        return error('Location is out of date.', 409)
    item.update(at=captured, until=captured + LIFETIME, lat=round(lat, 5),
                lng=round(lng, 5), accuracy=math.ceil(accuracy))
    cache.set(name, item, timeout=LIFETIME - age)
    return JsonResponse({'shared': True})


@never_cache
@require_POST
def locate(request):
    """A tracking number alone, or access to a guest payment, never grants GPS."""
    data = parse_request(request, 120)
    if isinstance(data, HttpResponse):
        return data
    number = data.get('number', '')
    order = (Delivery.objects.select_related('rider__account__user')
             .filter(number=number).first())
    owner = customer_account(request.user)
    if not order or not (
        (order.customer_id and owner and order.customer_id == owner.pk)
        or (not order.customer_id and order.pk in request.session.get('live_bookings', []))
    ):
        return error('Open the booking account or original guest browser.', 403)

    result = {'number': number, 'state': 'waiting', 'status': order.status}
    if order.status in (Status.DELIVERED, Status.CANCELLED):
        return JsonResponse({**result, 'state': 'closed'})
    if order.status not in MOVING:
        return JsonResponse({**result, 'state': 'before_pickup'})

    account = getattr(order.rider, 'account', None)
    if (account and order.rider.on_duty and not account.must_change and account.user.is_active
            and not account.user.is_staff and not account.user.is_superuser):
        item = cache.get(key(order.rider_id))
        now = time.time()
        if (item and item['binding'] == binding(order, account) and 'at' in item
                and item['at'] <= now < item['until']):
            result.update(state='live', age=now - item['at'], remaining=item['until'] - now,
                          lat=item['lat'], lng=item['lng'], accuracy=item['accuracy'])
    return JsonResponse(result)
