from django import forms
from django.contrib import admin
from django.utils.html import format_html

from .forms import HandoverForm
from .settlement import payment_problem, record_collection
from .models import Delivery, Status, StatusEvent

admin.site.site_header = 'PhoenixRide Dispatch'
admin.site.site_title = 'PhoenixRide'
admin.site.index_title = 'Manage deliveries'


class DispatchForm(forms.ModelForm):
    recipient = forms.CharField(required=False, max_length=100, label='Recipient name')
    received_by = forms.ChoiceField(required=False, label='Received by',
                                    choices=[('', 'Select recipient type'), *StatusEvent.ReceivedBy.choices])
    handover = forms.BooleanField(required=False, label='I confirm the parcel was handed over.')

    cash_received = forms.BooleanField(required=False)

    def clean(self):
        values = super().clean()
        if values.get('status') == Status.DELIVERED and self.instance.status != Status.DELIVERED:
            self.handover_form = HandoverForm({
                'recipient': values.get('recipient', ''),
                'received_by': values.get('received_by', ''),
                'handover': 'yes' if values.get('handover') else '',
            })
            if not self.handover_form.is_valid():
                for field, messages in self.handover_form.errors.items():
                    self.add_error(field, messages)
        payment = getattr(self.instance, 'payment', None)
        if payment and values.get('status') != self.instance.status:
            cash = str(payment.amount) if values.get('cash_received') else None
            problem = payment_problem(self.instance, values.get('status'), cash)
            if problem:
                self.add_error(None, problem)
        return values

    class Meta:
        model = Delivery
        fields = ['status']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        payment = getattr(self.instance, 'payment', None)
        if payment and 'cash_received' in self.fields:
            self.fields['cash_received'].label = f'I collected GH₵ {payment.amount} in cash.'
        if 'status' in self.fields:
            options = [Status(self.instance.status), *self.instance.allowed_next()]
            self.fields['status'].choices = [(s.value, s.label) for s in options]
            self.fields['status'].help_text = (
                'Save the next stage after it happens. Customers can see updates immediately. '
                'Delivery and cancellation are final.'
            )


class EventInline(admin.TabularInline):
    model = StatusEvent
    extra = 0
    can_delete = False
    verbose_name_plural = 'Status history'
    readonly_fields = ('status', 'recorded_at', 'actor', 'recipient', 'received_by')

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_view_permission(self, request, obj=None):
        return request.user.has_perm('deliveries.view_delivery') or request.user.has_perm(
            'deliveries.change_delivery'
        )


@admin.register(Delivery)
class DeliveryAdmin(admin.ModelAdmin):
    form = DispatchForm
    list_display = ('number', 'stage', 'type', 'name', 'pickup', 'destination', 'created_at')
    list_filter = ('status', 'type', 'created_at')
    list_per_page = 30
    search_fields = ('number', 'name', 'phone', 'pickup', 'destination')
    readonly_fields = ('number', 'created_at', 'updated_at', 'name', 'phone', 'type',
                       'pickup', 'destination', 'package', 'notes', 'estimate')
    fieldsets = (
        ('Dispatch', {'fields': ('number', 'status', ('created_at', 'updated_at'))}),
        ('Customer', {'fields': ('name', 'phone')}),
        ('Delivery details', {'fields': ('type', 'pickup', 'destination', 'package', 'notes', 'estimate')}),
    )
    inlines = [EventInline]

    def get_fieldsets(self, request, obj=None):
        if obj and obj.status == Status.IN_TRANSIT and self.has_change_permission(request, obj):
            payment = getattr(obj, 'payment', None)
            cash = ('cash_received',) if payment and payment.method == 'cash' and payment.amount else ()
            return self.fieldsets + (('Proof of delivery', {
                'description': 'Complete these fields only when marking a parcel delivered.',
                'fields': ('recipient', 'received_by', 'handover') + cash,
            }),)
        return self.fieldsets

    @admin.display(description='Fare estimate')
    def estimate(self, obj):
        if not obj.fare:
            return 'No saved estimate'
        if not obj.fare['total']:
            return 'Manual quote'
        prefix = 'Sample · ' if obj.fare['sample'] else ''
        return f"{prefix}GH₵ {obj.fare['total']}"

    @admin.display(description='Status', ordering='status')
    def stage(self, obj):
        color = {Status.CANCELLED: '#a32936', Status.DELIVERED: '#10754d',
                 Status.RECEIVED: '#b8400b'}.get(obj.status, '#254e80')
        return format_html(
            '<span style="background:{};color:white;padding:4px 10px;border-radius:12px;'
            'white-space:nowrap">{}</span>', color, obj.get_status_display()
        )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        # Django wraps this change form and its log entries in a transaction.
        if 'status' in form.changed_data:
            super().save_model(request, obj, form, change)
            proof = form.handover_form.proof(request.user) if obj.status == Status.DELIVERED else {}
            record_collection(obj, request.user)
            obj.record_status(request.user, **proof)
