from django.contrib import admin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('action', 'resource_type', 'resource_id', 'actor', 'organization', 'ip_address', 'created_at')
    list_filter = ('action', 'resource_type')
    search_fields = ('action', 'resource_id', 'actor__email')
