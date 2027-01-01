"""Customer accounts, private history and verified links from dispatch."""
from django import forms
from django.conf import settings
from django.contrib.auth import get_user_model, login, logout, update_session_auth_hash
from django.contrib.auth.forms import AuthenticationForm, PasswordChangeForm, UserCreationForm
from django.core.cache import cache
from django.core.paginator import Paginator
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.cache import never_cache
from django.views.decorators.debug import sensitive_post_parameters
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from .dashboard import detail, staff_api
from .models import Customer, Delivery, Status
from .settlement import additional_charges, payment_data
from .views import error, parse_request


def account(user):
    if (not user.is_authenticated or not user.is_active or user.is_staff
            or user.is_superuser or hasattr(user, 'rider_account')):
        return None
    return getattr(user, 'customer', None)


class Registration(UserCreationForm):
    first_name = forms.CharField(label='Full name', max_length=100,
                                 widget=forms.TextInput(attrs={'autocomplete': 'name'}))

    class Meta(UserCreationForm.Meta):
        model = get_user_model()
        fields = ('first_name', 'username')

    def clean_username(self):
        name = super().clean_username()
        if name and len(name) > 40:
            raise forms.ValidationError('Choose a username with at most 40 characters.')
        return name


class CustomerLogin(AuthenticationForm):
    def confirm_login_allowed(self, user):
        if not account(user):
            raise self.get_invalid_login_error()


@never_cache
@sensitive_post_parameters()
@require_http_methods(['GET', 'POST'])
def auth(request, mode='login'):
    owner = account(request.user)
    if mode == 'password' and not owner:
        return redirect('customer-login')
    if mode != 'password' and owner:
        return redirect('customer-home')
    posted = request.method == 'POST'
    key = f'customer:{mode}:{request.META.get("REMOTE_ADDR", "")}'
    if posted and cache.get(key, 0) >= 10:
        return HttpResponse('Please wait one minute before trying again.', status=429)
    data = request.POST if posted else None
    if mode == 'register':
        form = Registration(data=data)
    elif mode == 'password':
        form = PasswordChangeForm(request.user, data=data)
    else:
        form = CustomerLogin(request, data=data)
    form.label_suffix = ''
    if posted and form.is_valid():
        if mode == 'password':
            update_session_auth_hash(request, form.save())
            return redirect('/customer/#password-changed')
        if mode == 'register':
            try:
                with transaction.atomic():
                    user = form.save()
                    Customer.objects.create(user=user)
            except IntegrityError:
                form.add_error('username', 'Choose a different username.')
            else:
                login(request, user)
                return redirect('customer-home')
        else:
            login(request, form.get_user())
            return redirect('customer-home')
    if posted:
        cache.set(key, cache.get(key, 0) + 1, timeout=60)
    return render(request, 'deliveries/customer_auth.html', {'form': form, 'mode': mode})


@never_cache
@require_POST
def sign_out(request):
    if account(request.user):
        logout(request)
    return redirect('customer-login')


@never_cache
@require_GET
def home(request):
    if not account(request.user):
        return redirect('customer-login')
    page = settings.DIST / 'customer.html'
    if not page.is_file():
        return HttpResponse('Rebuild PhoenixRide with py run_local.py.', status=503)
    return FileResponse(page.open('rb'), content_type='text/html; charset=utf-8')


def summary(order):
    review = getattr(order, 'review', None)
    return {
        'number': order.number, 'type': order.type, 'pickup': order.pickup,
        'destination': order.destination, 'created': order.created_at,
        'status': order.status, 'label': order.get_status_display(),
        'payment': payment_data(order),
        'canReview': order.status == Status.DELIVERED and bool(order.rider_id) and not review,
        'review': {'stars': review.stars, 'comment': review.comment,
                   'state': review.state} if review else None,
        'events': [{'label': event.get_status_display(), 'at': event.recorded_at,
                    'reason': event.cancellation_reason}
                   for event in sorted(order.events.all(), key=lambda x: x.pk)],
    }


