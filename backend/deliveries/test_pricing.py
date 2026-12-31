import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.test import Client, TestCase

from .models import Delivery, Notification, RateCard, SERVICES
from .pricing import current

User = get_user_model()


class PricingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.staff = User.objects.create_superuser('owner')

    def setUp(self):
        cache.clear()
        self.client.force_login(self.staff)
        self.route = {'pickup': 'Oxford Street, Osu', 'destination': 'East Legon',
                      'type': 'Local Delivery'}
        self.form = dict(self.route, name='Sample', phone='0240000000',
                         requestId=str(uuid.uuid4()), fareVersion='0')
        self.settings = {**current()['settings'], 'version': '0'}

    def send(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def estimate(self, **changes):
        return self.send('/api/fare/', {**self.route, **changes}, Client()).json()['fare']

    def save(self, **changes):
        return self.send('/dashboard/pricing/', {**self.settings, **changes})

    def book(self, **changes):
        return self.send('/api/deliveries/', {**self.form, **changes}, Client())

    def test_sample_fees_and_service_choices(self):
        fare = self.estimate()
        self.assertEqual((fare['total'], fare['base'], fare['route']), ('23.00', '15.00', '8.00'))
        self.assertTrue(fare['sample'])
        self.assertEqual(self.estimate(pickup=' east  legon ', destination='OSU')['total'], '23.00')
        self.assertEqual(self.estimate(destination='Ridge')['total'], '15.00')
        self.assertEqual(self.estimate(destination='Tema')['total'], '35.00')
        self.assertEqual(self.estimate(type=SERVICES[1])['total'], '33.00')
        self.assertIn('Osu', Client().get('/api/areas/').json()['areas'])

    def test_unknown_ambiguous_and_longer_matches(self):
        for address in ('Osudoku', 'Unknown', 'Osu / Tema'):
            self.assertEqual(self.estimate(pickup=address)['manual'], 'area')
        self.assertEqual(self.estimate(destination='East Legon Hills')['toZone'], 'C')
        self.assertEqual(self.estimate(type=SERVICES[3])['manual'], 'service')
        self.assertEqual(self.book(pickup='Unknown').json()['fare']['manual'], 'area')

    def test_setting_routing_and_exact_pesewas(self):
        settings = {'Local Delivery': '15.10', 'AB': '0.20', 'sample': 'no', 'A': 'New Area, Osu'}
        self.assertEqual(self.save(**settings).status_code, 200)
        fare = self.estimate(pickup='New Area')
        self.assertEqual(fare['total'], '15.30')
        self.assertFalse(fare['sample'])
        self.assertEqual(self.save(AB='7').status_code, 409)
        self.assertEqual(RateCard.objects.get().editor, self.staff)

    def test_locked_snapshot_and_idempotent_retry(self):
        created = self.book().json()
        self.save(AB='42')
        self.assertEqual(self.estimate()['total'], '57.00')
        self.assertEqual(self.book().json(), created)
        self.assertEqual(self.book(destination='Labone').status_code, 409)
        job = Delivery.objects.get()
        self.assertEqual(self.client.get(f'/dashboard/delivery/{job.pk}/').json()['fare']['total'], '23.00')
        self.assertEqual(Notification.objects.count(), 1)
        self.assertNotIn('fare', self.send('/api/track/', {'number': job.number}).json())

    def test_stale_quote_must_be_reviewed(self):
        version = self.save(AB='5').json()['version']
        self.assertEqual(version, current()['version'])
        for path in ('/api/deliveries/', '/dashboard/create/'):
            stale = self.send(path, self.form)
            self.assertEqual(stale.status_code, 409)
            self.assertTrue(stale.json()['fareChanged'])
        self.assertFalse(Delivery.objects.exists())
        self.assertFalse(Notification.objects.exists())
        self.form['fareVersion'] = current()['version']
        self.assertEqual(self.send('/dashboard/create/', self.form).json()['fare']['total'], '20.00')

    def test_server_rejects_invalid_prices_and_malformed_routes(self):
        for change in ({'AB': '-1'}, {'BB': '3.001'}, {'A': 'OSU,  osu '}, {'A': 'Tema'},
                       {'sample': 'maybe'}, {'CC': ''}, {'new': '5'}, {'Local Delivery': '0'}):
            self.assertEqual(self.save(**change).status_code, 400)
        self.assertEqual(self.book(total='1.00').status_code, 400)
        for bad in ({'type': 'Fake'}, {'pickup': 'East Legon'}, {'pickup': ' '}, {'phone': '123'}):
            self.assertEqual(self.send('/api/fare/', {**self.route, **bad}).status_code, 400)
        self.assertFalse(RateCard.objects.exists())

    def test_access_and_csrf(self):
        self.assertEqual(self.send('/dashboard/pricing/', self.settings, Client()).status_code, 401)
        viewer = User.objects.create_user('viewer', is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename='view_delivery'))
        self.client.force_login(viewer)
        self.assertEqual(self.save().status_code, 403)
        self.assertEqual(self.send('/dashboard/data/', {'section': 'pricing'}).status_code, 403)
        viewer.user_permissions.add(Permission.objects.get(codename='change_ratecard'))
        self.assertEqual(self.send('/dashboard/data/', {'section': 'pricing'}).status_code, 200)
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.staff)
        self.assertEqual(self.send('/dashboard/pricing/', self.settings, browser).status_code, 403)
        self.assertEqual(self.save().status_code, 200)
