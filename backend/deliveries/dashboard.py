"""Staff-only delivery workspace. Public tracking remains in views.py."""
from datetime import timedelta
from functools import wraps

from django.conf import settings
from django.contrib.admin.forms import AdminAuthenticationForm
from django.contrib.auth.views import LoginView
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, Q
from django.db.models.functions import TruncDate
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from . import pricing, riders
from .settlement import payment_data
from .models import Delivery, Rider, SERVICES, STAGES, Status, StatusEvent
from .views import create_booking, error, parse_request, save_transition

IN_PROGRESS = STAGES[1:-1]
ROW_FIELDS = ('id', 'number', 'name', 'phone', 'pickup', 'destination', 'type',
              'created_at', 'status')


def can_view(user):
    return user.is_active and user.is_staff and (
        user.has_perm('deliveries.view_delivery') or user.has_perm('deliveries.change_delivery')
    )


class DispatchLoginForm(AdminAuthenticationForm):
    def confirm_login_allowed(self, user):
        super().confirm_login_allowed(user)
        if not can_view(user):
            raise ValidationError('This staff account needs permission to view deliveries.')


class DispatchLogin(LoginView):
    template_name = 'deliveries/login.html'
    authentication_form = DispatchLoginForm
    next_page = 'dispatch'


@never_cache
@require_GET
def dashboard(request):
    if not request.user.is_authenticated or not request.user.is_staff:
        return redirect('dispatch-login')
    if not can_view(request.user):
        raise PermissionDenied
    page = settings.DIST / 'dashboard.html'
    if not page.is_file():
        return HttpResponse('Rebuild the dashboard with py run_local.py.', status=503)
    return FileResponse(page.open('rb'), content_type='text/html; charset=utf-8')


def staff_api(view):
    @never_cache
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return error('Please sign in again.', 401)
        if not can_view(request.user):
            return error('You do not have access to deliveries.', 403)
        return view(request, *args, **kwargs)
    return wrapped


def actor_name(user):
    return user.get_full_name().strip() or user.get_username()


def event_info(event):
    return {
        'id': event.delivery_id,
        'status': event.status,
        'time': event.recorded_at,
        'reason': event.cancellation_reason,
        'actor': actor_name(event.actor) if event.actor else (
            'Website' if event.status == Status.RECEIVED else 'Former staff'
        ),
    }


def receipt(event):
    return {
        'recipient': event.recipient, 'role': event.get_received_by_display(),
        'recordedBy': event.recorded_by, 'time': event.recorded_at,
    }


def proof_list(data, days, today):
    records = StatusEvent.objects.filter(status=Status.DELIVERED).exclude(recipient='')
    term = data.get('q', '').strip()[:100]
    if term:
        records = records.filter(Q(recipient__icontains=term) | Q(recorded_by__icontains=term)
                                 | Q(delivery__number__icontains=term)
                                 | Q(delivery__destination__icontains=term))
    if days:
        records = records.filter(recorded_at__date__gte=today - timedelta(days=days - 1))
    pages = Paginator(records.select_related('delivery').order_by('-recorded_at', '-pk'), 12)
    page = pages.get_page(data.get('page', '1'))
    return {
        'rows': [{**receipt(e), 'id': e.delivery_id, 'number': e.delivery.number,
                  'destination': e.delivery.destination, 'type': e.delivery.type} for e in page],
        'page': page.number, 'pages': pages.num_pages, 'total': pages.count,
        'first': page.start_index(), 'last': page.end_index(),
    }


