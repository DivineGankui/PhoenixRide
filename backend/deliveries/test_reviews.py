import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.test import Client, TestCase

from .fixtures_login import force_portal_login
from .models import Customer, Delivery, Review, Rider, RiderAccount, Status

SUBMIT = '/customer/reviews/'
HISTORY = '/customer/history/'
STAFF = '/dashboard/data/'


class ReviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model().objects
        cls.manager = users.create_superuser('manager')
        cls.buyer = Customer.objects.create(user=users.create_user('buyer'))
        cls.other = Customer.objects.create(user=users.create_user('other'))
        cls.rider = Rider.objects.create(name='Test Rider', phone='0240000001')
        cls.driver = users.create_user('driver')
        RiderAccount.objects.create(user=cls.driver, rider=cls.rider, must_change=False)
        cls.job = cls.booking()
        cls.body = dict(number=cls.job.number, stars='5', comment='Careful handling')

    @classmethod
    def booking(cls, **changes):
        details = dict(rider=cls.rider, customer=cls.buyer, status=Status.DELIVERED,
                       name='Private customer', pickup='Pickup', destination='Drop-off')
        return Delivery.objects.create(request_id=uuid.uuid4(), **{**details, **changes})

    def setUp(self):
        cache.clear()
        for user, role in [(self.manager, 'staff'), (self.buyer.user, 'customer'), (self.driver, 'rider')]:
            force_portal_login(self.client, user, role)

    def post(self, path, data, browser=None):
        return (browser or self.client).post(path, data, content_type='application/json')

    def moderate(self, row, state, revision='1'):
        return self.post(f'/dashboard/reviews/{row.pk}/', dict(state=state, revision=revision))

    def score(self):
        return self.client.get('/rider/jobs/').json()['ratings']

    def test_full_flow_across_three_sessions(self):
        before = self.post(HISTORY, dict(filter='to_rate')).json()
        self.assertTrue(before['rows'][0]['canReview'])
        self.assertEqual(self.post(SUBMIT, self.body).status_code, 201)
        self.assertEqual(self.post(HISTORY, dict(filter='to_rate')).json()['total'], 0)
        self.assertIsNone(self.score()['average'])
        row = Review.objects.get()
        queue = self.post(STAFF, dict(section='reviews', status='pending'))
        self.assertIn('no-store', queue['Cache-Control'])
        self.assertEqual(queue.json()['rows'][0]['id'], row.pk)
        self.assertEqual(self.moderate(row, 'approved').status_code, 200)
        self.assertEqual(self.score(), dict(average=5, count=1, distribution=[1, 0, 0, 0, 0],
                                            comments=[{'stars': 5, 'comment': 'Careful handling'}]))
        self.assertEqual(self.moderate(row, 'hidden').status_code, 409)
        self.assertEqual(self.moderate(row, 'hidden', '2').status_code, 200)
        row.refresh_from_db()
        self.assertEqual(row.moderated_by, self.manager)
        self.assertTrue(row.moderated_at)
        self.assertEqual(self.score()['comments'], [])
        self.assertEqual(self.score()['count'], 0)
        owned = self.post(HISTORY, {}).json()['rows'][0]
        self.assertFalse(owned['canReview'])
        self.assertEqual(owned['review']['state'], 'hidden')
        self.assertEqual(self.moderate(row, 'approved', '3').status_code, 200)
        self.assertEqual(self.score()['count'], 1)

    def test_only_signed_in_owner_of_completed_assigned_job(self):
        self.assertEqual(self.post(SUBMIT, self.body, Client()).status_code, 401)
        unavailable = [self.booking(status=s) for s in Status if s != Status.DELIVERED]
        unavailable += [self.booking(customer=None), self.booking(customer=self.other),
                        self.booking(rider=None)]
        for job in unavailable:
            self.assertEqual(self.post(SUBMIT, dict(self.body, number=job.number)).status_code, 404)
        self.assertFalse(Review.objects.exists())

    def test_validation_and_repeat_requests(self):
        for patch in [dict(stars=x) for x in ('0', '6', '3.5', '05', 'x', 4)] + [
            dict(comment='x'*501), dict(comment='a\x00b'), dict(state='approved'), dict(rider='2')
        ]:
            self.assertEqual(self.post(SUBMIT, {**self.body, **patch}).status_code, 400)
        response = self.post(SUBMIT, self.body)
        self.assertIn('no-store', response['Cache-Control'])
        self.assertEqual(response.json()['state'], 'pending')
        self.assertEqual(self.post(SUBMIT, self.body).status_code, 200)
        self.assertEqual(self.post(SUBMIT, dict(self.body, stars='2')).status_code, 409)
        self.assertEqual(Review.objects.get().stars, 5)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(delivery=self.job, stars=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(delivery=self.booking(), stars=7)

    def test_no_feedback_in_public_lookup_or_elsewhere(self):
        self.post(SUBMIT, self.body)
        self.moderate(Review.objects.get(), 'approved')
        public = self.post('/api/track/', {'number': self.job.number}, Client())
        self.assertNotIn(b'Careful handling', public.content)
        self.assertNotIn('review', public.json())
        force_portal_login(self.client, self.other.user, 'customer')
        self.assertNotIn(b'Careful handling', self.post(HISTORY, {}).content)
        self.assertEqual(self.post(SUBMIT, self.body).status_code, 404)

    def test_rating_distribution_private_and_filtered_queue(self):
        other = Rider.objects.create(name='Another', phone='0240000002')
        for stars in [5, 5, 2, 4]:
            Review.objects.create(delivery=self.booking(), stars=stars, state='approved')
        Review.objects.create(delivery=self.booking(rider=other), stars=1, state='approved')
        Review.objects.create(delivery=self.booking(), stars=1, state='hidden')
        Review.objects.create(delivery=self.booking(), stars=3, state='pending')
        self.assertEqual(self.score(), dict(average=4, count=4, distribution=[2, 1, 0, 1, 0], comments=[]))
        result = self.post(STAFF, dict(section='reviews', q='test rider', stars='5')).json()
        self.assertEqual(result['reviewCounts'], {'approved': 2})
        self.assertEqual(result['total'], 2)

    def test_staff_permissions_and_immutable_review(self):
        user = get_user_model().objects.create_user('operator', is_staff=True)
        row = Review.objects.create(delivery=self.job, stars=4)
        force_portal_login(self.client, user, 'staff')
        user.user_permissions.add(*Permission.objects.filter(
            content_type__app_label='deliveries', codename__in=['view_delivery', 'view_rider']))
        self.assertEqual(self.post(STAFF, dict(section='reviews')).status_code, 403)
        user.user_permissions.add(Permission.objects.get(codename='view_review'))
        self.assertEqual(self.post(STAFF, dict(section='reviews')).status_code, 200)
        self.assertEqual(self.moderate(row, 'approved').status_code, 403)
        user.user_permissions.add(Permission.objects.get(codename='change_review'))
        self.assertEqual(self.moderate(row, 'bogus').status_code, 400)
        edit = self.post(f'/dashboard/reviews/{row.pk}/', dict(state='approved', stars='5', revision='1'))
        self.assertEqual(edit.status_code, 400)
        self.assertEqual(self.moderate(row, 'approved').status_code, 200)

    def test_csrf_required_for_both_writes(self):
        client = Client(enforce_csrf_checks=True)
        force_portal_login(client, self.buyer.user, 'customer')
        force_portal_login(client, self.manager, 'staff')
        self.assertEqual(self.post(SUBMIT, self.body, client).status_code, 403)
        self.assertEqual(self.post('/dashboard/reviews/1/', {}, client).status_code, 403)
        token = client.get('/api/csrf/').json()['token']
        response = client.post(SUBMIT, self.body, content_type='application/json', HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 201)
