"""Production Tenant User Lifecycle Views:
- Email Invitations (send, list, resend, revoke, accept with password setup)
- Session Revocation for tenant staff
- Safe Organization Ownership Transfer (owner-only, prevents last-owner removal)
"""

from datetime import timedelta
import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from saas_platform.accounts.models import TENANT_ROLES, TenantStaffInvite
from saas_platform.accounts.models_audit import AuditLog
from saas_platform.accounts.permissions import get_impersonated_tenant, is_impersonating
from saas_platform.accounts.utils import (
    get_client_ip,
    get_subscription_for_user,
    normalize_tenant_role,
    validate_password_strength,
)
from saas_platform.permissions.registry import (
    LEGACY_TENANT_ROLE_MAP,
    STANDARD_TENANT_ROLES,
    TENANT_PERMISSION_GROUPS,
    can_assign_tenant_role,
)
from tenant_apps.organization.models import Branch, OrganizationDepartment, OrganizationRole, StaffProfile

logger = logging.getLogger(__name__)
User = get_user_model()


def _resolve_tenant_context(request):
    user = request.user
    if not user or not user.is_authenticated:
        return None
    if getattr(user, "is_platform_user", False) or getattr(user, "is_superuser", False):
        if is_impersonating(request, user=user):
            return get_impersonated_tenant(request, user=user)
        return None
    return getattr(user, "company", None)


def _has_tenant_user_admin_access(user):
    return bool(
        user
        and user.is_authenticated
        and getattr(user, "is_active", False)
        and not getattr(user, "is_suspended", False)
        and getattr(user, "is_tenant_admin", False)
    )


def _send_tenant_invite_email(invite, company_name):
    frontend_url = (getattr(settings, "FRONTEND_URL", "") or "http://127.0.0.1:5174").rstrip("/")
    invite_url = f"{frontend_url}/accept-invite?token={invite.token}"
    subject = f"You have been invited to join {company_name} on FisherP"
    body = (
        f"Hello {invite.first_name or invite.email},\n\n"
        f"You were invited to join {company_name} with role '{invite.role}'.\n"
        f"Accept your invitation and set your password before {invite.expires_at:%Y-%m-%d %H:%M UTC}:\n"
        f"{invite_url}\n"
    )
    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@fisherp.com"),
            recipient_list=[invite.email],
            fail_silently=True,
        )
    except Exception:
        logger.warning("Failed sending tenant invitation email for invite_id=%s", invite.id)


