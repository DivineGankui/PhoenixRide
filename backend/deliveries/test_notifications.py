import uuid

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase

from .fixtures_login import force_portal_login
from .models import Delivery, Notification, Rider, RiderAccount, SERVICES, STAGES

STAFF = '/dashboard/notifications/'
RIDER = '/rider/notifications/'
User = get_user_model()


class NotificationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.staff = User.objects.create_superuser('dispatch')
        cls.other = User.objects.create_superuser('supervisor')
        cls.driver = User.objects.create_user('driver')
        cls.rider = Rider.objects.create(name='Rider A', phone='0240000000')
        cls.second = Rider.objects.create(name='Rider B', phone='0240000001')
        RiderAccount.objects.create(user=cls.driver, rider=cls.rider, must_change=False)

    def setUp(self):
        cache.clear()
        self.client.force_login(self.staff)
        self.mobile = Client()
        force_portal_login(self.mobile, self.driver, 'rider')
        self.booking = {'name': 'Test Customer', 'phone': '0200000000', 'type': SERVICES[0],
                        'pickup': 'Labone', 'destination': 'Tema', 'requestId': str(uuid.uuid4())}
        self.send('/api/deliveries/', self.booking)
        self.job = Delivery.objects.get()
        self.url = f'/dashboard/delivery/{self.job.pk}/'

    def send(self, path, body, client=None):
        return (client or self.client).post(path, body, content_type='application/json')

    def assign(self, rider, version):
        result = self.send(self.url + 'rider/', {
            'rider': str(rider.pk) if rider else '', 'expected': 'received',
            'version': str(version), 'revision': '1'})
        self.assertEqual(result.status_code, 200)

    def test_deduplicated_and_private(self):
        self.send('/api/deliveries/', self.booking)
        data = self.client.get(STAFF)
        self.assertIn('no-store', data['Cache-Control'])
        self.assertEqual(data.json()['unread'], 1)
        self.assertEqual(data.json()['items'][0]['kind'], 'received')
        for private in ('Test Customer', '0200000000', 'Labone', 'Tema'):
            self.assertNotContains(data, private)
        self.assertEqual(self.mobile.get(RIDER).json()['items'], [])

    def test_independent_reads_and_unread_filter(self):
        key = str(self.client.get(STAFF).json()['newest'])
        for _ in range(2):
            response = self.send(STAFF, {'read': key})
            self.assertEqual(response.json()['unread'], 0)
        self.assertEqual(self.client.get(STAFF + '?filter=unread').json()['items'], [])
        self.assertTrue(self.client.get(STAFF).json()['items'][0]['read'])
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(STAFF + '?summary=1').json(),
                         {'newest': int(key), 'unread': 1})

    def test_mark_all_respects_snapshot_and_pagination(self):
        for _ in range(12):
            self.send('/dashboard/create/', dict(self.booking, requestId=str(uuid.uuid4())))
        feed = self.client.get(STAFF + '?page=2').json()
        self.assertEqual(len(feed['items']), 3)
        self.send(self.url + 'status/', {'expected': 'received', 'status': 'cancelled'})
        latest = self.send(STAFF + '?filter=unread', {'through': str(feed['newest'])}).json()
        self.assertEqual(latest['unread'], 1)
        self.assertEqual(latest['items'][0]['kind'], 'cancelled')
        self.assertEqual(latest['pages'], 1)

    def test_reassignment_revokes_access_and_restores_only_new_notice(self):
        self.assign(self.rider, 0)
        self.assign(self.rider, 1)
        first = self.mobile.get(RIDER).json()
        self.assertEqual(first['unread'], 1)
        self.assertEqual(first['items'][0]['kind'], 'assigned')
        self.assertEqual(self.client.get(STAFF).json()['unread'], 1)
        target = {'read': str(first['newest'])}
        self.assertEqual(self.send(STAFF, target).status_code, 409)
        self.assertEqual(self.send(RIDER, target, self.mobile).json()['unread'], 0)
        self.assign(self.second, 1)
        self.assertEqual(self.mobile.get(RIDER).json()['items'], [])
        self.assertEqual(self.send(RIDER, target, self.mobile).status_code, 409)
        self.assign(None, 2)
        self.assign(self.rider, 3)
        latest = self.mobile.get(RIDER).json()
        self.assertEqual(len(latest['items']), 1)
        self.assertEqual(latest['items'][0]['version'], 4)
        self.assertEqual(latest['unread'], 1)
        self.assertEqual(self.send(RIDER, target, self.mobile).status_code, 409)

    def test_completed_job_and_staff_receipt(self):
        self.assign(self.rider, 0)
        for old, new in zip(STAGES, STAGES[1:]):
            result = self.send(f'/rider/jobs/{self.job.pk}/status/', {
                'expected': old, 'status': new, 'version': '1', 'handover': 'yes',
                'cashCollected': '35.00', 'recipient': 'Private Recipient', 'received_by': 'recipient'}, self.mobile)
            self.assertEqual(result.status_code, 200)
        self.assertEqual(self.mobile.get(RIDER).json()['items'], [])
        response = self.client.get(STAFF)
        self.assertEqual([r['kind'] for r in response.json()['items']], ['delivered', 'received'])
        self.assertNotContains(response, 'Private Recipient')
        self.assertNotContains(self.send('/api/track/', {'number': self.job.number}), 'unread')

    def test_inbox_permissions_and_password_reset(self):
        self.assertEqual(Client().get(STAFF).status_code, 401)
        self.assertEqual(self.mobile.get(STAFF).status_code, 401)
        self.assertEqual(self.client.get(RIDER).status_code, 401)
        self.client.force_login(User.objects.create_user('restricted', is_staff=True))
        self.assertEqual(self.client.get(STAFF).status_code, 403)
        RiderAccount.objects.update(must_change=True)
        self.assertEqual(self.mobile.get(RIDER).status_code, 403)

    def test_bad_requests_and_csrf(self):
        key = str(Notification.objects.get().pk)
        for payload in ({}, {'read': 1}, {'through': '9'*100}, {'read': key, 'through': key}):
            self.assertEqual(self.send(STAFF, payload).status_code, 400)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.staff)
        self.assertEqual(self.send(STAFF, {'read': key}, browser).status_code, 403)
        self.assertEqual(self.client.get(STAFF).json()['unread'], 1)
