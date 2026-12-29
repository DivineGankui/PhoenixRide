import re

from django import forms

from .models import Delivery, Rider


class BookingForm(forms.ModelForm):
    class Meta:
        model = Delivery
        fields = ('name', 'phone', 'pickup', 'destination', 'type', 'package', 'notes')

    def clean_phone(self):
        value = re.sub(r'[\s()-]', '', self.cleaned_data['phone'])
        if not re.fullmatch(r'\+?[0-9]{7,15}', value):
            raise forms.ValidationError('Enter a phone number with 7 to 15 digits.')
        return value

    def clean(self):
        values = super().clean()
        pickup = values.get('pickup', '')
        if pickup and pickup.casefold() == values.get('destination', '').casefold():
            self.add_error('destination', 'Please provide a different drop-off address.')
        return values


class RiderForm(forms.ModelForm):
    class Meta:
        model = Rider
        fields = ('name', 'phone', 'area', 'vehicle', 'plate', 'on_duty')
        error_messages = {'phone': {'unique': 'A rider already uses this phone number.'}}

    def clean_phone(self):
        value = re.sub(r'[\s()-]', '', self.cleaned_data['phone'])
        if re.fullmatch(r'0[0-9]{9}', value):
            value = '+233' + value[1:]
        elif re.fullmatch(r'233[0-9]{9}', value):
            value = '+' + value
        if not re.fullmatch(r'\+?[0-9]{7,15}', value):
            raise forms.ValidationError('Enter a phone number with 7 to 15 digits.')
        return value

    def clean_plate(self):
        return ' '.join(self.cleaned_data['plate'].upper().split())
