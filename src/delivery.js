// Use an international number with the country code. Leave blank to hide calls and WhatsApp.
const businessPhone = ''
export const contact = {
  email: 'divinegankui743@gmail.com',
  phone: businessPhone,
  whatsapp: businessPhone ? 'https://wa.me/' + businessPhone.replace(/\D/g, '') : '',
}

export const requiredFields = ['pickup', 'destination', 'type', 'name', 'phone']

export function validateRequest(data) {
  const errors = {}
  for (const key of requiredFields) {
    if (!data[key]?.trim()) errors[key] = 'Please complete this field.'
  }
  const phone = data.phone?.replace(/[\s()-]/g, '') || ''
  if (!errors.phone && !/^\+?\d{7,15}$/.test(phone)) {
    errors.phone = 'Enter a phone number with 7 to 15 digits.'
  }
  if (
    data.pickup?.trim() &&
    data.pickup.trim().toLowerCase() === data.destination?.trim().toLowerCase()
  ) {
    errors.destination = 'Please provide a different drop-off address.'
  }
  return errors
}
