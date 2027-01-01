"""Rider authentication, account lifecycle and private assignment endpoints."""
from functools import wraps

from django.conf import settings
from django.contrib.auth import get_user_model, logout, update_session_auth_hash
from django.contrib.auth.forms import AuthenticationForm, PasswordChangeForm, SetPasswordForm
from django.contrib.auth.views import LoginView
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.debug import sensitive_post_parameters
from django.views.decorators.http import require_GET, require_POST, require_http_methods

from .dashboard import staff_api
from .settlement import payment_data
from .models import Delivery, Rider, RiderAccount, Status, STAGES
from .riders import OPEN, rider_permissions
from .views import error, parse_request, save_transition

User = get_user_model()


def rider_only(user):
    return user.is_authenticated and user.is_active and not user.is_staff and not user.is_superuser


def current_account(user):
    if not rider_only(user):
        return None
    return RiderAccount.objects.select_related('rider').filter(user=user).first()


class RiderLoginForm(AuthenticationForm):
    def clean(self):
        key = 'rider-login:' + self.request.META.get('REMOTE_ADDR', '')
        if cache.get(key, 0) >= 12:
            raise ValidationError('Too many attempts. Try again in a minute.')
        try:
            return super().clean()
        except ValidationError:
            cache.set(key, cache.get(key, 0) + 1, 60)
            raise

    def confirm_login_allowed(self, user):
        if not current_account(user):
            raise self.get_invalid_login_error()


class RiderLogin(LoginView):
    template_name = 'deliveries/rider_auth.html'
    authentication_form = RiderLoginForm

    def get_success_url(self):
        return '/rider/'


def rider_required(view):
    @never_cache
    @wraps(view)
    def check(request, *args, **kwargs):
        account = current_account(request.user)
        if not account:
            return error('Sign in again.', 401)
        if account.must_change:
            return error('Change your temporary password first.', 403)
        return view(request, account, *args, **kwargs)
    return check


@never_cache
@require_GET
def home(request):
    account = current_account(request.user)
    if not account:
        return redirect('rider-login')
    if account.must_change:
        return redirect('rider-password')
    page = settings.DIST / 'rider.html'
    if not page.is_file():
        return HttpResponse('Rebuild the dashboard with py run_local.py.', status=503)
    return FileResponse(page.open('rb'), content_type='text/html; charset=utf-8')


@never_cache
@require_POST
@transaction.atomic
def sign_out(request):
    from .location import clear_share
    account = current_account(request.user)
    if account:
        clear_share(account.rider_id)
        logout(request)
    return redirect('rider-login')


@never_cache
@sensitive_post_parameters()
@require_http_methods(['GET', 'POST'])
@transaction.atomic
def password(request):
    account = current_account(request.user)
    if not account:
        return redirect('rider-login')
    form_class = SetPasswordForm if account.must_change else PasswordChangeForm
    form = form_class(request.user, request.POST if request.method == 'POST' else None)
    if request.method == 'POST' and form.is_valid():
        if request.user.check_password(form.cleaned_data['new_password1']):
            form.add_error('new_password1', 'Choose a different password.')
        else:
            user = form.save()
            update_session_auth_hash(request, user)
            account.must_change = False
            account.revision += 1
            account.save(update_fields=['must_change', 'revision'])
            return redirect('rider-home')
    return render(request, 'deliveries/rider_auth.html', {
        'form': form, 'changing': True, 'first': account.must_change,
    })


@staff_api
@require_POST
@transaction.atomic
def manage_access(request, pk):
    if not rider_permissions(request.user)['manageAccess']:
        return error('You cannot manage rider logins.', 403)
    data = parse_request(request, 40)
    if isinstance(data, HttpResponse):
        return data
    rider = Rider.objects.select_for_update().filter(pk=pk).first()
    if not rider:
        return error('Rider unavailable.', 404)
    account = RiderAccount.objects.select_for_update().filter(rider=rider).first()
    if data.get('revision') != str(account.revision if account else 0):
        return error('Login details changed. Close this panel and try again.', 409)
    action = data.get('action')
    if account:
        user = User.objects.select_for_update().get(pk=account.user_id)
        if user.is_superuser or user.is_staff or user.groups.exists() or user.user_permissions.exists():
            return error('This account must be reviewed in Django admin.', 409)
        if action not in ('reset', 'disable'):
            return error('Choose a valid login action.')
    else:
        if action != 'create':
            return error('Create the login first.')
        # Never attach an existing Django user, even on a username collision.
        username = data.get('username', '').strip()
        user = User(username=username, first_name=rider.name)
        try:
            user.full_clean(exclude=['password'])
        except ValidationError as exc:
            return error(exc.messages[0])
    if action == 'disable':
        user.is_active = False
        user.set_unusable_password()
        user.save(update_fields=['is_active', 'password'])
    else:
        form = SetPasswordForm(user, data)
        if not form.is_valid():
            return error(next(iter(form.errors.values()))[0])
        if account and user.check_password(form.cleaned_data['new_password1']):
            return error('Choose a different temporary password.')
        user.is_active = True
        form.save()
    if account:
        account.must_change = True
        account.revision += 1
        account.save(update_fields=['must_change', 'revision'])
    else:
        RiderAccount.objects.create(rider=rider, user=user)
    return JsonResponse({'username': user.username, 'active': user.is_active})


@rider_required
@require_GET
def jobs(request, account):
    from .reviews import performance
    rider = account.rider
    orders = Delivery.objects.filter(rider=rider)
    active = orders.filter(status__in=OPEN).order_by('created_at', 'pk')
    closed = orders.exclude(status__in=OPEN).order_by('-updated_at', '-pk')
    now = timezone.localtime()
    return JsonResponse({
        'now': now,
        'ratings': performance(rider),
        'profile': {'id': rider.pk, 'name': rider.name, 'area': rider.area,
                    'onDuty': rider.on_duty, 'vehicle': rider.get_vehicle_display(),
                    'plate': rider.plate},
        'labels': dict(Status.choices),
        'stages': STAGES,
        'active': [{
            **{k: getattr(job, k) for k in ('id', 'number', 'name', 'phone', 'pickup', 'destination',
                                            'type', 'package', 'notes', 'status', 'assignment_version',
                                            'created_at')},
            'payment': payment_data(job),
        } for job in active.select_related('payment')],
        'today': orders.filter(status=Status.DELIVERED, updated_at__date=now.date()).count(),
        # Once closed, retain only a short receipt without customer details.
        'history': list(closed.values('number', 'status', 'updated_at', 'type')[:30]),
    })


@require_POST
@transaction.atomic
@rider_required
def advance(request, account, pk):
    data = parse_request(request, 50)
    if isinstance(data, HttpResponse):
        return data
    order = Delivery.objects.select_for_update().filter(pk=pk, rider=account.rider).first()
    if not order:
        return error('This job is no longer assigned to you.', 404)
    if (str(order.assignment_version) != data.get('version')
            or order.status != data.get('expected') or order.status not in OPEN):
        return error('This job changed. Review the latest assignments.', 409)
    if data.get('status') != order.allowed_next()[0]:
        return error('Only the next delivery step is available.')
    invalid = save_transition(order, data, request.user)
    if invalid is not None:
        return invalid
    return JsonResponse({'status': order.status, 'number': order.number})
