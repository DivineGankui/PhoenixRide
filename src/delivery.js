// Use an international number with the country code. Leave blank to hide calls and WhatsApp.
const businessPhone = ''
export const contact = {
  email: 'divinegankui743@gmail.com',
  phone: businessPhone,
  whatsapp: businessPhone ? 'https://wa.me/' + businessPhone.replace(/\D/g, '') : '',
}

// Demo data stays separate from the interface for a future Django API.
export const demoNumber = 'PR-2026-00001'
export function trackParcel(number) {
  if (number.trim().toUpperCase() !== demoNumber) return null
  return {
    number: demoNumber,
    route: 'Accra to East Legon',
    currentStep: 2,
    steps: ['Order received', 'Package picked up', 'Out for delivery', 'Delivered'],
  }
}

export function validateRequest(data) {
  const errors = {}
  for (const key of ['name', 'phone', 'pickup', 'destination', 'type']) {
    if (!data[key]?.trim()) errors[key] = 'Please complete this field.'
  }
  const phone = data.phone?.replace(/[\s()-]/g, '') || ''
  if (!errors.phone && !/^\+?\d{7,15}$/.test(phone)) {
    errors.phone = 'Enter a phone number with 7 to 15 digits.'
  }
  if (data.pickup && data.pickup.trim().toLowerCase() === data.destination?.trim().toLowerCase()) {
    errors.destination = 'Please provide a different drop-off address.'
  }
  return errors
}

export function prepareRequest(data) {
  const message = [
    'Hello PhoenixRide, please confirm the price and availability for this delivery.',
    '',
    'Service: ' + data.type,
    'Name: ' + data.name.trim(),
    'Phone: ' + data.phone.trim(),
    'Pickup: ' + data.pickup.trim(),
    'Destination: ' + data.destination.trim(),
    data.package?.trim() && 'Package: ' + data.package.trim(),
    data.notes?.trim() && 'Notes: ' + data.notes.trim(),
  ]
    .filter((line) => typeof line === 'string')
    .join('\n')
    .trim()
  const body = encodeURIComponent(message)
  return {
    message,
    email: 'mailto:' + contact.email + '?subject=PhoenixRide%20delivery%20request&body=' + body,
    whatsapp: contact.whatsapp && contact.whatsapp + '?text=' + body,
  }
}
