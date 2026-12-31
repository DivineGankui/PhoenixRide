"""Paystack hosted Mobile Money checkout. No live keys, PINs or wallet credentials."""
import hashlib
import hmac
import http.client
import json
import re
import time

from django.conf import settings


class GatewayError(Exception):
    pass


def enabled():
    return bool(re.fullmatch(r'sk_test_[a-zA-Z0-9_-]{12,200}', settings.PAYSTACK_SECRET_KEY))


def call(path, payload=None):
    if not enabled():
        raise GatewayError
    conn = http.client.HTTPSConnection('api.paystack.co', timeout=8)
    try:
        headers = {'Authorization': 'Bearer ' + settings.PAYSTACK_SECRET_KEY,
                   'Content-Type': 'application/json', 'Accept': 'application/json'}
        body = json.dumps(payload).encode() if payload else None
        conn.request('POST' if payload else 'GET', '/transaction/' + path, body, headers)
        response = conn.getresponse()
        if response.status != 200:
            raise GatewayError
        data = json.loads(response.read(256000))
        if (not isinstance(data, dict) or data.get('status') is not True
                or not isinstance(data.get('data'), dict)):
            raise GatewayError
        return data['data']
    except (OSError, ValueError, http.client.HTTPException, RecursionError) as exc:
        raise GatewayError from exc
    finally:
        conn.close()


def initialize(attempt, email):
    data = call('initialize', {
        'amount': attempt.payment.pesewas, 'currency': 'GHS', 'email': email,
        'reference': attempt.reference, 'channels': ['mobile_money'],
        'callback_url': settings.PAYSTACK_CALLBACK_URL,
    })
    url = data.get('authorization_url')
    if (data.get('reference') != attempt.reference or not isinstance(url, str)
            or not re.fullmatch(r'https://checkout\.paystack\.com/[a-zA-Z0-9._=-]{1,400}', url)):
        raise GatewayError
    return url


def verified_state(attempt):
    data = call('verify/' + attempt.reference)
    if (data.get('reference') != attempt.reference or data.get('currency') != 'GHS'
            or data.get('domain') != 'test' or type(data.get('amount')) is not int
            or data['amount'] != attempt.payment.pesewas):
        raise GatewayError
    status = data.get('status')
    if status == 'success':
        if data.get('channel') != 'mobile_money':
            raise GatewayError
        return 'success'
    if status in ('failed', 'abandoned', 'reversed'):
        return status
    return 'pending'


def signed(body, headers):
    if not enabled():
        return False
    secret = settings.PAYSTACK_WEBHOOK_SECRET
    if secret:
        if not secret.startswith('whsec_'):
            return False
        parts = [part.strip().partition('=') for part in headers.get('Paystack-Signature', '').split(',')]
        stamp = next((v for k, _, v in parts if k == 't'), '')
        if not re.fullmatch(r'[0-9]{1,12}', stamp) or abs(time.time() - int(stamp)) > 300:
            return False
        signatures = [v.partition(':')[2] for k, _, v in parts if k == 'v1']
        body = stamp.encode() + b'.' + body
    else:
        secret = settings.PAYSTACK_SECRET_KEY
        signatures = [headers.get('X-Paystack-Signature', '')]
    digest = hmac.new(secret.encode(), body, hashlib.sha512).hexdigest()
    return any(re.fullmatch('[a-f0-9]{128}', s) and hmac.compare_digest(digest, s)
               for s in signatures)
