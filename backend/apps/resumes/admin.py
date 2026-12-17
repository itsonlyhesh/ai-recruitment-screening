from django.contrib import admin
from .models import ProcessingLog, Resume


@admin.register(Resume)
class ResumeAdmin(admin.ModelAdmin):
    list_display = ('original_filename', 'screening_session', 'source_type', 'status', 'used_ocr', 'file_size_bytes', 'created_at')
    list_filter = ('status', 'source_type', 'used_ocr', 'file_extension')
    search_fields = ('original_filename', 'sha256_hash')


@admin.register(ProcessingLog)
class ProcessingLogAdmin(admin.ModelAdmin):
    list_display = ('stage', 'level', 'screening_session', 'resume', 'message', 'created_at')
    list_filter = ('level', 'stage')
