from rest_framework import exceptions, permissions, status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai_engine.embeddings import generate_embedding
from apps.ai_engine.jd_parser import parse_job_description
from apps.audit.services import record_audit_event
from apps.common.permissions import IsOrganizationMember
from apps.common.storage import save_private_file
from apps.document_processing.extractor import extract_text_from_document
from apps.document_processing.validators import FileValidationError, validate_document_bytes
from .models import JobDescription
from .serializers import JobDescriptionSerializer


class JobExtractPreviewView(APIView):
    """Extract and structure JD requirements from an uploaded file or pasted text."""
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        raw_text = request.data.get('raw_text', '')
        title_hint = request.data.get('title', '')
        uploaded = request.FILES.get('file')
        source_filename = ''

        if uploaded:
            content = uploaded.read()
            try:
                ext, _ = validate_document_bytes(uploaded.name, content, allow_zip=False)
            except FileValidationError as exc:
                return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            extraction = extract_text_from_document(uploaded.name, ext, content)
            raw_text = extraction.text
            source_filename = uploaded.name

        if not (raw_text or '').strip():
            return Response(
                {'detail': 'Provide a JD file or non-empty JD text.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        parsed = parse_job_description(raw_text, fallback_title=title_hint)
        parsed['raw_text'] = raw_text
        parsed['source_filename'] = source_filename
        return Response(parsed, status=status.HTTP_200_OK)


class JobDescriptionViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    serializer_class = JobDescriptionSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    search_fields = ['title', 'department', 'location']
    ordering_fields = ['created_at', 'title']

    def get_queryset(self):
        return JobDescription.objects.filter(
            organization=self.request.user.organization
        ).prefetch_related('skills')

    def perform_create(self, serializer):
        org = self.request.user.organization
        raw_text = serializer.validated_data.get('raw_text', '')
        source_filename = serializer.validated_data.get('source_filename', '')
        storage_key = ''

        uploaded = self.request.FILES.get('file')
        if uploaded:
            content = uploaded.read()
            try:
                ext, _ = validate_document_bytes(uploaded.name, content, allow_zip=False)
            except FileValidationError as exc:
                raise exceptions.ValidationError({'file': str(exc)}) from exc
            extraction = extract_text_from_document(uploaded.name, ext, content)
            if not raw_text.strip():
                raw_text = extraction.text
            source_filename = uploaded.name
            storage_key = f'orgs/{org.id}/jds/{uploaded.name}'
            save_private_file(storage_key, content)

        parsed = parse_job_description(
            raw_text,
            fallback_title=serializer.validated_data.get('title', ''),
        )

        # Fill missing structured attributes from parsed JD without overriding recruiter edits
        extra = {
            'organization': org,
            'created_by': self.request.user,
            'raw_text': raw_text,
            'source_filename': source_filename,
            'storage_key': storage_key,
            'extracted_json': parsed,
        }
        if not serializer.validated_data.get('summary') and parsed.get('summary'):
            extra['summary'] = parsed['summary']
        if not serializer.validated_data.get('required_skills') and parsed.get('required_skills'):
            extra['required_skills'] = parsed['required_skills']
        if not serializer.validated_data.get('preferred_skills') and parsed.get('preferred_skills'):
            extra['preferred_skills'] = parsed['preferred_skills']

        embed_text = f"{serializer.validated_data.get('title', '')}\n{raw_text}"
        vector, _ = generate_embedding(embed_text)
        extra['embedding'] = vector

        job = serializer.save(**extra)
        record_audit_event(
            organization=org,
            actor=self.request.user,
            action='job.created',
            resource_type='job_description',
            resource_id=str(job.id),
            metadata={'title': job.title},
            request=self.request,
        )
