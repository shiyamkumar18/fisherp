import hashlib
import hmac
import secrets
import time

import pyotp
from django.contrib.auth import get_user_model
from django.core.cache import cache
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken

TWO_FACTOR_CHALLENGE_TTL = 300
TWO_FACTOR_MAX_ATTEMPTS = 5
TOTP_VALID_WINDOW = 1

User = get_user_model()


def create_two_factor_challenge(user):
    challenge_token = secrets.token_urlsafe(32)
    challenge_key = _challenge_cache_key(challenge_token)
    if not cache.add(challenge_key, user.pk, timeout=TWO_FACTOR_CHALLENGE_TTL):
        raise RuntimeError("Unable to persist the two-factor challenge.")

    return {
        "requires_2fa": True,
        "challenge_token": challenge_token,
        "expires_in": TWO_FACTOR_CHALLENGE_TTL,
        "message": "Please enter your authenticator code.",
    }


def verify_two_factor_challenge(challenge_token, code):
    challenge_key = _challenge_cache_key(challenge_token)
    user_id = cache.get(challenge_key)
    if user_id is None:
        return None

    attempts_key = f"{challenge_key}:attempts"
    cache.add(attempts_key, 0, timeout=TWO_FACTOR_CHALLENGE_TTL)
    attempts = cache.incr(attempts_key)
    if attempts > TWO_FACTOR_MAX_ATTEMPTS:
        cache.delete(challenge_key)
        return None

    user = User.objects.filter(
        pk=user_id,
        is_active=True,
        is_suspended=False,
        two_factor_enabled=True,
    ).first()
    if user is None or not user.two_factor_secret:
        cache.delete(challenge_key)
        return None

    matched_counter = _matching_totp_counter(user.two_factor_secret, code)
    if matched_counter is None:
        if attempts >= TWO_FACTOR_MAX_ATTEMPTS:
            cache.delete(challenge_key)
        return None

    totp = pyotp.TOTP(user.two_factor_secret)
    now = int(time.time())
    replay_ttl = max(
        1,
        (matched_counter + TOTP_VALID_WINDOW + 1) * totp.interval - now,
    )
    replay_key = f"fisherp:2fa:used:{user.pk}:{matched_counter}"
    if not cache.add(replay_key, True, timeout=replay_ttl):
        cache.delete(challenge_key)
        return None

    consumed_key = f"{challenge_key}:consumed"
    if not cache.add(consumed_key, True, timeout=TWO_FACTOR_CHALLENGE_TTL):
        cache.delete(challenge_key)
        return None

    cache.delete(challenge_key)
    cache.delete(attempts_key)
    return user


def _matching_totp_counter(secret, code):
    try:
        totp = pyotp.TOTP(secret)
        current_counter = int(time.time()) // totp.interval
        for counter in range(
            current_counter - TOTP_VALID_WINDOW,
            current_counter + TOTP_VALID_WINDOW + 1,
        ):
            expected = totp.at(counter * totp.interval)
            if hmac.compare_digest(expected, code):
                return counter
    except (TypeError, ValueError):
        return None
    return None


def _challenge_cache_key(challenge_token):
    token_digest = hashlib.sha256(challenge_token.encode("utf-8")).hexdigest()
    return f"fisherp:2fa:challenge:{token_digest}"


class MfaAwareTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            refresh = RefreshToken(attrs["refresh"])
        except TokenError as exc:
            raise InvalidToken("Token is invalid or expired.") from exc

        user_id = refresh.get(api_settings.USER_ID_CLAIM)
        user = User.objects.filter(pk=user_id, is_active=True, is_suspended=False).first()
        if user is None:
            raise InvalidToken("Token is invalid or expired.")

        if user.two_factor_enabled and refresh.get("mfa_verified") is not True:
            raise InvalidToken("Second-factor verification is required.")

        token_version = refresh.get("tv")
        if token_version is not None and int(token_version) != int(getattr(user, "token_version", 1) or 1):
            raise InvalidToken("Session revoked due to security or role update.")

        return super().validate(attrs)
