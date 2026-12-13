import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.contrib.auth import authenticate

username = os.getenv("TEST_LOGIN_USERNAME")
password = os.getenv("TEST_LOGIN_PASSWORD")
if not username or not password:
    raise SystemExit(
        "Set TEST_LOGIN_USERNAME and TEST_LOGIN_PASSWORD before running this check."
    )

user = authenticate(username=username, password=password)
print(f"Authenticate {username}:", bool(user))

if user:
    print("Is active:", user.is_active)
    print("Company:", user.company.name if user.company else None)
