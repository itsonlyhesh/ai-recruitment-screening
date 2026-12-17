from rest_framework import generics, permissions
from apps.common.permissions import IsOrganizationMember
from .models import AuditLog
from rest_framework import serializers


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source='actor.email', read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'action',
            'resource_type',
            'resource_id',
            'actor_email',
            'metadata',
            'ip_address',
            'created_at',
        ]


class AuditLogListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        return AuditLog.objects.filter(
            organization=self.request.user.organization
        ).select_related('actor')
