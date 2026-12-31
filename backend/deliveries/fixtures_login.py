"""Test fixture equivalent of force_login for a particular portal."""
from django.conf import settings
from django.test import Client


def force_portal_login(browser, user, role):
    # Use an isolated temporary client so another portal's session never rotates.
    fixture = Client()
    fixture.force_login(user)
    browser.cookies[f'phoenixride_{role}_session'] = fixture.cookies[settings.SESSION_COOKIE_NAME].value