def detail(order, user):
    events = list(order.events.select_related('actor'))
    result = {
        **{field: getattr(order, field) for field in ROW_FIELDS},
        'assignmentVersion': order.assignment_version,
        'fare': order.fare,
        'payment': payment_data(order, staff=True),
        'hasCustomer': order.customer_id is not None,
        'notes': order.notes,
        'package': order.package,
        'next': order.allowed_next(),
        'events': [event_info(e) for e in events],
        'proof': next((receipt(e) for e in events if e.status == Status.DELIVERED
                       and e.recipient), None),
    }

    if riders.rider_permissions(user)['seeRiders']:
        result.update(
            rider=riders.rider_data(order.rider) if order.rider_id else None,
            assignments=[{
                'rider': event.rider.name if event.rider else None,
                'time': event.recorded_at,
                'actor': actor_name(event.actor) if event.actor else 'Former staff',
            } for event in order.assignments.select_related('rider', 'actor')],
        )
    return result


def counts(query):
    return dict(query.order_by().values('status').annotate(n=Count('pk')).values_list('status', 'n'))


def daily(query, today, days):
    start = today - timedelta(days=days - 1)
    rows = (query.filter(created_at__date__range=(start, today)).order_by()
            .annotate(day=TruncDate('created_at')).values('day', 'status').annotate(n=Count('pk')))
    series = {start + timedelta(days=i): {} for i in range(days)}
    for row in rows:
        series[row['day']][row['status']] = row['n']
    return [{'date': date, 'counts': data} for date, data in series.items()]


def filter_orders(query, data):
    term = data.get('q', '').strip()[:100]
    if term:
        search = (Q(number__icontains=term) | Q(name__icontains=term) | Q(phone__icontains=term)
                  | Q(pickup__icontains=term) | Q(destination__icontains=term))
        digits = ''.join(c for c in term if c.isdigit())
        if len(digits) >= 7 and all(c in '+ ()-0123456789' for c in term):
            search |= Q(phone__icontains=digits)
        query = query.filter(search)
    status = data.get('status')
    if status == 'active':
        query = query.filter(status__in=IN_PROGRESS)
    elif status:
        query = query.filter(status=status)
    if data.get('service'):
        query = query.filter(type=data['service'])
    return query


@staff_api
@require_POST
def workspace(request):
    from . import reviews
    # Use a request body so names and phone searches stay out of URL history.
    data = parse_request(request, 180)
    if isinstance(data, HttpResponse):
        return data
    user = request.user
    now = timezone.localtime()
    today = now.date()
    section = data.get('section', 'overview')
    orders = Delivery.objects.all()
    result = {
        'user': {'name': actor_name(user), 'username': user.get_username(),
                 'canRefund': user.has_perm('deliveries.change_refund'),
                 'canPrice': user.has_perm('deliveries.change_ratecard'),
                 'canEdit': user.has_perm('deliveries.change_delivery'),
                 'canAdd': user.has_perm('deliveries.add_delivery'),
                 'admin': user.is_superuser, **riders.rider_permissions(user), **reviews.permissions(user)},
        'now': now,
        'counts': counts(orders),
        'services': SERVICES,
        'labels': dict(Status.choices),
    }
    if section == 'cancellations':
        from .cancellations import queue
        return JsonResponse({**result, **queue(data)})
    if section == 'reviews':
        if not result['user']['seeReviews']:
            return error('You cannot view rider reviews.', 403)
        return JsonResponse({**result, **reviews.workspace(data)})
    if section == 'payments':
        from .payments import ledger
        return JsonResponse({**result, **ledger(data)})
    if section == 'pricing':
        if not result['user']['canPrice']:
            return error('You cannot manage delivery pricing.', 403)
        return JsonResponse({**result, 'rates': pricing.current()})
    fleet = result['user']['seeRiders']
    if section == 'riders':
        if not fleet:
            return error('You cannot view riders.', 403)
        return JsonResponse({**result, **riders.roster(result['user']['manageAccess'])})
    if fleet and section == 'deliveries':
        orders = riders.filter_rider(orders, data.get('rider', ''))
        if data.get('open') == 'true':
            orders = orders.filter(status__in=riders.OPEN)
        result['riderOptions'] = list(Rider.objects.values('id', 'name', 'plate'))
    days = {'1': 1, '7': 7, '30': 30}.get(data.get('days'))
    if section == 'proof':
        return JsonResponse({**result, **proof_list(data, days, today)})
    if section == 'analytics':
        days = days or 7
        period = orders.filter(created_at__date__gte=today - timedelta(days=days - 1))
        result.update(series=daily(orders, today, days), periodCounts=counts(period),
                      byService=dict(period.order_by().values('type').annotate(
                          n=Count('pk')).values_list('type', 'n')))
        return JsonResponse(result)
    if section == 'overview':
        result['series'] = daily(orders, today, 7)
    orders = filter_orders(orders, data)
    if section == 'activity':
        records = StatusEvent.objects.filter(delivery__in=orders).select_related(
            'delivery', 'actor').order_by('-recorded_at', '-pk')
        if days:
            records = records.filter(recorded_at__date__gte=today - timedelta(days=days - 1))
    else:
        if days:
            orders = orders.filter(created_at__date__gte=today - timedelta(days=days - 1))
        fields = (*ROW_FIELDS, 'rider__name', 'rider_id', 'assignment_version') if fleet else ROW_FIELDS
        records = orders.order_by('-created_at', '-pk').values(*fields)
    pages = Paginator(records, 6 if section == 'overview' else 12)
    page = pages.get_page(data.get('page', '1'))
    rows = list(page)
    if section == 'activity':
        rows = [{**event_info(e), 'number': e.delivery.number, 'name': e.delivery.name} for e in rows]
    result.update(rows=rows, total=pages.count, pages=pages.num_pages,
                  page=page.number, first=page.start_index(), last=page.end_index())
    return JsonResponse(result)


