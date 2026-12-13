from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions, serializers
from rest_framework.throttling import UserRateThrottle
from drf_spectacular.utils import extend_schema, OpenApiTypes
from django.contrib.auth import get_user_model
from saas_platform.companies.models import Company
from saas_platform.accounts.models_audit import ImpersonationLog
from saas_platform.accounts.permissions import (
    start_impersonation,
    get_active_impersonation,
    end_impersonation,
)

User = get_user_model()


class ImpersonationStartRequestSerializer(serializers.Serializer):
    tenant_slug = serializers.CharField(required=False)
    user_id = serializers.IntegerField(required=False)
    reason = serializers.CharField()


class ImpersonationEndRequestSerializer(serializers.Serializer):
    log_id = serializers.IntegerField(required=False)


def get_client_ip(request):
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        return x_forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


class PlatformImpersonationPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(
            request.user.is_authenticated and (
                request.user.is_superuser
                or getattr(request.user, "is_platform_operator", False)
                or getattr(request.user, "is_platform_maintainer", False)
                or getattr(request.user, "is_platform_support", False)
            )
        )


class SimpleImpersonationThrottle(UserRateThrottle):
    scope = "impersonate"


class ImpersonationAPIView(APIView):
    permission_classes = [PlatformImpersonationPermission]
    throttle_classes = [SimpleImpersonationThrottle]

    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        active_logs = ImpersonationLog.objects.filter(
            platform_user=request.user,
            is_active=True,
            session_id=request.session.session_key or "",
        ).select_related("tenant", "impersonated_user")

        data = []
        for log in active_logs:
            data.append({
                "id": log.id,
                "tenant": getattr(log.tenant, "name", str(log.tenant)) if log.tenant else None,
                "tenant_slug": getattr(log.tenant, "slug", None) if log.tenant else None,
                "impersonated_user": log.impersonated_user.username if log.impersonated_user else None,
                "reason": log.reason,
                "start_time": log.start_time,
                "ip_address": log.ip_address,
            })

        return Response({
            "active_impersonations": data,
            "count": len(data),
        })

    @extend_schema(
        request=ImpersonationStartRequestSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def post(self, request):
        tenant_slug = request.data.get("tenant_slug")
        user_id = request.data.get("user_id")
        reason = request.data.get("reason")

        if not reason or len(reason.strip()) < 10:
            return Response(
                {"error": "Reason required (min 10 chars) for audit trail"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not (tenant_slug or user_id):
            return Response(
                {"error": "tenant_slug or user_id required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            if tenant_slug:
                tenant = Company.objects.get(slug=tenant_slug)
                impersonated_user = tenant.admin
            else:
                impersonated_user = User.objects.get(id=user_id)
                tenant = impersonated_user.company

            if not impersonated_user or not tenant:
                return Response(
                    {"error": "Tenant does not have an admin user to impersonate"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not impersonated_user.is_active:
                return Response(
                    {"error": "The selected tenant user is inactive"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not tenant.is_active:
                return Response(
                    {"error": "Tenant inactive"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            log = start_impersonation(request, tenant, reason, impersonated_user)
            request.session["impersonation_id"] = log.id
            request.session["impersonating_tenant_slug"] = tenant.slug
            request.session.modified = True

            return Response({
                "message": "Impersonation started",
                "log_id": log.id,
                "tenant_slug": tenant.slug,
                "tenant_name": tenant.name,
                "impersonated_user": impersonated_user.username,
                "role": impersonated_user.role,
                "reason": reason,
                "warning": "End session when done via DELETE",
            }, status=status.HTTP_200_OK)

        except Company.DoesNotExist:
            return Response({"error": "Tenant not found"}, status=status.HTTP_404_NOT_FOUND)
        except User.DoesNotExist:
            return Response({"error": "User not found"}, status=status.HTTP_404_NOT_FOUND)
        except ValueError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @extend_schema(
        request=ImpersonationEndRequestSerializer,
        responses={200: OpenApiTypes.OBJECT},
    )
    def delete(self, request):
        log = get_active_impersonation(request, user=request.user)
        requested_id = request.data.get("log_id")
        if log is None or (requested_id and str(requested_id) != str(log.id)):
            return Response({"error": "No active impersonation"}, status=status.HTTP_400_BAD_REQUEST)

        end_impersonation(request)
        log.refresh_from_db()
        return Response({
            "message": "Impersonation ended",
            "log_id": log.id,
            "duration_seconds": (
                log.end_time - log.start_time
            ).total_seconds() if log.end_time and log.start_time else 0,
        })
