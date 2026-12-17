
import json
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from django.core.files.storage import default_storage


class CompanyDetailsView(APIView):
    """Get and update company details"""
    permission_classes = [permissions.IsAuthenticated]

    @staticmethod
    def _serialize_company(company, user):
        settings_data = dict(company.settings or {})
        if not settings_data.get('currency') and (
            not company.country or str(company.country).strip().lower() == 'india'
        ):
            settings_data['currency'] = 'INR'
        return {
            'id': company.id,
            'name': company.name,
            'slug': company.slug,
            'phone': company.phone,
            'email': company.email,
            'gst': company.gst_number,
            'business_registration_number': company.business_registration_number,
            'website': company.website,
            'address': f"{company.address_line1 or ''} {company.address_line2 or ''}".strip(),
            'city': company.city,
            'state': company.state,
            'country': company.country,
            'postal_code': company.postal_code,
            'logo': company.logo.url if company.logo else None,
            'owner_name': f"{user.first_name} {user.last_name}".strip() or user.username,
            'business_type': company.business_type,
            'industry_type': company.industry_type,
            'is_active': company.is_active,
            'is_verified': company.is_verified,
            'settings': settings_data,
        }

    def get(self, request):
        """Get company details"""
        user = request.user

        if not user.company:
            return Response(
                {'error': 'User is not associated with a company'},
                status=status.HTTP_400_BAD_REQUEST
            )

        return Response(self._serialize_company(user.company, user))

    def patch(self, request):
        return self.put(request)

    def put(self, request):
        """Update company details"""
        user = request.user

        if not user.company:
            return Response(
                {'error': 'User is not associated with a company'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not user.is_tenant_admin and not user.is_superuser:
            return Response(
                {'error': 'Only company admins can update company details'},
                status=status.HTTP_403_FORBIDDEN
            )

        company = user.company

        company.name = request.data.get('name', company.name)
        company.phone = request.data.get('phone', company.phone)
        company.email = request.data.get('email', company.email)
        company.gst_number = request.data.get('gst', company.gst_number)
        if 'business_registration_number' in request.data:
            company.business_registration_number = request.data.get('business_registration_number')
        if 'website' in request.data:
            company.website = request.data.get('website') or None
        if 'business_type' in request.data:
            company.business_type = request.data.get('business_type') or None
        if 'industry_type' in request.data:
            company.industry_type = request.data.get('industry_type') or company.industry_type
        company.city = request.data.get('city', company.city)
        company.state = request.data.get('state', company.state)
        company.country = request.data.get('country', company.country)
        if 'postal_code' in request.data:
            company.postal_code = request.data.get('postal_code')
        elif 'pincode' in request.data:
            company.postal_code = request.data.get('pincode')

        if 'address' in request.data:
            company.address_line1 = request.data.get('address', company.address_line1)
            company.address_line2 = ''

        if 'logo' in request.FILES:
            logo_file = request.FILES['logo']
            if company.logo:
                try:
                    default_storage.delete(company.logo.name)
                except (FileNotFoundError, OSError):
                    pass
            company.logo = logo_file

        if 'settings' in request.data:
            new_settings = request.data['settings']
            if isinstance(new_settings, str):
                try:
                    new_settings = json.loads(new_settings)
                except ValueError:
                    new_settings = None
            if isinstance(new_settings, dict):
                current_settings = dict(company.settings or {})
                for key, val in new_settings.items():
                    current_settings[key] = val
                company.settings = current_settings

        company.save()

        return Response({
            'message': 'Company settings updated successfully',
            'company': self._serialize_company(company, user),
        })
