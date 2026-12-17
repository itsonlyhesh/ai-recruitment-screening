from datetime import timedelta
from django.conf import settings
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.audit.services import record_audit_event
from apps.common.permissions import IsOrganizationMember
from .serializers import OrganizationSerializer


class OrganizationSettingsView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request):
        org = request.user.organization
        data = OrganizationSerializer(org).data
        data['ai_provider_configured'] = bool(settings.OPENAI_API_KEY)
        data['storage_backend'] = settings.STORAGE_BACKEND
        return Response(data)

    def patch(self, request):
        org = request.user.organization
        serializer = OrganizationSerializer(org, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record_audit_event(
            organization=org,
            actor=request.user,
            action='organization.settings_updated',
            resource_type='organization',
            resource_id=str(org.id),
            metadata={'updated_fields': list(request.data.keys())},
            request=request,
        )
        data = serializer.data
        data['ai_provider_configured'] = bool(settings.OPENAI_API_KEY)
        data['storage_backend'] = settings.STORAGE_BACKEND
        return Response(data)


class DataRetentionPurgeView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def post(self, request):
        from apps.resumes.models import Resume
        from apps.common.storage import delete_private_file

        org = request.user.organization
        days = int(request.data.get('retention_days', org.data_retention_days))
        cutoff = timezone.now() - timedelta(days=days)
        expired_resumes = Resume.objects.filter(
            organization=org,
            created_at__lt=cutoff,
        )
        deleted_count = 0
        for resume in expired_resumes:
            delete_private_file(resume.storage_key)
            resume.delete()
            deleted_count += 1

        record_audit_event(
            organization=org,
            actor=request.user,
            action='organization.retention_purge',
            resource_type='organization',
            resource_id=str(org.id),
            metadata={'retention_days': days, 'deleted_resumes': deleted_count},
            request=request,
        )
        return Response(
            {
                'purged_resumes': deleted_count,
                'retention_days': days,
                'cutoff': cutoff.isoformat(),
            },
            status=status.HTTP_200_OK,
        )
