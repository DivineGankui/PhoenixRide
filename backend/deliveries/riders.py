"""Private fleet data and assignment operations for the dispatch dashboard."""
from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse, JsonResponse

from .forms import RiderForm
from .models import Delivery, Notification, Rider, Status, STAGES
from .views import error, parse_request

OPEN = STAGES[:-1]


def rider_permissions(user):
    edit = user.has_perm('deliveries.change_rider')
    view = edit or user.has_perm('deliveries.view_rider')
    return {
        'seeRiders': view,
        'manageAccess': view and user.has_perm('deliveries.manage_rider_access'),
        'editRiders': edit,
        'addRiders': view and user.has_perm('deliveries.add_rider'),
        'assignRiders': view and user.has_perm('deliveries.change_delivery'),
    }


def rider_data(rider):
    return {
        'id': rider.pk, 'name': rider.name, 'phone': rider.phone,
        'vehicle': rider.vehicle, 'plate': rider.plate, 'area': rider.area,
        'onDuty': rider.on_duty, 'revision': rider.revision,
    }


def login_info(rider):
    account = getattr(rider, 'account', None)
    if not account:
        return None
    return {'username': account.user.username, 'enabled': account.user.is_active,
            'temporary': account.must_change, 'revision': account.revision}


def roster(manage=False):
    riders = Rider.objects.order_by('-pk').annotate(
        active=Count('deliveries', filter=Q(deliveries__status__in=OPEN)),
        completed=Count('deliveries', filter=Q(deliveries__status=Status.DELIVERED)),
    )
    if manage:
        riders = riders.select_related('account__user')
    rows = []
    for rider in riders:
        row = dict(rider_data(rider), active=rider.active, completed=rider.completed)
        if manage:
            row['login'] = login_info(rider)
        rows.append(row)
    return {
        'riders': rows,
        'vehicles': dict(Rider.Vehicle.choices),
        'unassigned': Delivery.objects.filter(status__in=OPEN, rider=None).count(),
    }


def filter_rider(orders, selection):
    if selection == 'unassigned':
        return orders.filter(rider=None, status__in=OPEN)
    if selection == 'assigned':
        return orders.filter(rider__isnull=False, status__in=OPEN)
    if selection:
        if not selection.isdecimal() or len(selection) > 18:
            return orders.none()
        return orders.filter(rider_id=int(selection))
    return orders


@transaction.atomic
def save_profile(request, pk=None):
    right = 'editRiders' if pk is not None else 'addRiders'
    if not rider_permissions(request.user)[right]:
        return error('You cannot save rider profiles.', 403)
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    if data.get('on_duty') not in ('true', 'false'):
        return error('Choose a duty status.')
    rider = None
    if pk is not None:
        rider = Rider.objects.select_for_update().filter(pk=pk).first()
        if not rider:
            return error('Rider no longer available.', 404)
        if data.get('revision') != str(rider.revision):
            return error('This profile changed. Close it and reopen the latest version.', 409)
        rider.revision += 1
    form = RiderForm(data, instance=rider)
    if not form.is_valid():
        return error('Check the highlighted rider details.', fields=dict(form.errors))
    return JsonResponse(rider_data(form.save()), status=200 if rider else 201)


@transaction.atomic
def assign(request, pk, detail):
    if not rider_permissions(request.user)['assignRiders']:
        return error('You cannot assign deliveries.', 403)
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    order = Delivery.objects.select_for_update().filter(pk=pk).first()
    if not order:
        return error('Delivery no longer available.', 404)
    if order.status not in OPEN:
        return error('This delivery is closed.', 409, delivery=detail(order, request.user))
    if (data.get('expected') != order.status
            or data.get('version') != str(order.assignment_version)):
        return error('Another dispatcher changed this delivery. Review it again.', 409,
                     delivery=detail(order, request.user))
    target = data.get('rider')
    if target is None or (target and (not target.isdecimal() or len(target) > 18)):
        return error('Select a rider or remove the assignment.')
    rider = None
    if target:
        rider = Rider.objects.select_for_update().filter(pk=int(target)).first()
        if not rider or not rider.on_duty:
            return error('This rider is unavailable. Choose another rider.', 409)
        if data.get('revision') != str(rider.revision):
            return error('The rider profile changed. Review the updated details.', 409)
    if order.rider_id != (rider.pk if rider else None):
        if order.rider_id:
            from .location import clear_share
            clear_share(order.rider_id, order.pk)
        order.rider = rider
        order.assignment_version += 1
        # Assignment is internal. Leave customer-visible milestones and timestamps alone.
        order.save(update_fields=['rider', 'assignment_version'])
        order.assignments.create(rider=rider, actor=request.user)
        if rider:
            Notification.objects.create(delivery=order, rider=rider, kind='assigned',
                                        version=order.assignment_version)
    return JsonResponse(detail(order, request.user))
