from django.conf import settings
from django.db import models
from apps.common.models import TimeStampedUUIDModel


class JobDescription(TimeStampedUUIDModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='job_descriptions',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_jobs',
    )
    title = models.CharField(max_length=220, db_index=True)
    department = models.CharField(max_length=120, blank=True, default='Engineering')
    location = models.CharField(max_length=160, blank=True, default='Remote')
    employment_type = models.CharField(max_length=60, blank=True, default='Full-time')

    source_filename = models.CharField(max_length=255, blank=True, default='')
    storage_key = models.CharField(max_length=500, blank=True, default='')
    raw_text = models.TextField(blank=True, default='')
    summary = models.TextField(blank=True, default='')

    min_experience_years = models.FloatField(default=0.0)
    max_experience_years = models.FloatField(null=True, blank=True)
    education_requirements = models.JSONField(default=list, blank=True)
    certifications = models.JSONField(default=list, blank=True)
    responsibilities = models.JSONField(default=list, blank=True)
    qualifications = models.JSONField(default=list, blank=True)
    location_requirements = models.JSONField(default=dict, blank=True)
    extracted_json = models.JSONField(default=dict, blank=True)

    # 384-d semantic embedding vector (indexed via pgvector on PostgreSQL)
    embedding = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['organization', 'created_at']),
            models.Index(fields=['organization', 'department']),
        ]

    def __str__(self):
        return f'{self.title} ({self.organization_id})'


class JobSkill(TimeStampedUUIDModel):
    SKILL_TYPE_CHOICES = [
        ('required', 'Required'),
        ('preferred', 'Preferred'),
    ]

    job = models.ForeignKey(
        JobDescription,
        on_delete=models.CASCADE,
        related_name='skills',
    )
    name = models.CharField(max_length=120)
    normalized_name = models.CharField(max_length=120, db_index=True)
    skill_type = models.CharField(
        max_length=20,
        choices=SKILL_TYPE_CHOICES,
        default='required',
    )
    weight = models.FloatField(default=1.0)

    class Meta:
        unique_together = [('job', 'normalized_name', 'skill_type')]
        indexes = [
            models.Index(fields=['job', 'skill_type']),
        ]

    def save(self, *args, **kwargs):
        self.normalized_name = self.name.strip().lower()
        super().save(*args, **kwargs)
