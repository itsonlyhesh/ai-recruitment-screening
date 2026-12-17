from django.contrib import admin
from .models import RecruiterReview, ScreeningResult, ScreeningSession


@admin.register(ScreeningSession)
class ScreeningSessionAdmin(admin.ModelAdmin):
    list_display = ('title', 'organization', 'status', 'total_uploaded', 'processed_count', 'failed_count', 'duplicate_count', 'created_at')
    list_filter = ('status',)
    search_fields = ('title',)


@admin.register(ScreeningResult)
class ScreeningResultAdmin(admin.ModelAdmin):
    list_display = ('rank', 'candidate', 'screening_session', 'overall_score', 'required_skills_score', 'shortlist_status')
    list_filter = ('shortlist_status',)
    search_fields = ('candidate__full_name', 'candidate__email')


@admin.register(RecruiterReview)
class RecruiterReviewAdmin(admin.ModelAdmin):
    list_display = ('screening_result', 'reviewer', 'decision', 'created_at')
    list_filter = ('decision',)
