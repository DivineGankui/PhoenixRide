import re
import uuid

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from .fixtures_login import force_portal_login
from .models import Customer, Rider, RiderAccount


class AuthTokenTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.secret = uuid.uuid4().hex
        cls.staff = users.create_superuser('dispatcher', password=cls.secret)
        Customer.objects.create(user=users.create_user('shopper', password=cls.secret))
        rider = Rider.objects.create(name='Rider', phone='0200000000')
        RiderAccount.objects.create(user=users.create_user('driver', password=cls.secret),
                                    rider=rider, must_change=False)

    def setUp(self):
        self.browser = Client(enforce_csrf_checks=True)

    def token_path(self, path):
        if path.startswith('/customer/'):
            return '/api/csrf/'
        return '/rider/csrf/' if path.startswith('/rider/') else '/dashboard/csrf/'

    def form(self, path):
        response = self.browser.get(path)
        self.assertContains(response, '/static/deliveries/auth-token.js', count=1)
        self.assertContains(response, f'data-token-url="{self.token_path(path)}"')
        return re.search(r'name="csrfmiddlewaretoken" value="(\w+)"',
                         response.content.decode()).group(1)

    def test_rotated_token_and_fresh_submission(self):
        for path, username, destination in (
            ('/customer/login/', 'shopper', '/customer/'),
            ('/customer/register/', 'newaccount', '/customer/'),
            ('/dashboard/login/', 'dispatcher', '/dashboard/'),
            ('/rider/login/', 'driver', '/rider/'),
            ('/admin/login/', 'dispatcher', '/admin/'),
        ):
            with self.subTest(path=path):
                self.browser = Client(enforce_csrf_checks=True)
                stale = self.form(path)
                # Only a sign-in within the same portal invalidates this form.
                base = {'driver': '/rider/', 'dispatcher': '/dashboard/'}.get(username, '/customer/')
                second = base + 'login/'
                who = 'shopper' if base == '/customer/' else username
                signed_in = self.browser.post(second, dict(username=who, password=self.secret,
                                                          csrfmiddlewaretoken=self.form(second)))
                self.assertEqual(signed_in.status_code, 302)
                fresh = self.browser.get(self.token_path(path)).json()['token']
                signed_out = self.browser.post(base + 'logout/', {'csrfmiddlewaretoken': fresh})
                self.assertEqual(signed_out.status_code, 302)
                fields = dict(username=username, password=self.secret)
                if path == '/admin/login/':
                    fields['next'] = '/admin/'  # Hidden destination on Django's admin form.
                if path == '/customer/register/':
                    fields = dict(username=username, first_name='New Account',
                                  password1=self.secret, password2=self.secret)
                rejected = self.browser.post(path, dict(fields, csrfmiddlewaretoken=stale))
                self.assertContains(rejected, f'href="{path}"', status_code=403)
                self.assertNotIn(self.secret, rejected.content.decode())
                self.assertIn('no-store', rejected['Cache-Control'])
                response = self.browser.get(self.token_path(path))
                self.assertIn('no-store', response['Cache-Control'])
                fields['csrfmiddlewaretoken'] = response.json()['token']
                self.assertRedirects(self.browser.post(path, fields), destination,
                                     fetch_redirect_response=False)

    def test_sensitive_forms_do_not_renew_after_account_change(self):
        for username, path in [('shopper', '/customer/password/'), ('driver', '/rider/password/'),
                               ('dispatcher', '/admin/password_change/')]:
            role = {'shopper': 'customer', 'driver': 'rider', 'dispatcher': 'staff'}[username]
            force_portal_login(self.browser, get_user_model().objects.get(username=username), role)
            self.assertNotContains(self.browser.get(path), 'auth-token.js')
            self.assertEqual(self.browser.post(path).status_code, 403)

    def test_origin_validation_and_json_failures(self):
        path = '/dashboard/login/'
        response = self.browser.post(path + '?next=https://example.invalid/',
                                     dict(csrfmiddlewaretoken=self.form(path)),
                                     HTTP_ORIGIN='https://example.invalid')
        self.assertEqual(response.status_code, 403)
        self.assertNotIn('example.invalid', response.content.decode())
        api = self.browser.post('/api/deliveries/', {}, content_type='application/json')
        self.assertEqual(api.status_code, 403)
        self.assertIn('error', api.json())
