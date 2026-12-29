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


class Delivery(models.Model):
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

    def allowed_next(self):
        if self.status in (Status.DELIVERED, Status.CANCELLED):
            return []
        return [STAGES[STAGES.index(self.status) + 1], Status.CANCELLED]


class StatusEvent(models.Model):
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
