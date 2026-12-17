from django.db import models
from apps.common.models import TimeStampedUUIDModel


class Candidate(TimeStampedUUIDModel):
    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='candidates',
    )
    resume = models.OneToOneField(
        'resumes.Resume',
        on_delete=models.CASCADE,
        related_name='candidate',
    )
    full_name = models.CharField(max_length=200, default='Unknown Candidate', db_index=True)
    email = models.CharField(max_length=200, blank=True, default='Unknown')
    phone = models.CharField(max_length=60, blank=True, default='Unknown')
    location = models.CharField(max_length=160, blank=True, default='Unknown')
    current_designation = models.CharField(max_length=180, blank=True, default='Unknown')
    professional_summary = models.TextField(blank=True, default='')

    total_experience_years = models.FloatField(null=True, blank=True)
    relevant_experience_years = models.FloatField(null=True, blank=True)

    soft_skills = models.JSONField(default=list, blank=True)
    projects = models.JSONField(default=list, blank=True)
    achievements = models.JSONField(default=list, blank=True)
    evidence_snippets = models.JSONField(default=dict, blank=True)
    raw_extracted_profile = models.JSONField(default=dict, blank=True)
    embedding = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['organization', 'full_name']),
            models.Index(fields=['organization', 'total_experience_years']),
        ]

    def __str__(self):
        return self.full_name


class CandidateSkill(TimeStampedUUIDModel):
    CATEGORY_CHOICES = [
        ('technical', 'Technical'),
        ('soft', 'Soft'),
        ('tool', 'Tool / Framework'),
    ]

    candidate = models.ForeignKey(
        Candidate,
        on_delete=models.CASCADE,
        related_name='skills',
    )
    name = models.CharField(max_length=120)
    normalized_name = models.CharField(max_length=120, db_index=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='technical')
    evidence_text = models.TextField(blank=True, default='')
    in_work_experience = models.BooleanField(default=True)

    class Meta:
        unique_together = [('candidate', 'normalized_name')]

    def save(self, *args, **kwargs):
        self.normalized_name = self.name.strip().lower()
        super().save(*args, **kwargs)


class CandidateExperience(TimeStampedUUIDModel):
    candidate = models.ForeignKey(
        Candidate,
        on_delete=models.CASCADE,
        related_name='experiences',
    )
    role = models.CharField(max_length=180, blank=True, default='Unknown Role')
    company = models.CharField(max_length=180, blank=True, default='Unknown Organization')
    period = models.CharField(max_length=100, blank=True, default='Unknown')
    duration_years = models.FloatField(null=True, blank=True)
    is_project_only = models.BooleanField(default=False)
    description = models.TextField(blank=True, default='')


class CandidateEducation(TimeStampedUUIDModel):
    candidate = models.ForeignKey(
        Candidate,
        on_delete=models.CASCADE,
        related_name='educations',
    )
    degree = models.CharField(max_length=180)
    institution = models.CharField(max_length=200, blank=True, default='Unknown')
    year = models.CharField(max_length=30, blank=True, default='')


class CandidateCertification(TimeStampedUUIDModel):
    candidate = models.ForeignKey(
        Candidate,
        on_delete=models.CASCADE,
        related_name='certifications',
    )
    name = models.CharField(max_length=200)
    issuer = models.CharField(max_length=160, blank=True, default='')
    year = models.CharField(max_length=30, blank=True, default='')