@staff_api
@require_POST
def create(request):
    if not request.user.has_perm('deliveries.add_delivery'):
        return error('You cannot create deliveries.', 403)
    return create_booking(request, actor=request.user)


@staff_api
@require_GET
def delivery(request, pk):
    order = Delivery.objects.filter(pk=pk).first()
    return JsonResponse(detail(order, request.user)) if order else error('Delivery no longer available.', 404)


@staff_api
@require_POST
@transaction.atomic
def change_status(request, pk):
    if not request.user.has_perm('deliveries.change_delivery'):
        return error('You cannot update deliveries.', 403)
    data = parse_request(request, 60)
    if isinstance(data, HttpResponse):
        return data
    order = Delivery.objects.select_for_update().filter(pk=pk).first()
    if not order:
        return error('Delivery no longer available.', 404)
    if data.get('expected') != order.status:
        return error('Another dispatcher updated this order. Review the latest status.', 409,
                     delivery=detail(order, request.user))
    if data.get('status') not in order.allowed_next():
        return error('That change is not available at this stage.')
    if data['status'] == Status.DELIVERED and data.get('version') != str(order.assignment_version):
        return error('Review the current rider assignment before confirming handover.', 409,
                     delivery=detail(order, request.user))
    invalid = save_transition(order, data, request.user)
    if invalid is not None:
        return invalid
    return JsonResponse(detail(order, request.user))


@staff_api
@require_GET
def fleet(request):
    if not riders.rider_permissions(request.user)['seeRiders']:
        return error('You cannot view riders.', 403)
    return JsonResponse(riders.roster())


@staff_api
@require_POST
def save_rider(request, pk=None):
    return riders.save_profile(request, pk)


@staff_api
@require_POST
def assign_rider(request, pk):
    return riders.assign(request, pk, detail)


@staff_api
@require_POST
@transaction.atomic
def update_rates(request):
    if not request.user.has_perm('deliveries.change_ratecard'):
        return error('You do not have permission to edit delivery pricing.', 403)
    data = parse_request(request, 30)
    if isinstance(data, HttpResponse):
        return data
    if data.pop('version', None) != pricing.current(lock=True)['version']:
        return error('Rates changed in another session. Reload the latest rates before saving.', 409)
    try:
        settings = pricing.validate(data)
    except ValueError as exc:
        return error(str(exc))
    pricing.RateCard.objects.create(settings=settings, editor=request.user)
    return JsonResponse(pricing.current())
