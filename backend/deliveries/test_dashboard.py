import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase
from django.utils import timezone

from .models import Delivery, SERVICES, STAGES


class DashboardTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_superuser('admin', password='test-only')
        self.client.force_login(self.user)
        self.data = {'type': SERVICES[0], 'name': 'Customer', 'phone': '0200000000',
                     'pickup': 'Tema', 'destination': 'Osu', 'requestId': str(uuid.uuid4())}
        self.post('create', self.data)
        self.order = Delivery.objects.get()
        self.url = f'delivery/{self.order.pk}'

    def post(self, route, data, client=None):
        return (client or self.client).post('/dashboard/' + route + '/', data,
                                            content_type='application/json')

    def staff(self, *permissions):
        user = get_user_model().objects.create_user('operator', is_staff=True)
        user.user_permissions.set(Permission.objects.filter(
            content_type__app_label='deliveries', codename__in=permissions))
        self.client.force_login(user)

    def test_staff_login_and_logout(self):
        self.client.logout()
        self.assertRedirects(self.client.get('/dashboard/'), '/dashboard/login/')
        self.assertEqual(self.post('data', {}).status_code, 401)
        response = self.client.post('/dashboard/login/', {'username': 'admin', 'password': 'test-only'})
        self.assertEqual(response.url, '/dashboard/')
        self.assertContains(self.client.get('/admin/'), 'Open delivery dashboard')
        self.assertEqual(self.client.post('/dashboard/logout/').url, '/dashboard/login/')
        self.assertEqual(self.client.get(f'/dashboard/{self.url}/').status_code, 401)

    def test_no_permission(self):
        self.staff()
        self.assertEqual(self.client.get('/dashboard/').status_code, 403)
        self.assertEqual(self.post('data', {}).status_code, 403)
        self.assertEqual(self.client.get(f'/dashboard/{self.url}/').status_code, 403)

    def test_viewer_cannot_write(self):
        self.staff('view_delivery')
        response = self.post('data', {})
        self.assertFalse(response.json()['user']['canEdit'])
        self.assertIn('no-store', response['Cache-Control'])
        self.assertEqual(self.post('create', self.data).status_code, 403)
        self.assertEqual(self.post(self.url + '/status', {}).status_code, 403)
        self.assertEqual(self.order.events.count(), 1)

    def test_non_staff_with_permissions_cannot_view(self):
        self.user.is_staff = False
        self.user.save()
        self.assertEqual(self.post('data', {}).status_code, 403)

    def test_pending_search_and_pagination(self):
        for i in range(12):
            self.post('create', {**self.data, 'requestId': str(uuid.uuid4()), 'name': f'Parcel {i}'})
        data = self.post('data', {'section': 'deliveries', 'page': '2'}).json()
        self.assertEqual((data['total'], data['pages'], len(data['rows'])), (13, 2, 1))
        self.assertEqual(data['counts'], {'received': 13})
        self.assertEqual(len(self.post('data', {}).json()['rows']), 6)
        for term in ('Customer', self.order.number.lower(), '020 000 0000', 'osu', 'Tema'):
            self.assertTrue(self.post('data', {'q': term}).json()['rows'])
        self.assertEqual(self.post('data', {'status': 'active'}).json()['total'], 0)
        self.assertEqual(self.post('data', {'service': SERVICES[1]}).json()['total'], 0)

    def test_reports_and_activity(self):
        Delivery.objects.update(created_at=timezone.now() - timedelta(days=10))
        self.assertFalse(self.post('data', {'section': 'analytics'}).json()['periodCounts'])
        report = self.post('data', {'section': 'analytics', 'days': '30'}).json()
        self.assertEqual(report['byService'], {SERVICES[0]: 1})
        self.assertEqual(report['series'][-11]['counts'], {'received': 1})
        event = self.post('data', {'section': 'activity', 'days': '1'}).json()['rows'][0]
        self.assertEqual(event['actor'], 'admin')
        self.assertEqual(event['number'], self.order.number)

    def test_transition_history_and_tracking(self):
        self.staff('change_delivery')
        for old, new in zip(STAGES, STAGES[1:]):
            data = {'expected': old, 'status': new}
            if new == 'delivered':
                data.update(version='0', cashCollected='35.00', recipient='Test Recipient', received_by='recipient', handover='yes')
            result = self.post(self.url + '/status', data)
            self.assertEqual(result.json()['events'][-1]['actor'], 'operator')
            track = self.client.post('/api/track/', {'number': self.order.number},
                                     content_type='application/json').json()
            self.assertEqual(track['status'], new.label)
        self.assertFalse(result.json()['next'])
        self.assertEqual(self.order.events.count(), len(STAGES))

    def test_conflict_and_cancel(self):
        def change(expected, status):
            return self.post(self.url + '/status', {'expected': expected, 'status': status})
        self.assertEqual(change('received', 'delivered').status_code, 400)
        self.assertEqual(change('received', 'confirmed').status_code, 200)
        stale = change('received', 'cancelled')
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()['delivery']['status'], 'confirmed')
        self.assertEqual(change('confirmed', 'cancelled').status_code, 200)
        self.assertEqual(change('cancelled', 'confirmed').status_code, 400)
        self.assertEqual(self.order.events.count(), 3)

    def test_creation_and_csrf(self):
        self.assertEqual(self.post('create', self.data).status_code, 200)
        self.assertEqual(Delivery.objects.count(), 1)
        self.assertEqual(self.order.events.get().actor, self.user)
        self.assertEqual(self.post('create', {**self.data, 'phone': 'bad'}).status_code, 400)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.user)
        self.assertEqual(self.post(self.url + '/status', {}, browser).status_code, 403)
        self.assertEqual(self.post('create', self.data, browser).status_code, 403)
