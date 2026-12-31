"""Start PhoenixRide on loopback. Run with py run_local.py from PowerShell."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get('PHOENIX_DATA_DIR', Path.home() / '.phoenixride')).resolve()
ENV = DATA / 'venv'
PYTHON = ENV / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
MANAGE = ROOT / 'backend' / 'manage.py'


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def main():
    if sys.version_info < (3, 10):
        sys.exit('Use Python 3.10 or newer.')
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm:
        sys.exit('Install Node.js and npm before starting PhoenixRide.')
    os.environ['PHOENIX_DATA_DIR'] = str(DATA)
    DATA.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not PYTHON.is_file():
        print('Creating the PhoenixRide Python environment...', flush=True)
        venv.create(ENV, with_pip=True)
    run(PYTHON, '-m', 'pip', 'install', '--disable-pip-version-check',
        '-r', 'backend/requirements.txt')
    if any(not (ROOT / 'node_modules' / name).exists() for name in ('vite', 'leaflet')):
        run(npm, 'ci')
    run(npm, 'run', 'build')
    run(PYTHON, MANAGE, 'migrate', '--noinput')
    check_admin = (
        'from django.contrib.auth import get_user_model; '
        'print(get_user_model().objects.filter(is_superuser=True, is_active=True).exists())'
    )
    result = subprocess.check_output(
        [PYTHON, MANAGE, 'shell', '-c', check_admin], cwd=ROOT, text=True
    )
    if result.strip().splitlines()[-1] == 'False':
        print('Create your local PhoenixRide administrator account.', flush=True)
        run(PYTHON, MANAGE, 'createsuperuser')
    print('Website   http://127.0.0.1:8000/\nDispatch  http://127.0.0.1:8000/dashboard/', flush=True)
    run(PYTHON, MANAGE, 'runserver', '127.0.0.1:8000')


if __name__ == '__main__':
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(error.returncode)
    except KeyboardInterrupt:
        pass
