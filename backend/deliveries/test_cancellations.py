import uuid
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from . import gateway
from .fixtures_login import force_portal_login
from .models import Checkout, Customer, Delivery, Notification, Payment, Refund, Rider, RiderAccount, Status
from .payments import verify

CANCEL = '/customer/cancel/'
DATA = '/dashboard/data/'
HISTORY = '/customer/history/'
HOOK = '/api/payments/webhook/'


@override_settings(PAYSTACK_SECRET_KEY='sk_test_local_mock_only')
class CancellationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.owner = Customer.objects.create(user=users.create_user('booking-owner'))
        cls.admin = users.create_superuser('dispatch')
        cls.rider = Rider.objects.create(name='Rider', phone='0240000001')
        cls.driver = users.create_user('assigned')
        RiderAccount.objects.create(user=cls.driver, rider=cls.rider, must_change=False)
        cls.job = Delivery.objects.create(request_id=uuid.uuid4(), customer=cls.owner, rider=cls.rider,
                                          status=Status.CONFIRMED, name='Customer', phone='0240000000')
        cls.payment = Payment.objects.create(delivery=cls.job, method='momo', amount=Decimal('25.50'))
        cls.url = f'/dashboard/delivery/{cls.job.pk}/refund/'
        cls.body = {'number': cls.job.number, 'reason': 'Duplicate booking', 'expected': 'confirmed'}
        cls.approve = {'action': 'approve', 'amount': '25.50', 'reference': 'PR-paid'}

    def setUp(self):
        cache.clear()
        for role, user in [('staff', self.admin), ('customer', self.owner.user), ('rider', self.driver)]:
            force_portal_login(self.client, user, role)
        stub = patch('deliveries.gateway._request', side_effect=self.provider)
        self.remote = stub.start()
        self.addCleanup(stub.stop)
        self.creates = 0
        self.result = 'pending'
        self.charge_changes = {}
        self.refund_changes = {}

    def provider(self, path, payload=None, **kwargs):
        if path == '/transaction/verify/PR-paid':
            return {**dict(reference='PR-paid', id=22, currency='GHS', amount=2550, domain='test',
                           channel='mobile_money', status='success'), **self.charge_changes}
        row = Refund.objects.get()
        if path == '/refund':
            self.creates += 1
            self.assertEqual(payload, dict(reference=row.reference, currency='GHS',
                                           transaction='PR-paid', amount=2550))
            if self.result == 'timeout':
                raise gateway.GatewayError
        else:
            self.assertEqual(path, '/refund?reference=' + row.reference)
        result = {**dict(transaction={'id': 22, 'reference': 'PR-paid'} if payload else 22,
                         reference=row.reference, amount=2550, currency='GHS', domain='test',
                         status=self.result), **self.refund_changes}
        return result if payload else [result]

    def post(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def paid(self):
        self.payment.paid_at = timezone.now()
        self.payment.save()
        return Checkout.objects.create(payment=self.payment, reference='PR-paid', state='success')

    def cancel(self):
        response = self.post(CANCEL, self.body)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def queue(self, status=''):
        return self.post(DATA, dict(section='cancellations', status=status)).json()

    def test_customer_cash_repeat_and_rider_removal(self):
        self.payment.method = 'cash'
        self.payment.save()
        for _ in range(2):
            data = self.cancel()
            self.assertEqual(data['payment']['state'], 'cancelled')
            self.assertEqual(data['events'][-1]['reason'], self.body['reason'])
        self.assertEqual(self.job.events.count(), 1)
        self.assertEqual(self.job.events.get().actor, self.owner.user)
        self.assertEqual(Notification.objects.filter(kind='cancelled').count(), 1)
        self.assertFalse(self.client.get('/rider/jobs/').json()['active'])
        self.assertEqual(self.queue()['groups']['unpaid'], 1)
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.remote.assert_not_called()

    def test_assigned_owner_only_and_no_public_reason(self):
        self.assertEqual(self.post(CANCEL, self.body, Client()).status_code, 401)
        other = Client()
        user = get_user_model().objects.create_user('someone')
        Customer.objects.create(user=user)
        force_portal_login(other, user, 'customer')
        self.assertEqual(self.post(CANCEL, self.body, other).status_code, 404)
        self.assertEqual(self.post(CANCEL, dict(self.body, reason='invalid')).status_code, 400)
        self.assertEqual(self.post(CANCEL, dict(self.body, expected='received')).status_code, 409)
        self.cancel()
        result = self.post('/api/track/', {'number': self.job.number}, Client())
        self.assertTrue(result.json()['cancelled'])
        self.assertNotIn(self.body['reason'].encode(), result.content)

    def test_cutoff_and_dispatch_override(self):
        for stage in [Status.PICKED_UP, Status.IN_TRANSIT, Status.DELIVERED]:
            Delivery.objects.filter(pk=self.job.pk).update(status=stage)
            self.assertEqual(self.post(CANCEL, dict(self.body, expected=stage)).status_code, 409)
        Delivery.objects.filter(pk=self.job.pk).update(status=Status.PICKED_UP)
        response = self.post(f'/dashboard/delivery/{self.job.pk}/status/', dict(
            expected='picked_up', status='cancelled', reason='Service unavailable'))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['events'][-1]['reason'], 'Service unavailable')

    def test_full_refund_flow_and_ledger(self):
        self.paid()
        data = self.cancel()
        self.assertEqual(data['payment']['refund']['status'], 'awaiting')
        self.assertEqual(self.queue('action')['total'], 1)
        response = self.post(self.url, self.approve)
        self.assertEqual(response.json()['payment']['state'], 'refunding')
        self.assertEqual(Refund.objects.get().approved_by, self.admin)
        self.assertEqual(self.queue('progress')['total'], 1)
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.result = 'processed'
        self.assertEqual(self.post(self.url, {'action': 'check'}).json()['payment']['state'], 'refunded')
        self.assertEqual(self.creates, 1)
        self.assertEqual(self.queue('done')['total'], 1)
        for state, total in [('refunded', 1), ('paid', 0), ('due', 0), ('review', 0), ('refunding', 0)]:
            ledger = self.post(DATA, dict(section='payments', status=state)).json()
            self.assertEqual(ledger['total'], total)
            private = self.post(HISTORY, dict(view='payments', filter=state))
            self.assertEqual(private.json()['total'], total)
            self.assertNotIn(Refund.objects.get().reference.encode(), private.content)
            self.assertNotIn(b'PR-paid', private.content)

    def test_second_charge_after_refund_returns_to_review(self):
        self.paid()
        self.cancel()
        self.result = 'processed'
        self.post(self.url, self.approve)
        extra = Checkout.objects.create(payment=self.payment, state='failed', reference='PR-extra')
        with patch('deliveries.gateway.verified_state', return_value='success'):
            verify(extra)
        self.assertEqual(self.queue('done')['total'], 0)
        payment = self.queue('action')['rows'][0]['payment']
        self.assertEqual(payment['state'], 'review')
        self.assertTrue(payment['refund']['additionalCharge'])
        for state, total in [('refunded', 0), ('review', 1)]:
            ledger = self.post(DATA, dict(section='payments', status=state)).json()
            self.assertEqual(ledger['total'], total)
            private = self.post(HISTORY, dict(view='payments', filter=state))
            self.assertEqual(private.json()['total'], total)
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.assertEqual(self.creates, 1)

    def test_timeout_is_not_a_failure_or_success_and_no_double_refund(self):
        self.paid()
        self.cancel()
        self.result = 'timeout'
        row = self.post(self.url, self.approve).json()['payment']
        self.assertEqual(row['refund']['status'], 'unknown')
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.result = 'processed'
        self.refund_changes = {'currency': 'USD'}
        self.assertEqual(self.post(self.url, dict(action='check')).status_code, 502)
        self.assertIsNone(Refund.objects.get().processed_at)
        self.refund_changes = {}
        self.post(self.url, dict(action='check'))
        self.assertTrue(Refund.objects.get().processed_at)
        self.assertEqual(self.creates, 1)

    def test_late_payment_and_webhook_revalidation(self):
        charge = Checkout.objects.create(payment=self.payment, reference='PR-paid', state='pending')
        self.assertTrue(self.cancel()['payment']['unconfirmed'])
        self.assertEqual(self.queue('action')['total'], 1)
        verify(charge)
        self.assertEqual(self.queue()['groups']['action'], 1)
        self.post(self.url, self.approve)
        event = dict(event='refund.processed', data={'transaction_reference': 'PR-paid'})
        self.assertEqual(self.post(HOOK, event).status_code, 401)
        with patch('deliveries.gateway.signed', return_value=True):
            self.result = 'processing'
            self.assertEqual(self.post(HOOK, event).status_code, 200)
            self.assertEqual(Refund.objects.get().state, 'processing')
            self.result = 'processed'
            self.assertEqual(self.post(HOOK, event).status_code, 200)
            self.assertEqual(Refund.objects.get().state, 'processed')

    def test_invalid_payment_or_reference_cannot_approve(self):
        self.paid()
        self.assertEqual(self.post(self.url, self.approve).status_code, 404)
        self.cancel()
        for wrong in [dict(amount='1'), dict(reference='other')]:
            self.assertEqual(self.post(self.url, {**self.approve, **wrong}).status_code, 409)
        for change in [dict(domain='live'), dict(amount=1), dict(status='reversed'), dict(channel='card')]:
            self.charge_changes = change
            self.assertEqual(self.post(self.url, self.approve).status_code, 502)
        Checkout.objects.create(payment=self.payment, state='success', reference='other')
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.assertFalse(Refund.objects.exists())

    def test_permissions_and_csrf(self):
        self.paid()
        csrf = Client(enforce_csrf_checks=True)
        force_portal_login(csrf, self.owner.user, 'customer')
        force_portal_login(csrf, self.admin, 'staff')
        self.assertEqual(self.post(CANCEL, self.body, csrf).status_code, 403)
        self.cancel()
        self.assertEqual(self.post(self.url, self.approve, csrf).status_code, 403)
        staff = get_user_model().objects.create_user('viewer', is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename='change_delivery'))
        force_portal_login(self.client, staff, 'staff')
        self.assertEqual(self.post(self.url, self.approve).status_code, 403)
        self.remote.assert_not_called()

    @override_settings(PAYSTACK_SECRET_KEY='')
    def test_unconfigured_gateway_does_not_submit(self):
        self.paid()
        self.cancel()
        self.assertEqual(self.post(self.url, self.approve).status_code, 409)
        self.remote.assert_not_called()
