import json
import uuid

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase
from django.urls import reverse

from .models import Delivery, SERVICES, STAGES, Status


class DispatchTests(TestCase):
    def setUp(self):
        cache.clear()
        self.data = {
            'requestId': str(uuid.uuid4()), 'name': 'Sample Customer',
            'phone': '+233 20 000 0000', 'type': SERVICES[0], 'pickup': 'Accra Mall',
            'destination': 'West Hills Mall', 'notes': 'Private directions',
        }

    def book(self, **changes):
        return self.client.post('/api/deliveries/', {**self.data, **changes},
                                content_type='application/json')

    def track(self, number):
        return self.client.post('/api/track/', {'number': number}, content_type='application/json')

    def test_booking_and_retry(self):
        created = self.book()
        self.assertEqual(created.status_code, 201)
        code = created.json()['number']
        self.assertRegex(code, r'^PR-(?:[A-F0-9]{5}-){3}[A-F0-9]{5}$')
        self.assertEqual(self.book().json()['number'], code)
        self.assertEqual(self.book(name='Changed').status_code, 409)
        order = Delivery.objects.get()
        self.assertEqual(order.events.count(), 1)
        self.assertEqual(order.phone, '+233200000000')
        self.assertEqual(order.notes, self.data['notes'])
        self.assertNotEqual(self.book(requestId=str(uuid.uuid4())).json()['number'], code)

    def test_status_is_private_except_progress(self):
        code = self.book().json()['number']
        response = self.track(' ' + code.lower().replace('-', '') + ' ')
        self.assertIn('no-store', response['Cache-Control'])
        result = response.json()
        self.assertEqual(set(result), {'number', 'currentStep', 'status', 'steps',
                                       'updatedAt', 'cancelled', 'final', 'hasPayment'})
        self.assertEqual(result['currentStep'], 0)
        self.assertFalse(result['final'])
        for value in self.data.values():
            self.assertNotIn(value, json.dumps(result))
        self.assertEqual(self.track('PR-2026-00001').status_code, 404)
        self.assertEqual(self.track(' ').status_code, 400)

    def test_all_services(self):
        for service in SERVICES:
            self.assertEqual(self.book(type=service, requestId=str(uuid.uuid4())).status_code, 201)

    def test_validation_and_overposting(self):
        for changes in (dict(name='  '), dict(destination='ACCRA MALL'), dict(type='Fake'),
                        dict(notes='a' * 251), dict(requestId='bad'), dict(phone='x'),
                        dict(status='delivered'), dict(phone=[]), dict(pickup=None)):
            self.assertEqual(self.book(**changes).status_code, 400, changes)
        self.assertFalse(Delivery.objects.exists())
        self.assertEqual(self.client.get('/api/deliveries/').status_code, 405)
        self.assertEqual(self.client.post('/api/track/', '{', content_type='application/json').status_code, 400)
        self.assertEqual(self.client.post('/api/track/', {'number': 'x'}).status_code, 415)

    def test_csrf(self):
        browser = Client(enforce_csrf_checks=True)
        for endpoint, payload in (('/api/deliveries/', self.data), ('/api/track/', {'number': 'x'})):
            self.assertEqual(browser.post(endpoint, payload, content_type='application/json').status_code, 403)
        token = browser.get('/api/csrf/').json()['token']
        result = browser.post('/api/deliveries/', self.data, content_type='application/json',
                              HTTP_X_CSRFTOKEN=token)
        self.assertEqual(result.status_code, 201)

    def test_rate_limit(self):
        for _ in range(12):
            self.book(phone='x')
        self.assertEqual(self.book().status_code, 429)

    def admin_booking(self):
        self.book()
        self.order = Delivery.objects.get()
        self.url = reverse('admin:deliveries_delivery_change', args=[self.order.pk])
        self.assertEqual(self.client.get(self.url).status_code, 302)
        staff = get_user_model().objects.create_user('staff', is_staff=True)
        self.client.force_login(staff)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.staff = get_user_model().objects.create_superuser('dispatcher', password=None)
        self.client.force_login(self.staff)
        self.assertContains(self.client.get(self.url), self.order.number)

    def update(self, status, **extra):
        count = self.order.events.count()
        response = self.client.post(self.url, {
            'status': status, '_save': 'Save', **extra,
            'events-TOTAL_FORMS': count, 'events-INITIAL_FORMS': count,
            'events-MIN_NUM_FORMS': 0, 'events-MAX_NUM_FORMS': 0,
            **{f'events-{n}-id': event.pk for n, event in enumerate(self.order.events.all())},
        })
        self.order.refresh_from_db()
        return response

    def test_admin_workflow(self):
        self.admin_booking()
        self.order.payment.amount = '35.00'
        self.order.payment.save()
        self.assertEqual(self.update(Status.DELIVERED).status_code, 200)
        self.assertEqual(self.order.status, Status.RECEIVED)
        for i, status in enumerate(STAGES[1:], 1):
            extra = {}
            if status == Status.DELIVERED:
                self.assertContains(self.update(status), 'Enter the recipient')
                self.assertEqual(self.order.status, Status.IN_TRANSIT)
                extra = dict(recipient='Sample Receiver', received_by='reception', handover='on', cash_received='on')
            self.assertEqual(self.update(status, **extra).status_code, 302)
            public = self.track(self.order.number).json()
            self.assertEqual(public['currentStep'], i)
            self.assertEqual(public['status'], status.label)
            self.assertEqual(public['final'], status == Status.DELIVERED)
            self.assertEqual(self.order.events.last().actor, self.staff)
        self.update(Status.CANCELLED)
        self.assertEqual(self.order.status, Status.DELIVERED)
        self.assertEqual(self.order.events.count(), len(STAGES))

    def test_cancel(self):
        self.admin_booking()
        self.assertEqual(self.update(Status.CANCELLED).status_code, 302)
        self.update(Status.CONFIRMED)
        result = self.track(self.order.number).json()
        self.assertTrue(result['cancelled'] and result['final'])
        self.assertIsNone(result['currentStep'])
