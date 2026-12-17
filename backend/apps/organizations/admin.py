from django.contrib import admin
from .models import Organization


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'industry', 'ai_provider', 'ai_model', 'data_retention_days', 'created_at')
    search_fields = ('name', 'slug', 'industry')
