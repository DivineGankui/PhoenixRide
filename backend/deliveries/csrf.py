"""Offer a clean GET after a rejected form. Never echo or resubmit credentials."""
from django.http import JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.views.decorators.cache import never_cache


@never_cache
def rejected(request, reason=''):
    if request.content_type == 'application/json':
        return JsonResponse({'error': 'This form expired. Reload the page and try again.'}, status=403)

    # Use named destinations only. A POST-only URL or a supplied next parameter
    # must not become a retry link.
    name = getattr(request.resolver_match, 'view_name', None)
    if name in {'customer-login', 'customer-register', 'customer-password',
                'rider-login', 'rider-password', 'dispatch-login', 'admin:login'}:
        destination = reverse(name)
        label = 'Open a fresh form'
    elif request.path_info.startswith('/admin/'):
        destination = reverse('admin:index')
        label = 'Return to Django admin'
    else:
        destination = '/'
        label = 'Return to PhoenixRide'
    return render(request, 'deliveries/form_expired.html', {
        'destination': destination, 'label': label,
    }, status=403)
