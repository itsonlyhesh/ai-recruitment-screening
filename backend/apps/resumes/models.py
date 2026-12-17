from django.conf import settings
from django.db import models
from apps.common.models import TimeStampedUUIDModel


class Resume(TimeStampedUUIDModel):
    STATUS_CHOICES = [
        ('uploaded', 'Uploaded'),
        ('queued', 'Queued'),
        ('processing', 'Processing'),
        ('processed', 'Processed'),
        ('duplicate', 'Duplicate'),
        ('failed', 'Failed'),
    ]

    SOURCE_CHOICES = [
        ('direct', 'Direct Upload'),
        ('zip', 'ZIP Archive'),
    ]

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='resumes',
    )
    screening_session = models.ForeignKey(
        'screenings.ScreeningSession',
        on_delete=models.CASCADE,
        related_name='resumes',
    )
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='uploaded_resumes',
    )

    original_filename = models.CharField(max_length=255)
    file_extension = models.CharField(max_length=20, db_index=True)
    mime_type = models.CharField(max_length=120, blank=True, default='')
    file_size_bytes = models.BigIntegerField(default=0)
    sha256_hash = models.CharField(max_length=64, db_index=True)
    storage_key = models.CharField(max_length=500, blank=True, default='')

    source_type = models.CharField(max_length=20, choices=SOURCE_CHOICES, default='direct')
    archive_name = models.CharField(max_length=255, blank=True, default='')

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='uploaded', db_index=True)
    used_ocr = models.BooleanField(default=False)
    extracted_text = models.TextField(blank=True, default='')
    error_message = models.TextField(blank=True, default='')
    duplicate_of = models.ForeignKey(
        'self',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='duplicates',
    )
    processed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['screening_session', 'status']),
            models.Index(fields=['organization', 'sha256_hash']),
        ]

    def __str__(self):
        return f'{self.original_filename} [{self.status}]'


class ProcessingLog(TimeStampedUUIDModel):
    LEVEL_CHOICES = [
        ('info', 'Info'),
        ('warning', 'Warning'),
        ('error', 'Error'),
    ]

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='processing_logs',
    )
    screening_session = models.ForeignKey(
        'screenings.ScreeningSession',
        on_delete=models.CASCADE,
        related_name='processing_logs',
    )
    resume = models.ForeignKey(
        Resume,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='logs',
    )
    stage = models.CharField(max_length=60)
    level = models.CharField(max_length=20, choices=LEVEL_CHOICES, default='info')
    message = models.TextField()
    details = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['screening_session', 'level']),
        ]
