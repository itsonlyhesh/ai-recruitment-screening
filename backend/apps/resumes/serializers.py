from rest_framework import serializers
from .models import ProcessingLog, Resume


class ResumeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Resume
        fields = [
            'id',
            'original_filename',
            'file_extension',
            'mime_type',
            'file_size_bytes',
            'sha256_hash',
            'source_type',
            'archive_name',
            'status',
            'used_ocr',
            'error_message',
            'duplicate_of',
            'processed_at',
            'created_at',
        ]


class ProcessingLogSerializer(serializers.ModelSerializer):
    resume_filename = serializers.CharField(
        source='resume.original_filename',
        read_only=True,
        default=None,
    )

    class Meta:
        model = ProcessingLog
        fields = [
            'id',
            'resume',
            'resume_filename',
            'stage',
            'level',
            'message',
            'details',
            'created_at',
        ]