class TenantStaffInviteView(APIView):
    """Manage email invitations for tenant staff members."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        company = _resolve_tenant_context(request)
        if not company or not _has_tenant_user_admin_access(request.user):
            return Response(
                {"error": "Only Organization Owners or Organization Admins can view invitations."},
                status=status.HTTP_403_FORBIDDEN,
            )

        now = timezone.now()
        TenantStaffInvite.objects.filter(
            company=company, status="pending", expires_at__lte=now
        ).update(status="expired")

        invites = (
            TenantStaffInvite.objects.filter(company=company)
            .select_related("department", "organization_role", "invited_by")
            .prefetch_related("assigned_branches")
            .order_by("-created_at")[:100]
        )

        results = []
        for inv in invites:
            effective_status = "expired" if (inv.status == "pending" and inv.is_expired()) else inv.status
            results.append({
                "id": inv.id,
                "email": inv.email,
                "first_name": inv.first_name,
                "last_name": inv.last_name,
                "role": inv.role,
                "permission_groups": inv.permission_groups or [],
                "scope_type": inv.scope_type,
                "assigned_branch_ids": list(inv.assigned_branches.values_list("id", flat=True)),
                "department_id": inv.department_id,
                "department_name": inv.department.name if inv.department else None,
                "organization_role_id": inv.organization_role_id,
                "organization_role_name": inv.organization_role.name if inv.organization_role else None,
                "status": effective_status,
                "invited_by": inv.invited_by.username if inv.invited_by else None,
                "expires_at": inv.expires_at,
                "accepted_at": inv.accepted_at,
                "created_at": inv.created_at,
            })
        return Response({"results": results})

    def post(self, request):
        company = _resolve_tenant_context(request)
        if not company or not _has_tenant_user_admin_access(request.user):
            return Response(
                {"error": "Only Organization Owners or Organization Admins can invite users."},
                status=status.HTTP_403_FORBIDDEN,
            )

        action = (request.data.get("action") or "create").strip().lower()
        if action == "resend":
            invite_id = request.data.get("invite_id")
            invite = TenantStaffInvite.objects.filter(id=invite_id, company=company).first()
            if not invite or invite.status == "accepted":
                return Response({"error": "Pending or expired invite not found."}, status=status.HTTP_404_NOT_FOUND)
            invite.status = "pending"
            invite.expires_at = timezone.now() + timedelta(days=7)
            invite.save(update_fields=["status", "expires_at", "updated_at"])
            _send_tenant_invite_email(invite, company.name)
            AuditLog.log_update(
                user=request.user,
                model_name="TenantStaffInvite",
                object_id=invite.id,
                object_repr=invite.email,
                changes={"action": "invite_resent"},
                tenant=company,
                ip_address=get_client_ip(request),
            )
            return Response({"message": f"Invitation resent to {invite.email}."})

        email = (request.data.get("email") or "").strip().lower()
        first_name = (request.data.get("first_name") or "").strip()
        last_name = (request.data.get("last_name") or "").strip()
        raw_role = (request.data.get("role") or "staff").strip()
        permission_groups = request.data.get("permission_groups") or []
        scope_type = (request.data.get("scope_type") or "").strip()
        branch_ids = request.data.get("assigned_branch_ids") or []
        department_id = request.data.get("department_id")
        organization_role_id = request.data.get("organization_role_id")
        expires_days = int(request.data.get("expires_days") or 7)
        expires_days = max(1, min(expires_days, 30))

        if not email:
            return Response({"error": "Email is required."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Invalid email format."}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(email__iexact=email).exists():
            return Response({"error": "A user with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        canonical_role = normalize_tenant_role(raw_role, default="")
        if not canonical_role or canonical_role == "owner":
            return Response(
                {"error": "Invitations must use a valid non-owner tenant role (use ownership transfer to assign owner)."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if raw_role in LEGACY_TENANT_ROLE_MAP and not permission_groups:
            permission_groups = list(LEGACY_TENANT_ROLE_MAP[raw_role][1])

        if not isinstance(permission_groups, list):
            return Response({"error": "permission_groups must be a list."}, status=status.HTTP_400_BAD_REQUEST)

        allowed, err = can_assign_tenant_role(request.user, canonical_role, target_groups=permission_groups)
        if not allowed:
            return Response({"error": err}, status=status.HTTP_403_FORBIDDEN)

        # Enforce subscription seat cap (active users + pending non-expired invites)
        sub = get_subscription_for_user(request.user)
        max_users = sub.tier.max_users if sub and sub.tier else 3
        active_seats = User.objects.filter(company=company, is_active=True, is_suspended=False).count()
        pending_seats = TenantStaffInvite.objects.filter(
            company=company, status="pending", expires_at__gt=timezone.now()
        ).exclude(email__iexact=email).count()
        if max_users and (active_seats + pending_seats) >= max_users:
            return Response(
                {"error": f"User seat limit reached ({max_users}). Upgrade subscription or revoke pending invites."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not scope_type:
            scope_type = STANDARD_TENANT_ROLES[canonical_role]["default_scope"]
        if scope_type not in {"organization", "branch"}:
            return Response({"error": "scope_type must be 'organization' or 'branch'."}, status=status.HTTP_400_BAD_REQUEST)

        branches = list(Branch.objects.filter(company=company, id__in=branch_ids))
        if len(branches) != len(set(branch_ids)):
            return Response({"error": "One or more selected branches do not belong to your organization."}, status=status.HTTP_400_BAD_REQUEST)

        department = OrganizationDepartment.objects.filter(company=company, id=department_id).first() if department_id else None
        org_role = OrganizationRole.objects.filter(company=company, id=organization_role_id, is_active=True).first() if organization_role_id else None
        if org_role:
            ok_org, msg_org = can_assign_tenant_role(request.user, canonical_role, target_permissions=org_role.permissions)
            if not ok_org:
                return Response({"error": msg_org}, status=status.HTTP_403_FORBIDDEN)

        with transaction.atomic():
            TenantStaffInvite.objects.filter(company=company, email__iexact=email, status="pending").update(status="revoked")
            invite = TenantStaffInvite.objects.create(
                company=company,
                email=email,
                first_name=first_name,
                last_name=last_name,
                role=canonical_role,
                permission_groups=permission_groups,
                scope_type=scope_type,
                department=department,
                organization_role=org_role,
                invited_by=request.user,
                expires_at=timezone.now() + timedelta(days=expires_days),
            )
            if branches:
                invite.assigned_branches.set(branches)

        _send_tenant_invite_email(invite, company.name)
        AuditLog.log_create(
            user=request.user,
            model_name="TenantStaffInvite",
            object_id=invite.id,
            object_repr=f"{email} ({canonical_role})",
            tenant=company,
            ip_address=get_client_ip(request),
        )
        return Response(
            {
                "message": f"Invitation sent to {email}.",
                "invite_id": invite.id,
                "email": invite.email,
                "role": invite.role,
                "permission_groups": invite.permission_groups,
                "scope_type": invite.scope_type,
                "expires_at": invite.expires_at,
            },
            status=status.HTTP_201_CREATED,
        )

    def delete(self, request):
        company = _resolve_tenant_context(request)
        if not company or not _has_tenant_user_admin_access(request.user):
            return Response(
                {"error": "Only Organization Owners or Organization Admins can revoke invitations."},
                status=status.HTTP_403_FORBIDDEN,
            )

        invite_id = request.data.get("invite_id") or request.query_params.get("invite_id")
        invite = TenantStaffInvite.objects.filter(company=company, id=invite_id).first()
        if not invite:
            return Response({"error": "Invitation not found."}, status=status.HTTP_404_NOT_FOUND)
        if invite.status == "accepted":
            return Response({"error": "Accepted invitations cannot be revoked."}, status=status.HTTP_400_BAD_REQUEST)

        invite.status = "revoked"
        invite.save(update_fields=["status", "updated_at"])
        AuditLog.log_update(
            user=request.user,
            model_name="TenantStaffInvite",
            object_id=invite.id,
            object_repr=invite.email,
            changes={"status": "revoked"},
            tenant=company,
            ip_address=get_client_ip(request),
        )
        return Response({"message": f"Invitation for {invite.email} revoked."})


class AcceptTenantInviteView(APIView):
    """Public token acceptance endpoint for invited organization users."""

    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        token = request.data.get("token")
        password = request.data.get("password") or ""
        confirm_password = request.data.get("confirm_password")
        first_name = (request.data.get("first_name") or "").strip()
        last_name = (request.data.get("last_name") or "").strip()
        phone = (request.data.get("phone") or "").strip()

        if not token or not password:
            return Response({"error": "Invitation token and password are required."}, status=status.HTTP_400_BAD_REQUEST)

        if confirm_password is not None and password != confirm_password:
            return Response({"error": "Passwords do not match."}, status=status.HTTP_400_BAD_REQUEST)

        is_strong, err_msg = validate_password_strength(password)
        if not is_strong:
            return Response({"error": err_msg}, status=status.HTTP_400_BAD_REQUEST)

        try:
            invite = (
                TenantStaffInvite.objects.select_related("company", "department", "organization_role")
                .prefetch_related("assigned_branches")
                .get(token=token)
            )
        except (TenantStaffInvite.DoesNotExist, ValueError, DjangoValidationError):
            return Response({"error": "Invalid or expired invitation token."}, status=status.HTTP_404_NOT_FOUND)

        if not invite.is_valid():
            if invite.status == "pending" and invite.is_expired():
                invite.status = "expired"
                invite.save(update_fields=["status", "updated_at"])
            return Response({"error": "This invitation has expired, was revoked, or was already used."}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(email__iexact=invite.email).exists():
            return Response({"error": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

        base_username = invite.email.split("@")[0].replace(".", "_").replace("+", "_")
        username = f"{base_username}_{invite.company.slug}"[:140]
        counter = 1
        while User.objects.filter(username=username).exists():
            username = f"{base_username[:120]}_{counter}"
            counter += 1

        user = User.objects.create_user(
            username=username,
            email=invite.email,
            password=password,
            first_name=first_name or invite.first_name,
            last_name=last_name or invite.last_name,
            phone=phone,
            company=invite.company,
            role=invite.role,
            permission_groups=invite.permission_groups or [],
            scope_type=invite.scope_type,
            department=invite.department.name if invite.department else "",
            is_active=True,
        )
        branches = list(invite.assigned_branches.all())
        if branches:
            user.assigned_branches.set(branches)

        StaffProfile.objects.create(
            company=invite.company,
            user=user,
            branch=branches[0] if branches else None,
            department=invite.department,
            organization_role=invite.organization_role,
            status="active",
        )

        invite.status = "accepted"
        invite.accepted_by = user
        invite.accepted_at = timezone.now()
        invite.save(update_fields=["status", "accepted_by", "accepted_at", "updated_at"])

        AuditLog.log_create(
            user=user,
            model_name="User",
            object_id=user.id,
            object_repr=f"{user.email} accepted invite ({user.role})",
            tenant=invite.company,
            ip_address=get_client_ip(request),
        )
        return Response(
            {
                "message": "Workspace account activated successfully. You can now sign in.",
                "username": user.username,
                "email": user.email,
                "role": user.role,
                "company_name": invite.company.name,
            },
            status=status.HTTP_201_CREATED,
        )


class TransferOwnershipView(APIView):
    """Safely transfer organization ownership from current owner to another active member."""

    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        company = _resolve_tenant_context(request)
        actor = request.user
        if not company or not (actor.role == "owner" or getattr(company, "admin_id", None) == actor.id):
            return Response(
                {"error": "Only the current Organization Owner can transfer ownership."},
                status=status.HTTP_403_FORBIDDEN,
            )

        target_user_id = request.data.get("target_user_id")
        if not target_user_id:
            return Response({"error": "target_user_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        target = User.objects.filter(id=target_user_id, company=company).first()
        if not target:
            return Response({"error": "Target member not found in your organization."}, status=status.HTTP_404_NOT_FOUND)
        if target.id == actor.id:
            return Response({"error": "You are already the owner of this organization."}, status=status.HTTP_400_BAD_REQUEST)
        if not target.is_active or getattr(target, "is_suspended", False):
            return Response({"error": "Ownership can only be transferred to an active, unsuspended user."}, status=status.HTTP_400_BAD_REQUEST)
        if getattr(target, "is_platform_user", False):
            return Response({"error": "Platform accounts cannot own a tenant organization."}, status=status.HTTP_400_BAD_REQUEST)

        company.admin = target
        company.save(update_fields=["admin", "updated_at"])

        target.role = "owner"
        target.scope_type = "organization"
        target.save()

        actor.role = "organization_admin"
        actor.save()

        target.revoke_sessions()
        actor.revoke_sessions()

        AuditLog.log_update(
            user=actor,
            model_name="Company",
            object_id=company.id,
            object_repr=f"Ownership transferred: {actor.username} -> {target.username}",
            changes={"previous_owner_id": actor.id, "new_owner_id": target.id},
            tenant=company,
            ip_address=get_client_ip(request),
        )
        return Response({
            "message": f"Organization ownership safely transferred to {target.username}. Please sign in again.",
            "new_owner_id": target.id,
            "previous_owner_new_role": actor.role,
        })


class TenantUserSessionRevokeView(APIView):
    """Revoke all active JWTs and DeviceSessions for a tenant member."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        company = _resolve_tenant_context(request)
        if not company or not _has_tenant_user_admin_access(request.user):
            return Response(
                {"error": "Only Organization Owners or Organization Admins can revoke staff sessions."},
                status=status.HTTP_403_FORBIDDEN,
            )

        user_id = request.data.get("user_id")
        target = User.objects.filter(id=user_id, company=company).first()
        if not target:
            return Response({"error": "User not found in your organization."}, status=status.HTTP_404_NOT_FOUND)
        if target.role == "owner" and request.user.role != "owner":
            return Response({"error": "Only the Organization Owner can revoke owner sessions."}, status=status.HTTP_403_FORBIDDEN)

        target.revoke_sessions()
        AuditLog.log_update(
            user=request.user,
            model_name="User",
            object_id=target.id,
            object_repr=f"Revoked sessions for {target.username}",
            changes={"action": "revoke_sessions", "token_version": target.token_version},
            tenant=company,
            ip_address=get_client_ip(request),
        )
        return Response({"message": f"All active sessions revoked for {target.username}."})
