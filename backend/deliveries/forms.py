import re

from django import forms

from .models import Delivery, Rider, StatusEvent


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


class HandoverForm(forms.Form):
    recipient = forms.CharField(label='Name of person receiving the parcel', max_length=100,
                                error_messages={'required': 'Enter the recipient’s name.'})
    received_by = forms.ChoiceField(label='Received by', choices=StatusEvent.ReceivedBy.choices,
                                    error_messages={'required': 'Choose who received the parcel.'})
    handover = forms.ChoiceField(choices=[('yes', 'Confirmed')],
                                 error_messages={'required': 'Confirm the handover.'})

    def clean_recipient(self):
        name = ' '.join(self.cleaned_data['recipient'].split())
        if not any(char.isalpha() for char in name):
            raise forms.ValidationError('Enter a name containing at least one letter.')
        return name

    def proof(self, user):
        return {
            'recipient': self.cleaned_data['recipient'],
            'received_by': self.cleaned_data['received_by'],
            'recorded_by': user.get_full_name().strip() or user.get_username(),
        }
