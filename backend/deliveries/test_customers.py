import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase
from django.utils import timezone

from .fixtures_login import force_portal_login
from .models import Customer, Delivery, Payment, Rider, RiderAccount, SERVICES, Status

User = get_user_model()
HISTORY = '/customer/history/'
BOOK = '/api/deliveries/'
PAY = '/api/payments/'
LOGIN = '/customer/login/'
REGISTER = '/customer/register/'


class CustomerTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.secret = uuid.uuid4().hex
        cls.owner = Customer.objects.create(user=User.objects.create_user('kofi', password=cls.secret))
        cls.other = Customer.objects.create(user=User.objects.create_user('ama'))
        cls.staff = User.objects.create_superuser('dispatch', password=cls.secret)
        cls.rider = User.objects.create_user('rider', password=cls.secret)
        RiderAccount.objects.create(user=cls.rider, rider=Rider.objects.create(name='Test', phone='0240000001'))

    def setUp(self):
        cache.clear()
        force_portal_login(self.client, self.owner.user, 'customer')
        self.body = dict(name='Kofi', type=SERVICES[0], phone='0241111111',
                         pickup='Osu', destination='East Legon', requestId=str(uuid.uuid4()))

    def send(self, path, data=None, browser=None):
        return (browser or self.client).post(path, data or {}, content_type='application/json')

    def test_register_password_login_logout(self):
        c = Client()
        self.assertRedirects(c.get('/customer/'), LOGIN)
        self.assertContains(c.get(REGISTER), 'Create your account')
        data = dict(username='newclient', first_name='New Client', password1=self.secret,
                    password2=self.secret, is_superuser='1', is_staff='1')
        self.assertEqual(c.post(REGISTER, data).url, '/customer/')
        user = User.objects.get(username='newclient')
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertEqual(self.send(HISTORY, browser=c).json()['code'], user.customer.code)
        new = uuid.uuid4().hex
        response = c.post('/customer/password/', dict(old_password=self.secret,
                          new_password1=new, new_password2=new))
        self.assertEqual(response.url, '/customer/#password-changed')
        self.assertEqual(self.send(HISTORY, browser=c).status_code, 200)
        self.assertEqual(c.get('/customer/logout/').status_code, 405)
        self.assertEqual(c.post('/customer/logout/').url, LOGIN)
        self.assertEqual(self.send(HISTORY, browser=c).status_code, 401)
        self.assertEqual(c.post(LOGIN, dict(username='newclient', password=new)).url, '/customer/')

    def test_duplicate_and_weak_registration(self):
        c = Client()
        for name, secret in [('KOFI', self.secret), ('newclient', '123')]:
            result = c.post(REGISTER, dict(username=name, first_name='Tester', password1=secret, password2=secret))
            self.assertEqual(result.status_code, 200)
            self.assertTrue(result.context['form'].errors)
        self.assertEqual(Customer.objects.count(), 2)

    def test_roles_stay_separate(self):
        self.assertEqual(self.send('/dashboard/data/').status_code, 401)
        self.assertEqual(self.client.get('/rider/jobs/').status_code, 401)
        for user in (self.staff, self.rider):
            c = Client()
            form = c.post(LOGIN, dict(username=user.username, password=self.secret))
            self.assertTrue(form.context['form'].errors)
            role = 'staff' if user.is_staff else 'rider'
            force_portal_login(c, user, role)
            self.assertEqual(self.send(HISTORY, browser=c).status_code, 401)
            c.post('/customer/logout/')
            check = '/dashboard/notifications/' if user.is_staff else '/rider/password/'
            self.assertEqual(c.get(check).wsgi_request.user.pk, user.pk)

    def test_booking_history_and_payment_privacy(self):
        result = self.send(BOOK, self.body)
        self.assertEqual(result.status_code, 201)
        d = Delivery.objects.get()
        self.assertEqual(d.customer, self.owner)
        self.assertEqual(self.send(BOOK, self.body).json(), result.json())
        browser = Client()
        force_portal_login(browser, self.other.user, 'customer')
        self.assertEqual(self.send(HISTORY, browser=browser).json()['rows'], [])
        self.assertEqual(self.send(HISTORY, dict(customer=self.owner.code), browser).status_code, 400)
        self.assertEqual(self.send(BOOK, self.body, browser).status_code, 409)
        for browser in (Client(), browser):
            info = self.send(PAY, dict(phone=d.phone, number=d.number), browser).json()
            self.assertTrue(info['signIn'])
            self.assertNotIn('payment', info)
        self.client.post('/customer/logout/')
        force_portal_login(self.client, self.owner.user, 'customer')
        self.assertEqual(self.send(PAY, dict(number=d.number)).json()['payment']['amount'], '23.00')
        history = self.send(HISTORY)
        self.assertIn('no-store', history['Cache-Control'])
        row = history.json()['rows'][0]
        self.assertEqual(row['number'], d.number)
        self.assertNotIn('phone', row)
        self.assertNotIn('reference', row['payment'])
        self.assertEqual(row['events'][0]['label'], 'Request received')

    def test_quote_cannot_be_submitted_under_a_different_account(self):
        route = {key: self.body[key] for key in ('type', 'pickup', 'destination')}
        quote = self.send('/api/fare/', route).json()
        self.assertEqual(quote['account'], self.owner.code)
        force_portal_login(self.client, self.other.user, 'customer')
        self.assertEqual(self.send(BOOK, dict(self.body, account=quote['account'])).status_code, 409)
        self.assertFalse(Delivery.objects.exists())

    def test_guest_link_requires_authorized_staff_and_confirmation(self):
        guest = Client()
        self.send(BOOK, self.body, guest)
        d = Delivery.objects.get()
        self.assertIsNone(d.customer)
        self.assertEqual(self.send(HISTORY).json()['total'], 0)
        url = f'/dashboard/delivery/{d.pk}/customer/'
        data = dict(verified='yes', code=self.owner.code)
        self.assertEqual(self.send(url, data).status_code, 401)
        staff = Client()
        viewer = User.objects.create_user('viewer', is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename='view_delivery'))
        staff.force_login(viewer)
        self.assertEqual(self.send(url, data, staff).status_code, 403)
        staff.force_login(self.staff)
        for changes in ({'verified':''}, {'code':'no'}):
            self.assertEqual(self.send(url, {**data, **changes}, staff).status_code, 400)
        self.assertTrue(self.send(url, data, staff).json()['hasCustomer'])
        self.assertEqual(self.send(url, dict(data, code=self.other.code), staff).status_code, 409)
        self.assertEqual(self.send(HISTORY).json()['total'], 1)
        self.assertTrue(self.send(PAY, {'number':d.number}, guest).json()['locked'])
        d.refresh_from_db()
        self.assertEqual(d.linked_by, self.staff)
        self.assertEqual(d.customer, self.owner)

    def test_pagination_search_totals_and_legacy(self):
        for i in range(13):
            d = Delivery.objects.create(customer=self.owner if i else self.other, request_id=uuid.uuid4(),
                                        type=SERVICES[0], pickup=f'Osu {i}', destination='Tema',
                                        status=Status.DELIVERED if i%2 else Status.RECEIVED)
            if i != 1:
                Payment.objects.create(delivery=d, amount='23.00', method='cash',
                                       paid_at=timezone.now() if i%2 else None)
        main = self.send(HISTORY).json()
        self.assertEqual(main['counts'], dict(total=12, active=6, delivered=6, due=6))
        self.assertEqual(len(main['rows']), 5)
        self.assertEqual(main['featured']['number'], d.number)
        self.assertEqual(len(self.send(HISTORY, dict(view='deliveries',page='2')).json()['rows']), 2)
        self.assertEqual(self.send(HISTORY, dict(view='deliveries',q='Osu 12')).json()['total'], 1)
        for mode, total in [('paid',5),('due',6),('cash',11),('momo',0)]:
            self.assertEqual(self.send(HISTORY, dict(view='payments',filter=mode)).json()['total'], total)

    def test_csrf_and_login_limit(self):
        c = Client(enforce_csrf_checks=True)
        for path in (REGISTER, LOGIN, HISTORY, '/customer/logout/', '/customer/password/'):
            self.assertEqual(c.post(path).status_code, 403)
        browser = Client()
        for _ in range(10):
            browser.post(LOGIN, {})
        self.assertEqual(browser.post(LOGIN, {}).status_code, 429)
