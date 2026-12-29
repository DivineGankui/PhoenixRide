import { Motorbike, Zap, Truck, Plane, Building2, ShoppingBag } from 'lucide-react'

export const navItems = [
  ['home', 'Home'],
  ['services', 'Services'],
  ['how-it-works', 'How It Works'],
  ['tracking', 'Track Delivery'],
  ['corporate', 'Corporate'],
  ['contact', 'Contact'],
]

export const corporateService = 'Corporate Delivery'

// One source for the service cards and the delivery form.
export const services = [
  {
    name: 'Local Delivery',
    icon: Motorbike,
    description: 'Send documents and parcels within Accra and surrounding areas.',
  },
  {
    name: 'Same-Day Delivery',
    icon: Zap,
    description: 'Request pickup and delivery today for time-sensitive items.',
  },
  {
    name: 'Nationwide Delivery',
    icon: Truck,
    description: 'Reach customers, friends and family across Ghana.',
  },
  {
    name: 'International Delivery',
    icon: Plane,
    description: 'Ask about destinations, transit times and shipping outside Ghana.',
  },
  {
    name: corporateService,
    icon: Building2,
    description: 'Plan regular pickups and bulk dispatches for your business.',
  },
  {
    name: 'Food & E-commerce',
    icon: ShoppingBag,
    description: 'Deliver meals and online store orders to your customers.',
  },
]
