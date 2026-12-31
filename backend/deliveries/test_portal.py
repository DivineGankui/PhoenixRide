import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase

from .fixtures_login import force_portal_login
from .models import Delivery, Rider, RiderAccount, SERVICES, STAGES

User = get_user_model()


class RiderPortalTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser('owner')
        cls.rider = Rider.objects.create(name='Rider A', phone='+233200000001')
        cls.other = Rider.objects.create(name='Rider B', phone='+233200000002')
        cls.job = cls.booking(cls.rider)
        cls.foreign = cls.booking(cls.other)
        cls.account = RiderAccount.objects.create(
            rider=cls.rider, user=User.objects.create_user('demo'), must_change=False)
        cls.url = f'/dashboard/riders/{cls.rider.pk}/access/'
        cls.status = f'/rider/jobs/{cls.job.pk}/status/'

    @classmethod
    def booking(cls, rider):
        delivery = Delivery.objects.create(
            rider=rider, request_id=uuid.uuid4(), name='Customer', phone='0200000000',
            pickup='Accra', destination='Tema', type=SERVICES[0], assignment_version=1)
        delivery.events.create(status=delivery.status)
        return delivery

    def setUp(self):
        cache.clear()
        force_portal_login(self.client, self.account.user, 'rider')
        self.staff = Client()
        self.staff.force_login(self.admin)
        self.update = {'version': '1', 'expected': 'received', 'status': 'confirmed'}

    def send(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def access(self, action, revision, path=None, username='driver'):
        secret = uuid.uuid4().hex
        response = self.send(path or self.url, {
            'action': action, 'revision': str(revision), 'username': username,
            'new_password1': secret, 'new_password2': secret,
        }, self.staff)
        return response, secret

    def test_setup_login_password_change_and_logout(self):
        url = f'/dashboard/riders/{self.other.pk}/access/'
        response, secret = self.access('create', 0, url)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertNotIn(secret, response.content.decode())
        browser = Client()
        self.assertContains(browser.get('/rider/login/'), 'Sign in')
        self.assertEqual(browser.post('/rider/login/', {
            'username': 'driver', 'password': secret}).url, '/rider/')
        self.assertEqual(browser.get('/rider/').url, '/rider/password/')
        self.assertEqual(browser.get('/rider/jobs/').status_code, 403)
        self.assertEqual(self.send(self.status, self.update, browser).status_code, 403)
        self.assertContains(browser.post('/rider/password/', {
            'new_password1': secret, 'new_password2': secret}), 'different password')
        password = uuid.uuid4().hex
        self.assertEqual(browser.post('/rider/password/', {
            'new_password1': password, 'new_password2': password}).url, '/rider/')
        self.assertEqual(browser.get('/rider/jobs/').json()['active'][0]['id'], self.foreign.pk)
        self.assertEqual(browser.post('/rider/logout/').url, '/rider/login/')
        self.assertEqual(browser.get('/rider/jobs/').status_code, 401)
        self.assertFalse(browser.login(username='driver', password=secret))
        self.assertTrue(browser.login(username='driver', password=password))

    def test_account_permissions_and_collision(self):
        self.assertEqual(self.send(self.url, {}).status_code, 401)
        path = f'/dashboard/riders/{self.other.pk}/access/'
        self.assertEqual(self.access('create', 0, path, 'owner')[0].status_code, 400)
        self.assertEqual(self.access('create', 0, path, '')[0].status_code, 400)
        self.assertFalse(RiderAccount.objects.filter(rider=self.other).exists())
        staff = User.objects.create_user('operator', is_staff=True)
        staff.user_permissions.set(Permission.objects.filter(
            content_type__app_label='deliveries', codename__in=['change_rider', 'change_delivery']))
        self.staff.force_login(staff)
        self.assertEqual(self.access('reset', 1)[0].status_code, 403)
        info = self.send('/dashboard/data/', {'section': 'riders'}, self.staff).json()
        self.assertNotIn('login', info['riders'][0])

    def test_disable_and_restore(self):
        response, _ = self.access('disable', 1)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get('/rider/jobs/').status_code, 401)
        self.assertEqual(self.access('reset', 1)[0].status_code, 409)
        response, secret = self.access('reset', 2)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.post('/rider/login/', {
            'username': 'demo', 'password': secret}).status_code, 302)
        self.assertEqual(self.client.get('/rider/jobs/').status_code, 403)

    def test_rider_can_reach_staff_sign_in_without_access_to_dispatch(self):
        page = self.client.get('/dashboard/', follow=True)
        self.assertRedirects(page, '/dashboard/login/')
        self.assertContains(page, 'Sign in with your staff account')
        self.assertEqual(self.send('/dashboard/data/', {}).status_code, 401)
        self.assertEqual(self.client.get('/rider/jobs/').status_code, 200)
        secret = uuid.uuid4().hex
        self.admin.set_password(secret)
        self.admin.save()
        login = self.client.post('/dashboard/login/', {
            'username': self.admin.username, 'password': secret})
        self.assertEqual(login.url, '/dashboard/')
        self.assertEqual(self.send('/dashboard/data/', {}).status_code, 200)
        self.assertEqual(self.client.get('/rider/jobs/').status_code, 200)

    def test_assignments_and_staff_boundaries(self):
        self.booking(None)
        self.assertEqual(self.staff.get('/rider/jobs/').status_code, 401)
        self.assertEqual(self.client.get('/dashboard/riders/').status_code, 401)
        rows = self.client.get('/rider/jobs/').json()['active']
        self.assertEqual([r['id'] for r in rows], [self.job.pk])
        self.assertEqual(self.send(f'/rider/jobs/{self.foreign.pk}/status/', self.update).status_code, 404)
        self.assertEqual(self.send('/dashboard/data/', {}).status_code, 401)
        self.assertEqual(self.send(self.status, dict(self.update, status='cancelled')).status_code, 400)
        self.assertEqual(self.send(self.status, dict(self.update, status='delivered')).status_code, 400)

    def test_reassigned_and_stale(self):
        Delivery.objects.filter(pk=self.job.pk).update(rider=self.other, assignment_version=2)
        self.assertEqual(self.send(self.status, self.update).status_code, 404)
        Delivery.objects.filter(pk=self.job.pk).update(rider=self.rider, assignment_version=3)
        self.assertEqual(self.send(self.status, self.update).status_code, 409)
        self.assertEqual(self.job.events.count(), 1)

    def test_rider_steps_and_privacy(self):
        for old, new in zip(STAGES, STAGES[1:]):
            payload = dict(self.update, status=new, expected=old)
            if new == 'delivered':
                payload.update(recipient='Test Recipient', received_by='recipient', handover='yes')
            self.assertEqual(self.send(self.status, payload).status_code, 200)
            self.assertEqual(self.send(self.status, payload).status_code, 409)
            self.assertEqual(self.job.events.last().actor, self.account.user)
            public = self.send('/api/track/', {'number': self.job.number}).json()
            self.assertEqual(public['status'], new.label)
            self.assertNotIn('phone', public)
            self.assertNotIn('actor', public)
        data = self.client.get('/rider/jobs/').json()
        self.assertEqual(data['today'], 1)
        self.assertFalse(data['active'])
        self.assertEqual(set(data['history'][0]), {'type', 'status', 'updated_at', 'number'})
        self.assertEqual(self.job.events.count(), len(STAGES))

    def test_csrf(self):
        browser = Client(enforce_csrf_checks=True)
        force_portal_login(browser, self.account.user, 'rider')
        self.assertEqual(self.send(self.status, self.update, browser).status_code, 403)
        browser.force_login(self.admin)
        self.assertEqual(self.send(self.url, {}, browser).status_code, 403)
