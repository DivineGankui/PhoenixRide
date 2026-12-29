from django import forms
from django.contrib import admin
from django.utils.html import format_html

from .models import Delivery, Status, StatusEvent

admin.site.site_header = 'PhoenixRide Dispatch'
admin.site.site_title = 'PhoenixRide'
admin.site.index_title = 'Manage deliveries'


class DispatchForm(forms.ModelForm):
    class Meta:
        model = Delivery
        fields = ['status']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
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
    readonly_fields = ('status', 'recorded_at', 'actor')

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
                       'pickup', 'destination', 'package', 'notes')
    fieldsets = (
        ('Dispatch', {'fields': ('number', 'status', ('created_at', 'updated_at'))}),
        ('Customer', {'fields': ('name', 'phone')}),
        ('Delivery details', {'fields': ('type', 'pickup', 'destination', 'package', 'notes')}),
    )
    inlines = [EventInline]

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
            obj.events.create(status=obj.status, actor=request.user)