@never_cache
@require_POST
def history(request):
    owner = account(request.user)
    if not owner:
        return error('Sign in as a customer.', 401)
    data = parse_request(request, 100)
    if isinstance(data, HttpResponse):
        return data
    if data.keys() - {'view', 'filter', 'q', 'page'}:
        return error('Unexpected search field.')
    view = data.get('view', 'overview')
    if view not in ('overview', 'deliveries', 'payments'):
        return error('Unknown view.')
    orders = owner.deliveries.select_related('payment', 'review').prefetch_related('events').order_by('-created_at', '-pk')
    active = ~Q(status__in=[Status.DELIVERED, Status.CANCELLED])
    due = Q(payment__amount__isnull=False, payment__paid_at=None, payment__review=False) & ~Q(status=Status.CANCELLED)
    paid = Q(payment__paid_at__isnull=False, payment__review=False) & ~Q(status=Status.CANCELLED)
    counts = orders.aggregate(total=Count('pk'), active=Count('pk', filter=active),
                              delivered=Count('pk', filter=Q(status=Status.DELIVERED)),
                              due=Count('pk', filter=due))
    rows = orders
    if view == 'payments':
        rows = rows.filter(payment__isnull=False)
        refunded = Q(payment__refund__state='processed')
        progress = Q(payment__refund__state__in=['pending', 'processing', 'submitting'])
        extra = Q(payment__pk__in=additional_charges())
        refunded &= ~extra
        progress &= ~extra
        filters = {'refunded': refunded, 'refunding': progress,
                   'paid': paid, 'due': due, 'cash': Q(payment__method='cash'),
                   'momo': Q(payment__method='momo'), 'quote': Q(payment__amount=None) & ~Q(status=Status.CANCELLED),
                   'review': (Q(payment__review=True) | Q(status=Status.CANCELLED, payment__paid_at__isnull=False))
                   & ~refunded & ~progress}
    else:
        filters = {'active': active, **{s.value: Q(status=s) for s in Status},
                   'to_rate': Q(status=Status.DELIVERED, rider__isnull=False, review__isnull=True)}
    if data.get('filter') in filters:
        rows = rows.filter(filters[data['filter']])
    term = data.get('q', '').strip()[:100]
    if term:
        rows = rows.filter(Q(number__icontains=term) | Q(pickup__icontains=term)
                           | Q(destination__icontains=term) | Q(type__icontains=term))
    page = Paginator(rows, 5 if view == 'overview' else 10).get_page(data.get('page', '1')[:8])
    recent = orders.filter(active).first() if view == 'overview' else None
    return JsonResponse({
        'name': request.user.first_name or request.user.username, 'code': owner.code,
        'counts': counts, 'rows': [summary(order) for order in page],
        'featured': summary(recent) if recent else None,
        'page': page.number, 'pages': page.paginator.num_pages, 'total': page.paginator.count,
    })


@staff_api
@require_POST
def link(request, pk):
    """Only dispatch may attach a previously unowned booking after verifying the caller."""
    if not request.user.has_perm('deliveries.change_delivery'):
        return error('You cannot link deliveries.', 403)
    data = parse_request(request, 20)
    if isinstance(data, HttpResponse):
        return data
    if data.get('verified') != 'yes':
        return error('Verify the booking with the customer first.')
    with transaction.atomic():
        order = Delivery.objects.select_for_update().filter(pk=pk).first()
        if not order:
            return error('Delivery unavailable.', 404)
        if order.customer_id:
            return error('Already linked. Reopen the delivery.', 409)
        owner = Customer.objects.select_related('user').filter(code=data.get('code', '').strip().upper()).first()
        if not owner or not account(owner.user):
            return error('Check the customer code and try again.')
        order.customer = owner
        order.linked_by = request.user
        order.save(update_fields=['customer', 'linked_by'])
        return JsonResponse(detail(order, request.user))
