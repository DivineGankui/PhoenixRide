"""Configure PhoenixRide test payments without putting secrets into shell history."""
from getpass import getpass
import os
from pathlib import Path
import re
import sys

if __name__ == '__main__':
    root = Path(__file__).resolve().parent
    data = Path(os.environ.get('PHOENIX_DATA_DIR', Path.home() / '.phoenixride')).resolve()
    if data == root or root in data.parents or 'htdocs' in [s.lower() for s in data.parts]:
        sys.exit('Choose a private PHOENIX_DATA_DIR outside the project and web root.')
    key = getpass('Paystack TEST secret key (hidden, Enter to skip): ').strip()
    if not key:
        sys.exit('No changes made. Cash on delivery is available.')
    if not re.fullmatch(r'sk_test_[a-zA-Z0-9_-]{12,200}', key):
        sys.exit('Expected a Paystack sk_test_ secret key. No changes made.')
    data.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = data / 'paystack-test.key'
    if target.exists() and input('Replace the existing TEST key? Type YES: ') != 'YES':
        sys.exit('No changes made.')
    temp = data / 'paystack-test.key.tmp'
    with os.fdopen(os.open(temp, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as f:
        f.write(key)
    temp.replace(target)
    print('Test key saved outside PhoenixRide. Restart py run_local.py.')
