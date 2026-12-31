"""Private, role-scoped notifications. Never include contact or handover data."""
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Exists, F, OuterRef
from django.http import HttpResponse, JsonResponse
from django.views.decorators.http import require_http_methods

from .dashboard import staff_api
from .models import Notification, Status
from .portal import rider_required
from .riders import OPEN
from .views import error, parse_request


@staff_api
@require_http_methods(['GET', 'POST'])
def staff_inbox(request):
    return inbox(request, Notification.objects.filter(
        rider=None, kind__in=[Status.RECEIVED, Status.DELIVERED, Status.CANCELLED]))


@rider_required
@require_http_methods(['GET', 'POST'])
def rider_inbox(request, account):
    # If a job is removed and later reassigned, only its newest assignment applies.
    return inbox(request, Notification.objects.filter(
        rider=account.rider, kind='assigned', delivery__rider=account.rider,
        delivery__status__in=OPEN, version=F('delivery__assignment_version')))


@transaction.atomic
def mark(request, items):
    data = parse_request(request, 120)
    if isinstance(data, HttpResponse):
        return data
    if set(data) not in ({'read'}, {'through'}):
        return error('Choose a notification or mark all as read.')
    value = data.get('read', data.get('through'))
    if not value.isdecimal() or len(value) > 18 or int(value) < 1:
        return error('Invalid notification.')
    item = items.filter(pk=int(value)).first()
    if not item:
        return error('This notification is no longer available.', 409)
    if 'read' in data:
        item.readers.add(request.user)
    else:
        # Keep newer arrivals unread even if they landed while the panel was open.
        receipts = Notification.readers.through
        ids = items.filter(pk__lte=item.pk, seen=False).values_list('pk', flat=True)
        receipts.objects.bulk_create([
            receipts(notification_id=pk, user_id=request.user.pk) for pk in ids
        ], ignore_conflicts=True)
    return None


def inbox(request, items):
    receipts = Notification.readers.through.objects.filter(
        user=request.user, notification_id=OuterRef('pk'))
    items = items.annotate(seen=Exists(receipts))
    if request.method == 'POST':
        problem = mark(request, items)
        if problem is not None:
            return problem

    # Pin the list and bulk action to the same upper bound.
    newest = items.values_list('pk', flat=True).first() or 0
    items = items.filter(pk__lte=newest)
    unread = items.filter(seen=False)
    summary = {'unread': unread.count(), 'newest': newest}
    if request.method == 'GET' and request.GET.get('summary') == '1':
        return JsonResponse(summary)
    rows = unread if request.GET.get('filter') == 'unread' else items
    pages = Paginator(rows.select_related('delivery'), 10)
    page = pages.get_page(request.GET.get('page', '1')[:9])
    return JsonResponse({
        **summary,
        'page': page.number, 'pages': pages.num_pages,
        'items': [{
            'id': item.pk, 'kind': item.kind, 'read': item.seen, 'time': item.created_at,
            'delivery': item.delivery_id, 'number': item.delivery.number,
            'service': item.delivery.type, 'status': item.delivery.status,
            'version': item.version,
        } for item in page],
    })
