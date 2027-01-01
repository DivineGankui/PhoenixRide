import secrets

from django.db import models


def tracking_code():
    raw = secrets.token_hex(10).upper()
    return 'PR-' + '-'.join(raw[i:i+5] for i in range(0, len(raw), 5))


class Status(models.TextChoices):
    RECEIVED = 'received', 'Request received'
    CONFIRMED = 'confirmed', 'Confirmed'
    PICKED_UP = 'picked_up', 'Picked up'
    IN_TRANSIT = 'in_transit', 'Out for delivery'
    DELIVERED = 'delivered', 'Delivered'
    CANCELLED = 'cancelled', 'Cancelled'


STAGES = [s for s in Status if s != Status.CANCELLED]
SERVICES = (
    'Local Delivery', 'Same-Day Delivery', 'Nationwide Delivery',
    'International Delivery', 'Corporate Delivery', 'Food & E-commerce',
)


class Rider(models.Model):
    class Vehicle(models.TextChoices):
        BIKE = 'bike', 'Motorbike'
        CAR = 'car', 'Car'
        VAN = 'van', 'Van'
        BICYCLE = 'bicycle', 'Bicycle'

    name = models.CharField(max_length=100)
    phone = models.CharField(max_length=25, unique=True)
    area = models.CharField(max_length=80, blank=True)
    vehicle = models.CharField(max_length=12, choices=Vehicle, default=Vehicle.BIKE)
    plate = models.CharField(max_length=20, blank=True)
    on_duty = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1, editable=False)

    class Meta:
        ordering = ['name', 'pk']

    def __str__(self):
        return self.name


def customer_code():
    return 'C-' + secrets.token_hex(6).upper()


class Customer(models.Model):
    user = models.OneToOneField('auth.User', related_name='customer', on_delete=models.CASCADE)
    code = models.CharField(max_length=14, unique=True, default=customer_code, editable=False)


class Delivery(models.Model):
    customer = models.ForeignKey(Customer, null=True, editable=False, on_delete=models.PROTECT,
                                 related_name='deliveries')
    linked_by = models.ForeignKey('auth.User', null=True, editable=False, on_delete=models.SET_NULL,
                                  related_name='+')
    fare = models.JSONField(null=True, editable=False)
    rider = models.ForeignKey(Rider, null=True, blank=True, related_name='deliveries',
                              on_delete=models.PROTECT, editable=False)
    assignment_version = models.PositiveIntegerField(default=0, editable=False)
    number = models.CharField(max_length=26, unique=True, default=tracking_code, editable=False)
    request_id = models.UUIDField(unique=True, editable=False)
    status = models.CharField(max_length=16, choices=Status, default=Status.RECEIVED, db_index=True)
    name = models.CharField('customer', max_length=100)
    phone = models.CharField(max_length=100)
    pickup = models.CharField(max_length=100)
    destination = models.CharField('drop-off', max_length=100)
    type = models.CharField('service', max_length=50, choices=[(s, s) for s in SERVICES])
    package = models.CharField(max_length=80, blank=True)
    notes = models.TextField(max_length=250, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name_plural = 'deliveries'

    def __str__(self):
        return self.number

    def record_status(self, actor, **proof):
        """Called in the same transaction as the booking or status update."""
        if self.rider_id and self.status in (Status.CANCELLED, Status.DELIVERED):
            from .location import clear_share
            clear_share(self.rider_id, self.pk)
        self.events.create(status=self.status, actor=actor, **proof)
        if self.status in (Status.RECEIVED, Status.DELIVERED, Status.CANCELLED):
            Notification.objects.create(delivery=self, kind=self.status)

    def allowed_next(self):
        if self.status in (Status.DELIVERED, Status.CANCELLED):
            return []
        return [STAGES[STAGES.index(self.status) + 1], Status.CANCELLED]


class StatusEvent(models.Model):
    class ReceivedBy(models.TextChoices):
        RECIPIENT = 'recipient', 'Intended recipient'
        REPRESENTATIVE = 'representative', 'Authorised person'
        RECEPTION = 'reception', 'Reception or security'

    cancellation_reason = models.CharField(max_length=60, blank=True, editable=False)
    # Only populated on new, confirmed handovers. Older events have no proof.
    recipient = models.CharField(max_length=100, blank=True, editable=False)
    received_by = models.CharField(max_length=16, choices=ReceivedBy, blank=True, editable=False)
    recorded_by = models.CharField(max_length=320, blank=True, editable=False)
    delivery = models.ForeignKey(Delivery, on_delete=models.CASCADE, related_name='events')
    status = models.CharField(max_length=16, choices=Status)
    recorded_at = models.DateTimeField(auto_now_add=True)
    actor = models.ForeignKey('auth.User', on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        ordering = ['recorded_at', 'pk']
        constraints = [
            models.UniqueConstraint(fields=['delivery', 'status'], name='one_event_per_stage')
        ]

    def __str__(self):
        return self.get_status_display()


class AssignmentEvent(models.Model):
    delivery = models.ForeignKey(Delivery, related_name='assignments', on_delete=models.CASCADE)
    rider = models.ForeignKey(Rider, null=True, on_delete=models.PROTECT)
    actor = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL)
    recorded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-recorded_at', '-pk']


class RiderAccount(models.Model):
    rider = models.OneToOneField(Rider, on_delete=models.CASCADE, related_name='account')
    user = models.OneToOneField('auth.User', on_delete=models.CASCADE, related_name='rider_account')
    must_change = models.BooleanField(default=True)
    revision = models.PositiveIntegerField(default=1)

    class Meta:
        permissions = [('manage_rider_access', 'Can manage rider login access')]


class Notification(models.Model):
    """One shared event, with an independent read receipt for each account."""
    delivery = models.ForeignKey(Delivery, on_delete=models.CASCADE)
    kind = models.CharField(max_length=16)
    rider = models.ForeignKey(Rider, null=True, on_delete=models.CASCADE)
    version = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    readers = models.ManyToManyField('auth.User', blank=True, related_name='+')

    class Meta:
        ordering = ['-pk']
        constraints = [
            models.UniqueConstraint(fields=['delivery', 'kind', 'version'],
                                    name='unique_delivery_notification'),
        ]


class RateCard(models.Model):
    """Each save publishes a complete revision. Older revisions are never edited."""
    settings = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)
    editor = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL)


