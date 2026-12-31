import time
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase

from .fixtures_login import force_portal_login
from .models import Customer, Delivery, Rider, RiderAccount, SERVICES, Status


class LiveDeliveryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = Customer.objects.create(user=users.create_user('booking'))
        cls.other = Customer.objects.create(user=users.create_user('another'))
        cls.rider = Rider.objects.create(name='Sample', phone='0200000011')
        cls.driver = users.create_user('assigned')
        cls.account = RiderAccount.objects.create(rider=cls.rider, user=cls.driver, must_change=False)
        cls.job = Delivery.objects.create(customer=cls.owner, rider=cls.rider, assignment_version=1,
                                          status=Status.PICKED_UP, request_id=uuid.uuid4())
        cls.path = f'/rider/jobs/{cls.job.pk}/location/'
        cls.fix = dict(lat='5.55', lng='-0.22', accuracy='12.2', age='2')

    def setUp(self):
        cache.clear()
        force_portal_login(self.client, self.driver, 'rider')
        force_portal_login(self.client, self.owner.user, 'customer')

    def post(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def read(self, browser=None, number=None):
        return self.post('/api/location/', {'number': number or self.job.number}, browser)

    def start(self):
        result = self.post(self.path, dict(action='start', version='1'))
        self.assertEqual(result.status_code, 200, result.content)
        return dict(version='1', share=result.json()['share'], action='update', **self.fix)

    def send(self):
        body = self.start()
        self.assertEqual(self.post(self.path, body).status_code, 200)
        return body

    def test_ownership_and_no_coordinates_in_regular_tracking_or_history(self):
        self.send()
        result = self.read()
        self.assertIn('no-store', result['Cache-Control'])
        self.assertEqual(result.json()['state'], 'live')
        self.assertEqual(result.json()['accuracy'], 13)
        self.assertEqual(result.json()['lat'], 5.55)
        self.assertNotIn('share', result.json())
        self.assertEqual(self.read(Client()).status_code, 403)
        force_portal_login(self.client, self.other.user, 'customer')
        self.assertEqual(self.read().status_code, 403)
        self.assertEqual(self.read(number='bad').status_code, 403)
        for path in ('/api/track/', '/customer/history/'):
            force_portal_login(self.client, self.owner.user, 'customer')
            data = {} if 'history' in path else dict(number=self.job.number)
            self.assertNotIn(b'"lat"', self.post(path, data).content)

    def test_original_guest_only_and_owner_link(self):
        guest = Client()
        data = dict(requestId=str(uuid.uuid4()), name='Test', phone='0240000001',
                    pickup='Osu', destination='Legon', type=SERVICES[0])
        number = self.post('/api/deliveries/', data, guest).json()['number']
        self.assertEqual(self.read(guest, number).json()['state'], 'before_pickup')
        replay = Client()
        self.post('/api/deliveries/', data, replay)
        self.assertEqual(self.read(replay, number).status_code, 403)
        Delivery.objects.filter(number=number).update(customer=self.owner)
        self.assertEqual(self.read(guest, number).status_code, 403)
        self.assertEqual(self.read(number=number).status_code, 200)

    def test_invalid_coordinates_and_stale_reading(self):
        body = self.start()
        for k, value in [('age', '20'), ('age', '-1'), ('lat', 'nan'), ('lat', '-91'),
                         ('lng', '181'), ('lng', 'x'), ('accuracy', 'inf'), ('accuracy', '0')]:
            self.assertEqual(self.post(self.path, {**body, k: value}).status_code, 400)
        self.assertNotIn('lat', self.read().json())

    def test_stops_expiry_and_late_packets(self):
        body = self.send()
        self.assertEqual(self.post(self.path, {**body, 'action': 'stop'}).status_code, 200)
        self.assertEqual(self.post(self.path, body).status_code, 409)
        self.assertNotIn('lat', self.read().json())
        new = self.send()
        self.assertEqual(self.post(self.path, body).status_code, 409)
        with patch('time.time', return_value=time.time() + 65):
            self.assertNotIn('lat', self.read().json())
            self.assertEqual(self.post(self.path, new).status_code, 409)

    def test_no_access_when_reassigned_off_duty_or_closed(self):
        body = self.send()
        rows = Delivery.objects.filter(pk=self.job.pk)
        self.rider.on_duty = False
        self.rider.save()
        self.assertNotIn('lat', self.read().json())
        self.assertEqual(self.post(self.path, body).status_code, 409)
        self.rider.on_duty = True
        self.rider.save()
        for status in (Status.RECEIVED, Status.CONFIRMED, Status.DELIVERED, Status.CANCELLED):
            rows.update(status=status)
            self.assertNotIn('lat', self.read().json())
            self.assertEqual(self.post(self.path, body).status_code, 409)
        rows.update(status=Status.IN_TRANSIT, assignment_version=2)
        self.assertNotIn('lat', self.read().json())
        self.assertEqual(self.post(self.path, body).status_code, 409)
        rows.update(rider=None)
        self.assertEqual(self.post(self.path, body).status_code, 404)
        self.assertEqual(self.read().json()['state'], 'waiting')

    def test_one_delivery_at_a_time_and_rider_logout(self):
        first = self.send()
        other = Delivery.objects.create(customer=self.owner, rider=self.rider, assignment_version=1,
                                        status=Status.IN_TRANSIT, request_id=uuid.uuid4())
        old = self.path
        self.path = f'/rider/jobs/{other.pk}/location/'
        self.send()
        self.assertNotIn('lat', self.read().json())
        self.assertEqual(self.post(old, first).status_code, 409)
        self.assertIn('lat', self.read(number=other.number).json())
        self.client.post('/rider/logout/')
        self.assertNotIn('lat', self.read(number=other.number).json())

    def test_csrf_and_unassigned_rider(self):
        body = dict(action='start', version='1')
        self.assertEqual(self.post(self.path, body, Client()).status_code, 401)
        client = Client(enforce_csrf_checks=True)
        force_portal_login(client, self.driver, 'rider')
        self.assertEqual(self.post(self.path, body, client).status_code, 403)
        second = Rider.objects.create(name='Second', phone='0200000012')
        user = get_user_model().objects.create_user('second')
        RiderAccount.objects.create(rider=second, user=user, must_change=False)
        force_portal_login(self.client, user, 'rider')
        self.assertEqual(self.post(self.path, body).status_code, 404)
