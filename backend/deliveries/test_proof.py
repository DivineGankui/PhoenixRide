import uuid
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase
from django.utils import timezone

from .fixtures_login import force_portal_login
from .models import Delivery, Rider, RiderAccount, SERVICES, Status


class HandoverTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.staff = get_user_model().objects.create_superuser('dispatch')
        cls.driver = get_user_model().objects.create_user('driver', first_name='Sample Rider')
        rider = Rider.objects.create(name='Sample Rider', phone='0200000000')
        RiderAccount.objects.create(user=cls.driver, rider=rider, must_change=False)
        cls.job = Delivery.objects.create(request_id=uuid.uuid4(), name='Sender', phone='0200000001',
                                          pickup='Tema', destination='Osu', type=SERVICES[0],
                                          status=Status.IN_TRANSIT, rider=rider, assignment_version=3)
        cls.url = f'/dashboard/delivery/{cls.job.pk}/'
        cls.advance = f'/rider/jobs/{cls.job.pk}/status/'
        cls.data = {'expected': 'in_transit', 'status': 'delivered', 'version': '3',
                    'recipient': '  Esi   Mensah  ', 'received_by': 'representative', 'handover': 'yes'}

    def setUp(self):
        cache.clear()
        self.client.force_login(self.staff)
        self.rider = Client()
        force_portal_login(self.rider, self.driver, 'rider')

    def post(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def receipts(self, **filters):
        return self.post('/dashboard/data/', {'section': 'proof', **filters}).json()

    def test_invalid_proof_never_moves_job(self):
        for bad in ({'recipient': ' '}, {'recipient': '9'}, {'recipient': 'A' * 101},
                    {'received_by': 'other'}, {'handover': 'no'}, {'handover': ''}):
            for browser, path in ((self.rider, self.advance), (self.client, self.url + 'status/')):
                response = self.post(path, {**self.data, **bad}, browser)
                self.assertEqual(response.status_code, 400)
        self.job.refresh_from_db()
        self.assertEqual(self.job.status, Status.IN_TRANSIT)
        self.assertFalse(self.job.events.exists())

    def test_receipt_saved_once_and_private(self):
        payload = dict(self.data, recorded_by='Someone else', recorded_at='2020-01-01')
        start = timezone.now()
        result = self.post(self.advance, payload, self.rider)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(self.post(self.advance, payload, self.rider).status_code, 409)
        event = self.job.events.get()
        self.assertEqual(event.recipient, 'Esi Mensah')
        self.assertGreaterEqual(event.recorded_at, start)
        self.assertEqual(event.recorded_by, 'Sample Rider')
        self.assertEqual(self.client.get(self.url).json()['proof']['role'], 'Authorised person')
        public = self.post('/api/track/', {'number': self.job.number})
        self.assertEqual(public.json()['status'], 'Delivered')
        self.assertNotContains(public, 'Mensah')
        self.assertNotContains(public, 'Sample Rider')
        self.assertNotContains(self.rider.get('/rider/jobs/'), 'Mensah')
        self.assertEqual(self.post('/dashboard/data/', {'section': 'proof'}, self.rider).status_code, 401)
        self.assertEqual(self.post('/dashboard/data/', {'section': 'proof'}, Client()).status_code, 401)

    def test_staff_receipts_search_by_handover_date(self):
        result = self.post(self.url + 'status/', self.data)
        self.assertEqual(result.json()['proof']['recordedBy'], 'dispatch')
        for query in ('esi', 'Osu', 'dispatch', self.job.number):
            self.assertEqual(self.receipts(q=query)['rows'][0]['id'], self.job.pk)
        self.assertEqual(self.receipts(q='missing')['total'], 0)
        self.job.events.update(recorded_at=timezone.now()-timedelta(days=9))
        self.assertEqual(self.receipts(days='7')['total'], 0)
        self.assertEqual(self.receipts(days='30')['total'], 1)

    def test_stale_assignment_blocked_for_both_dashboards(self):
        Delivery.objects.filter(pk=self.job.pk).update(assignment_version=4)
        self.assertEqual(self.post(self.advance, self.data, self.rider).status_code, 409)
        self.assertEqual(self.post(self.url + 'status/', self.data).status_code, 409)
        self.assertFalse(self.job.events.exists())

    def test_no_invented_proof_for_old_or_cancelled_deliveries(self):
        self.job.events.create(status='delivered')
        Delivery.objects.filter(pk=self.job.pk).update(status='delivered')
        self.assertIsNone(self.client.get(self.url).json()['proof'])
        self.assertEqual(self.receipts()['total'], 0)

    def test_cancellation_does_not_record_name(self):
        result = self.post(self.url + 'status/', dict(self.data, status='cancelled'))
        self.assertEqual(result.status_code, 200)
        self.assertFalse(self.job.events.get().recipient)
        self.assertFalse(self.receipts()['rows'])
