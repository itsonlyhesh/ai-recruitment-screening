from django.conf import settings
from django.db import models
from apps.common.models import TimeStampedUUIDModel
from apps.organizations.models import default_scoring_weights


class ScreeningSession(TimeStampedUUIDModel):
    STATUS_CHOICES = [
        ('draft', 'Draft'),
        ('queued', 'Queued'),
        ('processing', 'Processing'),
        ('completed', 'Completed'),
        ('completed_with_errors', 'Completed With Errors'),
        ('failed', 'Failed'),
    ]

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='screening_sessions',
    )
    job = models.ForeignKey(
        'jobs.JobDescription',
        on_delete=models.CASCADE,
        related_name='screening_sessions',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='screening_sessions',
    )
    title = models.CharField(max_length=220)
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default='draft', db_index=True)
    scoring_weights = models.JSONField(default=default_scoring_weights)
    model_version = models.CharField(max_length=80, default='hybrid-v1.0')

    total_uploaded = models.PositiveIntegerField(default=0)
    processed_count = models.PositiveIntegerField(default=0)
    processing_count = models.PositiveIntegerField(default=0)
    failed_count = models.PositiveIntegerField(default=0)
    duplicate_count = models.PositiveIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['organization', 'status']),
            models.Index(fields=['organization', 'created_at']),
        ]

    @property
    def remaining_count(self):
        done = self.processed_count + self.failed_count + self.duplicate_count
        return max(0, self.total_uploaded - done)

    @property
    def completion_percentage(self):
        if self.total_uploaded == 0:
            return 0
        done = self.processed_count + self.failed_count + self.duplicate_count
        return min(100, round((done / self.total_uploaded) * 100))

    def __str__(self):
        return f'{self.title} ({self.status})'


class ScreeningResult(TimeStampedUUIDModel):
    SHORTLIST_CHOICES = [
        ('shortlisted', 'Shortlisted'),
        ('under_review', 'Under Review'),
        ('on_hold', 'On Hold'),
        ('rejected', 'Rejected'),
    ]

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='screening_results',
    )
    screening_session = models.ForeignKey(
        ScreeningSession,
        on_delete=models.CASCADE,
        related_name='results',
    )
    candidate = models.ForeignKey(
        'candidates.Candidate',
        on_delete=models.CASCADE,
        related_name='screening_results',
    )

    overall_score = models.FloatField(default=0.0, db_index=True)
    required_skills_score = models.FloatField(default=0.0)
    experience_score = models.FloatField(default=0.0)
    education_score = models.FloatField(default=0.0)
    preferred_skills_score = models.FloatField(default=0.0)
    certification_score = models.FloatField(default=0.0)
    semantic_similarity = models.FloatField(default=0.0)
    tfidf_similarity = models.FloatField(default=0.0)

    rank = models.PositiveIntegerField(default=0, db_index=True)
    shortlist_status = models.CharField(
        max_length=20,
        choices=SHORTLIST_CHOICES,
        default='under_review',
        db_index=True,
    )

    matched_skills = models.JSONField(default=list, blank=True)
    partial_skills = models.JSONField(default=list, blank=True)
    missing_skills = models.JSONField(default=list, blank=True)
    matched_preferred_skills = models.JSONField(default=list, blank=True)

    score_breakdown = models.JSONField(default=dict, blank=True)
    explanation = models.TextField(blank=True, default='')
    evidence = models.JSONField(default=list, blank=True)
    uncertain_information = models.JSONField(default=list, blank=True)
    scoring_config_version = models.CharField(max_length=80, default='hybrid-v1.0')

    class Meta:
        ordering = ['-overall_score', 'created_at']
        unique_together = [('screening_session', 'candidate')]
        indexes = [
            models.Index(fields=['screening_session', '-overall_score']),
            models.Index(fields=['screening_session', 'shortlist_status']),
        ]


class RecruiterReview(TimeStampedUUIDModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='recruiter_reviews',
    )
    screening_result = models.ForeignKey(
        ScreeningResult,
        on_delete=models.CASCADE,
        related_name='reviews',
    )
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='candidate_reviews',
    )
    decision = models.CharField(max_length=20, choices=ScreeningResult.SHORTLIST_CHOICES)
    notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-created_at']
