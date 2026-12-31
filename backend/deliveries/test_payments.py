import hashlib
import hmac
import json
import time
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import Client, TestCase, override_settings

from . import gateway
from .fixtures_login import force_portal_login
from .models import Checkout, Delivery, Payment, Rider, RiderAccount, SERVICES, Status

ENDPOINT = '/api/payments/'
HOOK = ENDPOINT + 'webhook/'
KEY = 'sk_test_' + 'x' * 24
URL = 'https://checkout.paystack.com/sample'
User = get_user_model()


@override_settings(PAYSTACK_SECRET_KEY=KEY, PAYSTACK_WEBHOOK_SECRET='')
class PaymentTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_superuser('owner')
        cls.rider = Rider.objects.create(name='Test', phone='0240000001')
        cls.driver = User.objects.create_user('driver')
        RiderAccount.objects.create(user=cls.driver, rider=cls.rider, must_change=False)

    def setUp(self):
        cache.clear()
        self.staff = Client()
        self.staff.force_login(self.owner)
        self.driver_client = Client()
        force_portal_login(self.driver_client, self.driver, 'rider')
        self.form = dict(name='Example', phone='0240000000', pickup='Osu', destination='East Legon',
                         requestId=str(uuid.uuid4()), paymentMethod='momo', type=SERVICES[0])
        api = patch('deliveries.gateway.call', side_effect=self.provider)
        self.remote = api.start()
        self.addCleanup(api.stop)
        self.overrides = {}

    def provider(self, path, payload=None):
        if path == 'initialize':
            return {'reference': payload['reference'], 'authorization_url': URL}
        return {**dict(reference=path.split('/')[1], currency='GHS', domain='test', amount=2300,
                       status='success', channel='mobile_money'), **self.overrides}

    def send(self, path, body, browser=None):
        return (browser or self.client).post(path, body, content_type='application/json')

    def book(self, **changes):
        self.form.update(changes)
        result = self.send('/api/deliveries/', self.form)
        self.assertEqual(result.status_code, 201)
        self.job = Delivery.objects.get()
        self.number = self.job.number
        self.path = f'/dashboard/delivery/{self.job.pk}/'
        return result.json()

    def pay(self, action='start', **values):
        return self.send(ENDPOINT, {'number': self.number, 'action': action, **values})

    def start(self):
        result = self.pay(email='sample@example.org')
        self.assertEqual(result.json()['checkout'], URL)
        return Checkout.objects.get()

    def advance(self, old, new, **changes):
        return self.send(self.path + 'status/', dict(expected=old, status=new, **changes), self.staff)

    def event(self, ref, modern=False):
        raw = json.dumps({'event': 'charge.success', 'data': {'reference': ref}}).encode()
        if modern:
            stamp = str(int(time.time()))
            digest = hmac.new(b'whsec_example', stamp.encode() + b'.' + raw, hashlib.sha512).hexdigest()
            headers = {'HTTP_PAYSTACK_SIGNATURE': f't={stamp},v1=whk_demo:{digest}'}
        else:
            headers = {'HTTP_X_PAYSTACK_SIGNATURE': hmac.new(KEY.encode(), raw, hashlib.sha512).hexdigest()}
        return Client(enforce_csrf_checks=True).post(HOOK, raw, content_type='application/json', **headers)

    def test_hosted_request_and_verification(self):
        booked = self.book()
        self.assertEqual(booked['payment']['state'], 'due')
        self.assertEqual(self.pay(amount='1').status_code, 400)
        self.assertEqual(self.pay(email='invalid').status_code, 400)
        attempt = self.start()
        payload = self.remote.call_args.args[1]
        self.assertEqual(payload['amount'], 2300)
        self.assertEqual(payload['currency'], 'GHS')
        self.assertEqual(payload['channels'], ['mobile_money'])
        self.assertEqual(self.client.get(ENDPOINT+'return/?reference=fake').status_code, 302)
        self.assertEqual(self.pay('status').json()['payment']['state'], 'pending')
        self.assertEqual(self.pay('check').json()['payment']['state'], 'paid')
        self.assertEqual(self.pay().status_code, 409)
        self.assertEqual(Checkout.objects.count(), 1)
        attempt.refresh_from_db()
        self.assertEqual(attempt.url, '')

    def test_pending_resume_and_failed_retry(self):
        self.book()
        self.start()
        self.overrides['status'] = 'pending'
        self.assertEqual(self.pay().json()['checkout'], URL)
        self.assertEqual(Checkout.objects.count(), 1)
        self.overrides['status'] = 'failed'
        self.assertEqual(self.pay('check').json()['payment']['state'], 'failed')
        self.assertEqual(self.pay(email='second@example.org').json()['checkout'], URL)
        self.assertEqual(Checkout.objects.count(), 2)
        self.assertIsNone(Payment.objects.get().paid_at)

    def test_invalid_verification_and_mismatched_amount_block_pickup(self):
        self.book()
        self.start()
        self.assertEqual(self.advance('received', 'confirmed').status_code, 200)
        for override in ({'amount': 1}, {'reference': 'wrong'}, {'domain': 'live'},
                         {'currency': 'USD'}, {'channel': 'card'}, {'amount': True}):
            self.overrides = override
            self.assertEqual(self.pay('check').status_code, 502)
        self.assertIsNone(Payment.objects.get().paid_at)
        self.assertEqual(self.advance('confirmed', 'picked_up').status_code, 400)
        self.overrides = {}
        self.assertEqual(self.pay('check').json()['payment']['state'], 'paid')
        self.assertEqual(self.advance('confirmed', 'picked_up').status_code, 200)

    def test_signature_and_replay(self):
        self.book()
        attempt = self.start()
        self.assertEqual(self.send(HOOK, {'event':'charge.success'}).status_code, 401)
        self.assertEqual(self.event(attempt.reference).status_code, 200)
        before = Payment.objects.get().paid_at
        self.assertIsNotNone(before)
        self.assertEqual(self.event(attempt.reference).status_code, 200)
        self.assertEqual(Payment.objects.get().paid_at, before)
        self.assertEqual(self.remote.call_count, 2)

    @override_settings(PAYSTACK_WEBHOOK_SECRET='whsec_example')
    def test_modern_signature_and_late_payment(self):
        self.book()
        attempt = self.start()
        self.assertEqual(self.advance('received', 'cancelled').status_code, 200)
        self.assertEqual(self.pay().status_code, 409)
        self.assertEqual(self.event(attempt.reference).status_code, 401)
        self.assertEqual(self.event(attempt.reference, modern=True).status_code, 200)
        self.assertEqual(self.pay('status').json()['payment']['state'], 'review')
        self.assertEqual(Delivery.objects.get().status, 'cancelled')

    def test_redirect_allowlist_and_outage(self):
        self.book()
        self.remote.side_effect = lambda _, data: {'reference': data['reference'],
                                                   'authorization_url': 'https://example.com/test'}
        self.assertEqual(self.pay(email='test@example.org').status_code, 502)
        self.remote.side_effect = gateway.GatewayError()
        self.assertEqual(self.pay(email='test@example.org').status_code, 502)
        self.assertIsNone(Payment.objects.get().paid_at)

    def test_private_access_and_csrf(self):
        self.book()
        other = Client()
        response = self.send(ENDPOINT, {'number': self.number}, other).json()
        self.assertEqual(response, {'number': self.number, 'locked': True})
        self.assertEqual(self.send(ENDPOINT, dict(number=self.number, phone='0'), other).status_code, 400)
        self.assertEqual(self.send(ENDPOINT, dict(number=self.number, phone='0240000000'),
                                   other).json()['payment']['amount'], '23.00')
        self.assertEqual(self.send(ENDPOINT, {'number':self.number},
                                   Client(enforce_csrf_checks=True)).status_code, 403)
        self.assertEqual(self.send('/dashboard/data/', {'section':'payments'}, self.driver_client).status_code, 401)
        self.assertNotIn('amount', self.send('/api/track/', {'number': self.number}).json())

    def test_limit_payment_access_attempts(self):
        self.book()
        other = Client()
        self.assertEqual(self.pay('mark-paid').status_code, 400)
        for i in range(7):
            result = self.send(ENDPOINT, dict(number=self.number, phone='0241111111'), other)
            self.assertEqual(result.status_code, 400 if i < 6 else 429)
        self.assertEqual(self.pay('status').json()['payment']['state'], 'due')

    def test_reversal_requires_review(self):
        self.book()
        self.start()
        self.assertEqual(self.pay('check').json()['payment']['state'], 'paid')
        self.overrides = {'status': 'reversed'}
        self.assertEqual(self.send(self.path+'payment/', {'action':'check'}, self.staff).status_code, 200)
        self.assertEqual(self.pay('status').json()['payment']['state'], 'review')
        self.assertEqual(self.advance('received', 'confirmed').status_code, 200)
        self.assertEqual(self.advance('confirmed', 'picked_up').status_code, 400)

    def test_manual_quote_and_ledger(self):
        self.book(pickup='Outside coverage')
        self.assertEqual(self.pay('status').json()['payment']['state'], 'quote')
        self.assertEqual(self.pay().status_code, 409)
        quote = dict(action='quote', amount='35.81')
        self.assertEqual(self.send(self.path+'payment/', quote, self.driver_client).status_code, 401)
        self.assertEqual(self.send(self.path+'payment/', quote, self.staff).status_code, 200)
        self.assertEqual(self.send(self.path+'payment/', quote, self.staff).status_code, 409)
        attempt = self.start()
        self.assertEqual(self.remote.call_args.args[1]['amount'], 3581)
        result = self.send('/dashboard/data/', {'section':'payments','q':attempt.reference}, self.staff)
        self.assertEqual(result.json()['rows'][0]['amount'], '35.81')

    def test_cash_and_proof_are_atomic(self):
        self.book(paymentMethod='cash')
        Delivery.objects.update(status='in_transit', rider=self.rider)
        self.assertEqual(self.pay(email='sample@example.org').status_code, 409)
        step = {'status':'delivered', 'expected':'in_transit', 'version':'0', 'handover':'yes',
                'received_by':'recipient', 'recipient':'Ama'}
        url = f'/rider/jobs/{self.job.pk}/status/'
        for change in ({}, {'cashCollected':'1.00'}, {'cashCollected':'23.00','recipient':''}):
            self.assertEqual(self.send(url, {**step, **change}, self.driver_client).status_code, 400)
        self.assertIsNone(Payment.objects.get().paid_at)
        self.assertEqual(Delivery.objects.get().status, Status.IN_TRANSIT)
        step['cashCollected'] = '23.00'
        self.assertEqual(self.send(url, step, self.driver_client).status_code, 200)
        self.assertEqual(self.send(url, step, self.driver_client).status_code, 409)
        self.assertEqual(Payment.objects.get().collected_by, self.driver)
        self.assertEqual(self.pay('status').json()['payment']['state'], 'paid')
        self.remote.assert_not_called()

    @override_settings(PAYSTACK_SECRET_KEY='sk_live_not_allowed')
    def test_test_only_and_method_idempotency(self):
        self.assertFalse(gateway.enabled())
        self.assertEqual(self.send('/api/deliveries/', self.form).status_code, 409)
        created = self.book(paymentMethod='cash')
        self.assertEqual(self.send('/api/deliveries/', self.form).json(), created)
        self.assertEqual(self.send('/api/deliveries/', dict(self.form, paymentMethod='momo')).status_code, 409)
