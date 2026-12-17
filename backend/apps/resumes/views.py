from pathlib import Path
from django.conf import settings
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from apps.common.permissions import IsOrganizationMember
from apps.common.storage import (
    generate_s3_presigned_url,
    generate_signed_download_token,
    read_private_file,
    save_private_file,
    verify_signed_download_token,
)
from apps.document_processing.validators import (
    FileValidationError,
    sha256_bytes,
    validate_document_bytes,
)
from apps.document_processing.zip_handler import safe_extract_zip
from apps.screenings.models import ScreeningSession
from apps.screenings.tasks import process_screening_batch_task
from .models import ProcessingLog, Resume


class ResumeBatchUploadView(APIView):
    """
    Upload multiple resume files and/or ZIP archives into a ScreeningSession.
    Validates formats, detects duplicates via SHA-256, stores privately, and dispatches Celery tasks.
    """
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, session_id):
        org = request.user.organization
        session = get_object_or_404(ScreeningSession, id=session_id, organization=org)

        uploaded_files = request.FILES.getlist('files')
        zip_files = request.FILES.getlist('zip_files')

        if not uploaded_files and not zip_files:
            return Response(
                {'detail': 'No resume files or ZIP archives were uploaded.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items_to_ingest = []
        rejected_files = []

        for f in uploaded_files:
            content = f.read()
            ext_check = Path(f.name).suffix.lower()
            if ext_check == '.zip':
                zip_files.append(f)
                f.seek(0)
                continue
            try:
                ext, mime = validate_document_bytes(f.name, content, allow_zip=False)
                items_to_ingest.append({
                    'filename': Path(f.name).name,
                    'extension': ext,
                    'mime_type': mime,
                    'content': content,
                    'source_type': 'direct',
                    'archive_name': '',
                })
            except FileValidationError as exc:
                rejected_files.append({'filename': f.name, 'reason': str(exc)})

        for zf in zip_files:
            zbytes = zf.read()
            try:
                extracted, skipped = safe_extract_zip(zbytes, zf.name)
                rejected_files.extend(skipped)
                for item in extracted:
                    items_to_ingest.append({
                        'filename': item.filename,
                        'extension': item.extension,
                        'mime_type': item.mime_type,
                        'content': item.content,
                        'source_type': 'zip',
                        'archive_name': Path(zf.name).name,
                    })
            except FileValidationError as exc:
                rejected_files.append({'filename': zf.name, 'reason': str(exc)})

        if session.total_uploaded + len(items_to_ingest) > settings.MAX_RESUMES_PER_BATCH:
            return Response(
                {
                    'detail': f'Batch limit exceeded: maximum {settings.MAX_RESUMES_PER_BATCH} resumes per screening session.'
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_hashes = {
            r.sha256_hash: r
            for r in Resume.objects.filter(screening_session=session).exclude(status='failed')
        }

        created_resumes = []
        queued_ids = []
        duplicate_count = 0

        for item in items_to_ingest:
            digest = sha256_bytes(item['content'])
            if digest in existing_hashes:
                dup = Resume.objects.create(
                    organization=org,
                    screening_session=session,
                    uploaded_by=request.user,
                    original_filename=item['filename'],
                    file_extension=item['extension'],
                    mime_type=item['mime_type'],
                    file_size_bytes=len(item['content']),
                    sha256_hash=digest,
                    source_type=item['source_type'],
                    archive_name=item['archive_name'],
                    status='duplicate',
                    duplicate_of=existing_hashes[digest],
                )
                ProcessingLog.objects.create(
                    organization=org,
                    screening_session=session,
                    resume=dup,
                    stage='deduplication',
                    level='warning',
                    message=f'Duplicate file skipped (matches {existing_hashes[digest].original_filename}).',
                )
                duplicate_count += 1
                created_resumes.append(dup)
                continue

            resume = Resume.objects.create(
                organization=org,
                screening_session=session,
                uploaded_by=request.user,
                original_filename=item['filename'],
                file_extension=item['extension'],
                mime_type=item['mime_type'],
                file_size_bytes=len(item['content']),
                sha256_hash=digest,
                source_type=item['source_type'],
                archive_name=item['archive_name'],
                status='queued',
            )
            storage_key = f'orgs/{org.id}/screenings/{session.id}/{resume.id}_{item["filename"]}'
            save_private_file(storage_key, item['content'])
            resume.storage_key = storage_key
            resume.save(update_fields=['storage_key'])

            existing_hashes[digest] = resume
            queued_ids.append(str(resume.id))
            created_resumes.append(resume)

        session.total_uploaded += len(items_to_ingest)
        session.duplicate_count += duplicate_count
        if queued_ids:
            session.status = 'queued'
        session.save(update_fields=['total_uploaded', 'duplicate_count', 'status'])

        record_audit_event(
            organization=org,
            actor=request.user,
            action='resumes.batch_uploaded',
            resource_type='screening_session',
            resource_id=str(session.id),
            metadata={
                'queued': len(queued_ids),
                'duplicates': duplicate_count,
                'rejected': len(rejected_files),
            },
            request=request,
        )

        auto_start = str(request.data.get('auto_start', 'true')).lower() in ('1', 'true', 'yes')
        if queued_ids and auto_start:
            process_screening_batch_task.delay(str(session.id), queued_ids)

        return Response(
            {
                'screening_session_id': str(session.id),
                'accepted_count': len(queued_ids),
                'duplicate_count': duplicate_count,
                'rejected_files': rejected_files,
                'queued_resume_ids': queued_ids,
            },
            status=status.HTTP_201_CREATED,
        )


class ResumeSignedLinkView(APIView):
    """Issue a short-lived signed download URL for an authorized organization member."""
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request, resume_id):
        resume = get_object_or_404(
            Resume,
            id=resume_id,
            organization=request.user.organization,
        )
        s3_url = generate_s3_presigned_url(resume.storage_key)
        if s3_url:
            return Response({'download_url': s3_url, 'expires_in': settings.SIGNED_URL_EXPIRY_SECONDS})

        token = generate_signed_download_token(str(resume.id), str(resume.organization_id))
        download_url = request.build_absolute_uri(f'/api/v1/resumes/download/{token}/')
        return Response({'download_url': download_url, 'expires_in': settings.SIGNED_URL_EXPIRY_SECONDS})


class ResumeSignedDownloadServeView(APIView):
    """Serve a private resume download using a time-limited HMAC token."""
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request, token):
        try:
            payload = verify_signed_download_token(token)
        except Exception:
            return Response({'detail': 'Invalid or expired download link.'}, status=status.HTTP_403_FORBIDDEN)

        resume = get_object_or_404(
            Resume,
            id=payload['resource_id'],
            organization_id=payload['org_id'],
        )
        if not resume.storage_key:
            return Response({'detail': 'File not stored.'}, status=status.HTTP_404_NOT_FOUND)

        file_bytes = read_private_file(resume.storage_key)
        safe_name = Path(resume.original_filename).name.replace('"', '')
        response = HttpResponse(file_bytes, content_type=resume.mime_type or 'application/octet-stream')
        response['Content-Disposition'] = f'attachment; filename="{safe_name}"'
        return response
