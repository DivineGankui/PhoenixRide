import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase

from .models import AssignmentEvent, Delivery, Rider, SERVICES, Status


class RiderTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = get_user_model().objects.create_superuser('dispatcher')
        cls.order = Delivery.objects.create(
            request_id=uuid.uuid4(), name='Customer', phone='0200000000', pickup='Tema',
            destination='Airport', type=SERVICES[0])
        cls.order.events.create(status=cls.order.status)
        cls.rider = Rider.objects.create(name='Test rider', phone='+233200000001')
        cls.other = Rider.objects.create(name='Another rider', phone='+233200000002')
        cls.profile = {'name': 'New rider', 'phone': '020 000 0003', 'vehicle': 'bike',
                       'area': 'Tema', 'plate': 'm 11', 'on_duty': 'true'}
        cls.route = f'delivery/{cls.order.pk}/rider'

    def setUp(self):
        cache.clear()
        self.client.force_login(self.admin)

    def post(self, path, data, browser=None):
        return (browser or self.client).post('/dashboard/' + path + '/', data,
                                             content_type='application/json')

    def assign(self, rider, version=0, expected='received', **kwargs):
        return self.post(self.route, {
            'rider': str(rider.pk) if rider else '', 'version': str(version),
            'expected': expected, 'revision': '1', **kwargs})

    def staff(self, *permissions):
        user = get_user_model().objects.create_user('staff', is_staff=True)
        user.user_permissions.set(Permission.objects.filter(
            content_type__app_label='deliveries', codename__in=permissions))
        self.client.force_login(user)

    def test_create_edit_and_duplicate_phone(self):
        response = self.post('riders/create', self.profile)
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual(self.client.get('/dashboard/riders/').json()['riders'][0]['id'], data['id'])
        self.assertEqual(data['plate'], 'M 11')
        self.assertEqual(data['phone'], '+233200000003')
        duplicate = self.post('riders/create', {**self.profile, 'phone': '+233200000003'})
        self.assertEqual(duplicate.status_code, 400)
        self.assertIn('phone', duplicate.json()['fields'])
        update = {**self.profile, 'on_duty': 'false', 'revision': '1'}
        path = f"riders/{data['id']}"
        self.assertFalse(self.post(path, update).json()['onDuty'])
        self.assertEqual(self.post(path, update).status_code, 409)
        self.assertEqual(self.post('riders/create', {**self.profile, 'phone': 'abc'}).status_code, 400)

    def test_assignment_and_tracking_privacy(self):
        def track():
            return self.client.post('/api/track/', {'number': self.order.number},
                                    content_type='application/json').json()
        public = track()
        first = self.assign(self.rider).json()
        self.assertEqual(first['rider']['id'], self.rider.pk)
        self.assertEqual(first['assignments'][0]['actor'], 'dispatcher')
        self.assertEqual(self.assign(self.other, 1).json()['rider']['id'], self.other.pk)
        result = self.assign(None, 2).json()
        self.assertIsNone(result['rider'])
        self.assertEqual([e['rider'] for e in result['assignments']],
                         [None, self.other.name, self.rider.name])
        self.assertEqual(self.order.events.count(), 1)
        self.assertEqual(track(), public)
        self.assertNotIn('rider', public)

    def test_duty_and_conflict(self):
        self.assertEqual(self.assign(self.rider).status_code, 200)
        self.assertEqual(self.assign(self.other).status_code, 409)
        self.assertEqual(self.assign(self.other, 1, 'confirmed').status_code, 409)
        self.assertEqual(self.assign(self.other, 1, revision='2').status_code, 409)
        Rider.objects.update(on_duty=False)
        self.assertEqual(self.assign(self.other, 1).status_code, 409)
        self.assertEqual(self.assign(None, 1).status_code, 200)
        self.assertEqual(AssignmentEvent.objects.count(), 2)

    def test_counts_filters_and_closed_orders(self):
        def count(key):
            return self.post('data', {'section': 'deliveries', 'rider': key}).json()['total']
        self.assertEqual(count('unassigned'), 1)
        self.assign(self.rider)
        self.assertEqual(count('assigned'), 1)
        self.assertEqual(count(str(self.rider.pk)), 1)
        self.assertEqual(count('unassigned'), 0)
        def workload():
            rows = self.post('data', {'section': 'riders'}).json()['riders']
            return next(r for r in rows if r['id'] == self.rider.pk)
        self.assertEqual(workload()['active'], 1)
        for status in (Status.CANCELLED, Status.DELIVERED):
            Delivery.objects.update(status=status)
            self.assertEqual(self.assign(None, 1, status).status_code, 409)
            self.assertEqual(workload()['active'], 0)
            self.assertEqual(count('assigned'), 0)
        self.assertEqual(workload()['completed'], 1)
        self.assertEqual(count(str(self.rider.pk)), 1)

    def test_rider_data_requires_access(self):
        self.assign(self.rider)
        self.staff('change_delivery')
        self.assertEqual(self.client.get('/dashboard/riders/').status_code, 403)
        self.assertEqual(self.post('data', {'section': 'riders'}).status_code, 403)
        self.assertNotIn('rider', self.client.get(f'/dashboard/delivery/{self.order.pk}/').json())
        self.assertNotIn('rider__name', self.post('data', {}).json()['rows'][0])
        self.assertEqual(self.assign(None, 1).status_code, 403)

    def test_read_only(self):
        self.staff('view_delivery', 'view_rider')
        self.assertEqual(self.client.get('/dashboard/riders/').status_code, 200)
        self.assertEqual(self.assign(self.rider).status_code, 403)
        self.assertEqual(self.post('riders/create', self.profile).status_code, 403)
        self.assertEqual(self.post(f'riders/{self.rider.pk}', self.profile).status_code, 403)

    def test_dispatcher_and_csrf(self):
        self.staff('change_delivery', 'view_rider')
        self.assertEqual(self.assign(self.rider).status_code, 200)
        self.assertEqual(self.post('riders/create', self.profile).status_code, 403)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.admin)
        self.assertEqual(self.post(self.route, {}, browser).status_code, 403)
        self.assertEqual(self.post('riders/create', self.profile, browser).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get('/dashboard/riders/').status_code, 401)
