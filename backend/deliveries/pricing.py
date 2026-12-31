"""Area rates in GHS. Only the server can set a booking's fare snapshot."""
import re
from decimal import Decimal

from .models import RateCard, SERVICES

ZONES = ('A', 'B', 'C')
ROUTES = ('AA', 'AB', 'AC', 'BB', 'BC', 'CC')
SAMPLE = {
    'sample': 'yes',
    'A': 'Accra Central, Adabraka, Asylum Down, Cantonments, Labone, Osu, Ridge',
    'B': ('Abelemkpe, Accra Mall, Achimota, Adenta, Airport, Airport Residential, '
          'Dzorwulu, East Legon, Dansoman, Kaneshie, La, Lapaz, Legon, Madina, '
          'Mallam, North Kaneshie, Spintex, Teshie'),
    'C': ('Amasaman, Ashaiman, East Legon Hills, Kasoa, Lashibi, Nungua, Oyibi, '
          'Sakumono, Tema, Tema Community 8, Weija'),
    'AA': '0.00', 'AB': '8.00', 'AC': '20.00', 'BB': '5.00', 'BC': '15.00', 'CC': '10.00',
    'Local Delivery': '15.00', 'Same-Day Delivery': '25.00',
    'Food & E-commerce': '18.00', 'Corporate Delivery': '20.00',
    'Nationwide Delivery': '', 'International Delivery': '',
}


def current(lock=False):
    cards = RateCard.objects.select_for_update() if lock else RateCard.objects
    card = cards.order_by('-pk').first()
    return {
        'version': str(card.pk) if card else '0',
        'settings': card.settings if card else SAMPLE,
        'updated': card.created_at if card else None,
    }


def words(value):
    return ' '.join(re.findall(r'[^\W_]+', value.casefold()))


def validate(settings):
    if set(settings) != set(SAMPLE) or settings['sample'] not in ('yes', 'no'):
        raise ValueError('Send the complete rate card.')
    clean = {'sample': settings['sample']}
    for name in (*SERVICES, *ROUTES):
        value = settings[name].strip()
        if not value and name in SERVICES:
            clean[name] = ''
            continue
        if not re.fullmatch(r'[0-9]{1,5}(?:\.[0-9]{1,2})?', value):
            raise ValueError(f'{name} needs an amount from 0 to 99,999.99 with up to two decimal places.')
        if name in SERVICES and Decimal(value) == 0:
            raise ValueError(f'Enter a positive base fee for {name} or leave it blank for a manual quote.')
        clean[name] = format(Decimal(value), '.2f')
    seen = set()
    for zone in ZONES:
        names = [' '.join(s.split()) for s in settings[zone].split(',') if s.strip()]
        if not names or len(names) > 80:
            raise ValueError(f'Enter between 1 and 80 areas for zone {zone}.')
        for name in names:
            key = words(name)
            if len(key) < 2 or len(name) > 50 or not any(c.isalpha() for c in name):
                raise ValueError(f'Check the area names in zone {zone}. Use 2 to 50 characters.')
            if key in seen:
                raise ValueError(f'List {name} only once across all zones.')
            seen.add(key)
        clean[zone] = ', '.join(names)
    return clean


def areas(settings):
    return [(name.strip(), z) for z in ZONES for name in settings[z].split(',')]


def locate(address, entries):
    # Match complete words. A longer area takes precedence over its own subphrases.
    # If the address mentions conflicting zones, dispatch must check the route.
    text = ' ' + words(address) + ' '
    found = []
    for name, z in sorted(entries, key=lambda a: -len(words(a[0]))):
        token = ' ' + words(name) + ' '
        if token in text:
            found.append((name, z))
            text = text.replace(token, ' | ')
    if len({zone for _, zone in found}) != 1:
        return None, None
    return found[0]


def calculate(data, card):
    rates = card['settings']
    entries = areas(rates)
    origin, a = locate(data['pickup'], entries)
    destination, b = locate(data['destination'], entries)
    base = rates[data['type']]
    result = {
        'version': card['version'], 'sample': rates['sample'] == 'yes', 'total': None,
        'origin': origin, 'destination': destination, 'fromZone': a, 'toZone': b,
    }
    if not base or not a or not b:
        return {**result, 'manual': 'service' if not base else 'area'}
    route = rates[''.join(sorted((a, b)))]
    return {**result, 'base': base, 'route': route,
            'total': format(Decimal(base) + Decimal(route), '.2f')}