class Payment(models.Model):
    class Method(models.TextChoices):
        CASH = 'cash', 'Cash on delivery'
        MOMO = 'momo', 'Mobile Money'

    delivery = models.OneToOneField(Delivery, on_delete=models.PROTECT, related_name='payment')
    method = models.CharField(max_length=5, choices=Method)
    amount = models.DecimalField(max_digits=8, decimal_places=2, null=True)
    quoted_by = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL, related_name='+')
    paid_at = models.DateTimeField(null=True)
    collected_by = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL, related_name='+')
    review = models.BooleanField(default=False)

    @property
    def pesewas(self):
        return int(self.amount * 100)


class Checkout(models.Model):
    payment = models.ForeignKey(Payment, related_name='attempts', on_delete=models.PROTECT)
    reference = models.CharField(max_length=64, unique=True)
    state = models.CharField(max_length=16, default='starting')
    url = models.URLField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    verified_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['-pk']
        constraints = [
            models.UniqueConstraint(fields=['payment'], condition=models.Q(state__in=['starting', 'pending']),
                                    name='one_active_checkout'),
        ]


class Review(models.Model):
    """Completed deliveries keep their customer and final rider."""
    class State(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        HIDDEN = 'hidden', 'Hidden'

    delivery = models.OneToOneField(Delivery, on_delete=models.CASCADE, related_name='review')
    stars = models.PositiveSmallIntegerField()
    comment = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    state = models.CharField(max_length=10, choices=State, default=State.PENDING, db_index=True)
    revision = models.PositiveIntegerField(default=1)
    moderated_by = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL, related_name='+')
    moderated_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        default_permissions = ('view', 'change')
        constraints = [
            models.CheckConstraint(condition=models.Q(stars__range=(1, 5)), name='review_stars_1_to_5'),
        ]


class Refund(models.Model):
    """One full test refund per cancelled payment, with a stable provider reference."""
    class State(models.TextChoices):
        SUBMITTING = 'submitting', 'Submitting'
        UNKNOWN = 'unknown', 'Verify refund'
        PENDING = 'pending', 'Pending'
        PROCESSING = 'processing', 'Processing'
        ATTENTION = 'needs-attention', 'Needs attention'
        FAILED = 'failed', 'Failed'
        PROCESSED = 'processed', 'Processed'

    payment = models.OneToOneField(Payment, on_delete=models.PROTECT, related_name='refund')
    checkout = models.OneToOneField(Checkout, on_delete=models.PROTECT, related_name='refund')
    reference = models.CharField(max_length=64, unique=True)
    transaction_id = models.CharField(max_length=32)
    amount = models.DecimalField(max_digits=8, decimal_places=2)
    state = models.CharField(max_length=16, choices=State, default=State.SUBMITTING, db_index=True)
    approved_by = models.ForeignKey('auth.User', null=True, on_delete=models.SET_NULL, related_name='+')
    approved_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    processed_at = models.DateTimeField(null=True)

    class Meta:
        default_permissions = ('view', 'change')
        constraints = [models.CheckConstraint(condition=models.Q(amount__gt=0), name='positive_refund')]
