"""One browser, three concurrent logins. Exercise actual forms with CSRF on."""
import re
import uuid

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase

from .models import Customer, Delivery, Rider, RiderAccount, SERVICES

TOKEN = {'staff': '/dashboard/csrf/', 'rider': '/rider/csrf/', 'customer': '/api/csrf/'}
BASE = {'staff': '/dashboard/', 'rider': '/rider/', 'customer': '/customer/'}


class BrowserSessionTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.secret = uuid.uuid4().hex
        cls.staff = users.create_superuser('dispatcher', password=cls.secret)
        cls.driver = users.create_user('driver', password=cls.secret)
        cls.rider = Rider.objects.create(name='Test Rider', phone='0200000001')
        RiderAccount.objects.create(user=cls.driver, rider=cls.rider, must_change=False)
        cls.buyer = users.create_user('buyer', password=cls.secret)
        cls.customer = Customer.objects.create(user=cls.buyer)

    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True)
        self.users = {'staff': self.staff, 'rider': self.driver, 'customer': self.buyer}
        self.booking = dict(name='Sample buyer', phone='0240000000', type=SERVICES[0],
                            pickup='Osu', destination='East Legon', requestId=str(uuid.uuid4()))

    def form_token(self, role):
        page = self.client.get(BASE[role] + 'login/')
        self.assertContains(page, f'data-token-url="{TOKEN[role]}"')
        return re.search(r'name="csrfmiddlewaretoken" value="(\w+)"', page.content.decode())[1]

    def token(self, role):
        return self.client.get(TOKEN[role]).json()['token']

    def login(self, role, token=None):
        result = self.client.post(BASE[role] + 'login/', {
            'username': self.users[role].username, 'password': self.secret,
            'csrfmiddlewaretoken': token or self.form_token(role),
        })
        self.assertRedirects(result, BASE[role], fetch_redirect_response=False)
        key = f'phoenixride_{role}_session'
        self.assertTrue(result.cookies[key]['httponly'])
        self.assertEqual(result.cookies[key]['samesite'], 'Lax')
        self.assertTrue(result.cookies[key].OutputString().startswith(key + '='))

    def post(self, role, path, data, token=None):
        return self.client.post(path, data, content_type='application/json',
                                HTTP_X_CSRFTOKEN=token or self.token(role))

    def assert_accounts(self, active):
        checks = {'staff': '/dashboard/notifications/', 'rider': '/rider/jobs/'}
        for role, path in checks.items():
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200 if role in active else 401)
            self.assertEqual(response.wsgi_request.user.pk,
                             self.users[role].pk if role in active else None)
        history = self.post('customer', '/customer/history/', {})
        self.assertEqual(history.status_code, 200 if 'customer' in active else 401)
        if 'customer' in active:
            self.assertEqual(history.json()['code'], self.customer.code)
        self.assertEqual(self.client.get('/admin/').status_code, 200 if 'staff' in active else 302)

    def test_forms_opened_together_and_interleaved_delivery(self):
        # All forms are opened before any account signs in.
        forms = {role: self.form_token(role) for role in BASE}
        tokens = {}
        for role in ('customer', 'staff', 'rider'):
            self.login(role, forms[role])
            tokens[role] = self.token(role)
        self.assert_accounts(BASE)
        for kind in ('session', 'csrf'):
            values = {self.client.cookies[f'phoenixride_{role}_{kind}'].value for role in BASE}
            self.assertEqual(len(values), 3)
        self.assertEqual(self.post('staff', '/dashboard/data/', {}, tokens['staff']).json()
                         ['user']['username'], self.staff.username)
        response = self.post('customer', '/api/deliveries/', dict(self.booking, account=self.customer.code),
                             tokens['customer'])
        self.assertEqual(response.status_code, 201)
        order = Delivery.objects.get()
        self.assertEqual(order.customer, self.customer)
        url = f'/dashboard/delivery/{order.pk}/rider/'
        assign = dict(expected='received', version='0', revision='1', rider=str(self.rider.pk))
        self.assertEqual(self.post('staff', url, assign, tokens['staff']).status_code, 200)
        jobs = self.client.get('/rider/jobs/').json()['active']
        self.assertEqual([job['number'] for job in jobs], [order.number])
        move = dict(expected='received', status='confirmed', version='1')
        self.assertEqual(self.post('rider', f'/rider/jobs/{order.pk}/status/',
                                   move, tokens['rider']).status_code, 200)
        self.assertEqual(order.events.get(status='confirmed').actor, self.driver)
        receipt = self.post('customer', '/api/payments/', dict(number=order.number), tokens['customer'])
        self.assertEqual(receipt.json()['payment']['state'], 'cash')
        other = dict(self.booking, requestId=str(uuid.uuid4()))
        self.assertEqual(self.post('staff', '/dashboard/create/', other).status_code, 201)
        history = self.post('customer', '/customer/history/', {}, tokens['customer']).json()
        self.assertEqual(history['total'], 1)
        self.assertEqual(history['rows'][0]['status'], 'confirmed')

    def test_logout_removes_only_its_own_session(self):
        for role in ('rider', 'staff', 'customer'):
            self.login(role)
        for role in ('staff', 'customer', 'rider'):
            originals = {r: self.client.cookies[f'phoenixride_{r}_session'].value for r in BASE}
            logout = self.post(role, BASE[role] + 'logout/', {})
            self.assertEqual(logout.status_code, 302)
            self.assertEqual(str(logout.cookies[f'phoenixride_{role}_session']['max-age']), '0')
            others = set(BASE) - {role}
            self.assert_accounts(others)
            for other in others:
                self.assertEqual(self.client.cookies[f'phoenixride_{other}_session'].value, originals[other])
            self.login(role)
            self.assert_accounts(BASE)
        self.assertEqual(self.post('staff', '/admin/logout/', {}).status_code, 200)
        self.assert_accounts({'rider', 'customer'})

    def test_wrong_portal_token_and_admin_forms(self):
        for role in BASE:
            self.login(role)
        tokens = {role: self.token(role) for role in BASE}
        for role, wrong in [('staff', 'rider'), ('customer', 'staff'), ('rider', 'customer')]:
            self.assertEqual(self.post(role, BASE[role] + 'logout/', {}, tokens[wrong]).status_code, 403)
        self.assert_accounts(BASE)
        self.assertEqual(self.post('staff', '/dashboard/logout/', {}, tokens['staff']).status_code, 302)
        response = self.client.post('/admin/login/', dict(username=self.staff.username,
                                    password=self.secret, next='/admin/', csrfmiddlewaretoken=self.token('staff')))
        self.assertEqual(response.url, '/admin/')
        self.assert_accounts(BASE)
        self.assertEqual(self.post('customer', '/customer/history/', {}, tokens['customer']).status_code, 200)
        self.assertEqual(self.post('rider', '/rider/logout/', {}, tokens['rider']).status_code, 302)

    def test_password_rotation_is_local_to_one_portal(self):
        for role in BASE:
            self.login(role)
        for role in ('customer', 'rider'):
            secret = uuid.uuid4().hex
            response = self.client.post(BASE[role] + 'password/', {
                'old_password': self.secret, 'new_password1': secret, 'new_password2': secret,
                'csrfmiddlewaretoken': self.token(role),
            })
            self.assertEqual(response.status_code, 302)
            self.assert_accounts(BASE)

    def test_guest_payment_survives_staff_and_rider_login_and_logout(self):
        self.assertEqual(self.post('customer', '/api/deliveries/', self.booking).status_code, 201)
        order = Delivery.objects.get()
        self.assertIsNone(order.customer_id)
        self.login('rider')
        self.login('staff')
        self.assert_accounts({'staff', 'rider'})
        for role in ('staff', 'rider'):
            self.post(role, BASE[role] + 'logout/', {})
            data = self.post('customer', '/api/payments/', {'number': order.number}).json()
            self.assertEqual(data['payment']['state'], 'cash')

    def test_old_shared_cookie_is_not_reused(self):
        prior = Client()
        prior.force_login(self.staff)
        self.client.cookies['phoenixride_session'] = prior.cookies['phoenixride_staff_session'].value
        self.client.cookies['phoenixride_csrf'] = 'a' * 32
        page = self.client.get('/dashboard/')
        self.assertEqual(page.url, '/dashboard/login/')
        self.assertEqual(str(page.cookies['phoenixride_session']['max-age']), '0')
        self.assert_accounts(set())
