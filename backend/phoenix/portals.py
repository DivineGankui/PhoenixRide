"""Route browser cookies by URL before Django loads a session or CSRF secret."""
from django.conf import settings

# Both admin interfaces serve the same staff account. All public endpoints
# (including fare estimates, checkout and tracking) belong to the customer.
TOKEN_PATHS = {
    'staff': '/dashboard/csrf/',
    'rider': '/rider/csrf/',
    'customer': '/api/csrf/',
}


def portal_for(path):
    section = path.split('/', 2)[1]
    if section in ('dashboard', 'admin'):
        return 'staff'
    return 'rider' if section == 'rider' else 'customer'


def portal_cookies(get_response):
    """Adapt Django's fixed cookie names without changing process-wide settings.

    This wraps the standard middleware. Django still handles session rotation,
    expiry, password checks, CSRF validation and logout. Cookie attributes,
    including the deletion flags on logout, must survive the name change.
    """
    def middleware(request):
        portal = portal_for(request.path_info)
        request.portal_csrf_url = TOKEN_PATHS[portal]
        names = {
            settings.SESSION_COOKIE_NAME: f'phoenixride_{portal}_session',
            settings.CSRF_COOKIE_NAME: f'phoenixride_{portal}_csrf',
        }
        # Only the selected portal can populate the names Django will read.
        # Never fall back to another portal or the pre-upgrade shared cookie.
        incoming = request.COOKIES
        for internal, external in names.items():
            if external in incoming:
                incoming[internal] = incoming[external]
            else:
                incoming.pop(internal, None)

        response = get_response(request)
        for internal, external in names.items():
            if internal == external or internal not in response.cookies:
                continue
            cookie = response.cookies.pop(internal)
            cookie.set(external, cookie.value, cookie.coded_value)
            response.cookies[external] = cookie
        for legacy in ('phoenixride_session', 'phoenixride_csrf'):
            if legacy in incoming:
                response.delete_cookie(legacy, path='/')
        return response

    return middleware
