import re

from django import forms

from .models import Delivery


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
