from rest_framework.permissions import BasePermission


class IsOrganizationMember(BasePermission):
    """Ensure the authenticated user belongs to an organization and the object matches it."""

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, 'organization_id', None) is not None
        )

    def has_object_permission(self, request, view, obj):
        org_id = getattr(obj, 'organization_id', None)
        if org_id is None and hasattr(obj, 'job'):
            org_id = getattr(obj.job, 'organization_id', None)
        if org_id is None and hasattr(obj, 'screening_session'):
            org_id = getattr(obj.screening_session, 'organization_id', None)
        return org_id == request.user.organization_id


class IsOrganizationAdmin(IsOrganizationMember):
    def has_permission(self, request, view):
        return super().has_permission(request, view) and request.user.role in ('admin', 'recruiter')
