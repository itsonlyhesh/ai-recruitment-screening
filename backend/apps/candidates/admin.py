from django.contrib import admin
from .models import (
    Candidate,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidateSkill,
)


@admin.register(Candidate)
class CandidateAdmin(admin.ModelAdmin):
    list_display = ('full_name', 'email', 'current_designation', 'total_experience_years', 'organization', 'created_at')
    search_fields = ('full_name', 'email', 'current_designation')


@admin.register(CandidateSkill)
class CandidateSkillAdmin(admin.ModelAdmin):
    list_display = ('name', 'candidate', 'category', 'in_work_experience')
    list_filter = ('category', 'in_work_experience')


@admin.register(CandidateExperience)
class CandidateExperienceAdmin(admin.ModelAdmin):
    list_display = ('role', 'company', 'period', 'candidate', 'is_project_only')


@admin.register(CandidateEducation)
class CandidateEducationAdmin(admin.ModelAdmin):
    list_display = ('degree', 'institution', 'year', 'candidate')


@admin.register(CandidateCertification)
class CandidateCertificationAdmin(admin.ModelAdmin):
    list_display = ('name', 'issuer', 'year', 'candidate')
