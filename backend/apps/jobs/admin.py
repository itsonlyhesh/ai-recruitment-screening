from django.contrib import admin
from .models import JobDescription, JobSkill


@admin.register(JobDescription)
class JobDescriptionAdmin(admin.ModelAdmin):
    list_display = ('title', 'organization', 'department', 'location', 'min_experience_years', 'created_at')
    list_filter = ('department', 'employment_type')
    search_fields = ('title', 'department')


@admin.register(JobSkill)
class JobSkillAdmin(admin.ModelAdmin):
    list_display = ('name', 'skill_type', 'job', 'weight')
    list_filter = ('skill_type',)
    search_fields = ('name',)
