from datetime import timedelta
import logging
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny
from django.contrib.auth import get_user_model
from django.db import transaction

from saas_platform.accounts.models import PlatformStaffInvite, PLATFORM_ROLES
from saas_platform.accounts.permissions import IsPlatformSuperAdmin
from saas_platform.accounts.models_audit import AuditLog
from saas_platform.accounts.utils import validate_password_strength
from saas_platform.permissions.registry import (
    LEGACY_PLATFORM_ROLE_MAP,
    can_assign_platform_role,
)

logger = logging.getLogger(__name__)
User = get_user_model()


class InvitePlatformStaffView(APIView):
    """Platform Superadmin can invite new platform staff via secure email token."""
    permission_classes = [IsAuthenticated, IsPlatformSuperAdmin]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        raw_role = (request.data.get('role') or '').strip()
        permission_groups = request.data.get('permission_groups')
        department = (request.data.get('department') or '').strip()

        if not email or not raw_role:
            return Response(
                {'error': 'Email and role are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        canonical_role, mapped_groups = LEGACY_PLATFORM_ROLE_MAP.get(raw_role, (raw_role, ()))
        if permission_groups is None:
            permission_groups = list(mapped_groups)

        allowed, err = can_assign_platform_role(request.user, canonical_role, target_groups=permission_groups)
        if not allowed:
            return Response({'error': err}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(email__iexact=email).exists():
            return Response(
                {'error': 'User with this email already exists.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        PlatformStaffInvite.objects.filter(email__iexact=email, status='pending').update(status='revoked')

        invite = PlatformStaffInvite.objects.create(
            email=email,
            role=canonical_role,
            permission_groups=permission_groups or [],
            department=department,
            invited_by=request.user,
            expires_at=timezone.now() + timedelta(days=3)
        )

        AuditLog.log_update(
            user=request.user,
            model_name='PlatformStaffInvite',
            object_id=invite.id,
            object_repr=invite.email,
            changes={'action': 'invite_sent', 'role': canonical_role, 'permission_groups': invite.permission_groups},
            ip_address=request.META.get('REMOTE_ADDR')
        )

        frontend_url = (getattr(settings, 'FRONTEND_URL', '') or 'http://127.0.0.1:5174').rstrip('/')
        try:
            send_mail(
                subject='You have been invited to FisherP Platform Operations',
                message=(
                    f"Accept your invitation before {invite.expires_at:%Y-%m-%d %H:%M UTC}:\n"
                    f"{frontend_url}/accept-platform-invite?token={invite.token}\n"
                ),
                from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@fisherp.com'),
                recipient_list=[invite.email],
                fail_silently=True,
            )
        except Exception:
            logger.warning('Failed to send platform staff invite email for invite_id=%s', invite.id)

        return Response({
            'message': 'Invitation sent successfully.',
            'invite_id': invite.id,
            'email': invite.email,
            'role': invite.role,
            'permission_groups': invite.permission_groups,
            'expires_at': invite.expires_at,
        }, status=status.HTTP_201_CREATED)


class AcceptPlatformInviteView(APIView):
    """Invited user submits the token and their strong password."""
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        token = request.data.get('token')
        password = request.data.get('password') or ''
        first_name = (request.data.get('first_name') or '').strip()
        last_name = (request.data.get('last_name') or '').strip()

        if not token or not password:
            return Response(
                {'error': 'Token and password are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        is_strong, pw_err = validate_password_strength(password)
        if not is_strong:
            return Response({'error': pw_err}, status=status.HTTP_400_BAD_REQUEST)

        try:
            invite = PlatformStaffInvite.objects.get(token=token)
        except PlatformStaffInvite.DoesNotExist:
            return Response(
                {'error': 'Invalid or expired invitation token.'},
                status=status.HTTP_404_NOT_FOUND
            )

        if not invite.is_valid():
            return Response(
                {'error': 'This invitation has expired or was already used/revoked.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(email__iexact=invite.email).exists():
            return Response(
                {'error': 'An account with this email already exists.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        username = invite.email.split('@')[0].replace('.', '_') + '_admin'
        counter = 1
        base_username = username
        while User.objects.filter(username=username).exists():
            username = f"{base_username}{counter}"
            counter += 1

        user = User.objects.create_user(
            username=username,
            email=invite.email,
            password=password,
            first_name=first_name,
            last_name=last_name,
            role=invite.role,
            permission_groups=invite.permission_groups or [],
            department=invite.department,
            is_active=True
        )

        invite.status = 'accepted'
        invite.save(update_fields=['status', 'updated_at'])

        AuditLog.log_update(
            user=user,
            model_name='User',
            object_id=user.id,
            object_repr=user.username,
            changes={'action': 'invite_accepted', 'role': user.role, 'permission_groups': user.permission_groups},
            ip_address=request.META.get('REMOTE_ADDR')
        )

        return Response({
            'message': 'Account created successfully. You can now log in.'
        }, status=status.HTTP_201_CREATED)
