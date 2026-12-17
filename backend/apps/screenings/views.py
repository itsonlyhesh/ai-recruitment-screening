from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import record_audit_event
from apps.common.permissions import IsOrganizationMember
from apps.jobs.models import JobDescription
from apps.resumes.models import ProcessingLog, Resume
from apps.resumes.serializers import ProcessingLogSerializer, ResumeSerializer
from .models import RecruiterReview, ScreeningResult, ScreeningSession
from .serializers import (
    RecruiterReviewSerializer,
    ScreeningResultDetailSerializer,
    ScreeningResultListSerializer,
    ScreeningSessionSerializer,
)
from .tasks import process_screening_batch_task


class ScreeningSessionViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    serializer_class = ScreeningSessionSerializer
    search_fields = ['title', 'job__title', 'job__department']
    ordering_fields = ['created_at', 'title', 'total_uploaded']

    def get_queryset(self):
        return ScreeningSession.objects.filter(
            organization=self.request.user.organization
        ).select_related('job').prefetch_related('job__skills', 'results')

    def perform_create(self, serializer):
        org = self.request.user.organization
        job = get_object_or_404(
            JobDescription,
            id=serializer.validated_data['job'].id,
            organization=org,
        )
        weights = serializer.validated_data.get('scoring_weights') or org.scoring_weights
        session = serializer.save(
            organization=org,
            created_by=self.request.user,
            job=job,
            scoring_weights=weights,
        )
        record_audit_event(
            organization=org,
            actor=self.request.user,
            action='screening.created',
            resource_type='screening_session',
            resource_id=str(session.id),
            metadata={'title': session.title},
            request=self.request,
        )

    @action(detail=True, methods=['get'])
    def status(self, request, pk=None):
        session = self.get_object()
        resumes = Resume.objects.filter(screening_session=session).order_by('-created_at')[:100]
        return Response({
            'id': str(session.id),
            'status': session.status,
            'total_uploaded': session.total_uploaded,
            'processed_count': session.processed_count,
            'processing_count': session.processing_count,
            'failed_count': session.failed_count,
            'duplicate_count': session.duplicate_count,
            'remaining_count': session.remaining_count,
            'completion_percentage': session.completion_percentage,
            'files': ResumeSerializer(resumes, many=True).data,
        })

    @action(detail=True, methods=['get'])
    def results(self, request, pk=None):
        session = self.get_object()
        qs = (
            ScreeningResult.objects.filter(screening_session=session)
            .select_related('candidate', 'candidate__resume')
            .prefetch_related('reviews')
        )

        # Filtering
        status_filter = request.query_params.get('status')
        if status_filter and status_filter != 'all':
            qs = qs.filter(shortlist_status=status_filter)

        min_score = request.query_params.get('min_score')
        if min_score is not None and min_score != '':
            try:
                qs = qs.filter(overall_score__gte=float(min_score))
            except ValueError:
                pass

        min_exp = request.query_params.get('min_experience')
        if min_exp is not None and min_exp != '':
            try:
                qs = qs.filter(candidate__total_experience_years__gte=float(min_exp))
            except ValueError:
                pass

        skill = request.query_params.get('skill')
        if skill:
            qs = qs.filter(candidate__skills__normalized_name__icontains=skill.strip().lower()).distinct()

        q = request.query_params.get('q')
        if q:
            qs = qs.filter(
                Q(candidate__full_name__icontains=q)
                | Q(candidate__email__icontains=q)
                | Q(candidate__current_designation__icontains=q)
            )

        sort_by = request.query_params.get('sort', '-overall_score')
        allowed_sorts = {
            '-overall_score': '-overall_score',
            'overall_score': 'overall_score',
            '-required_skills_score': '-required_skills_score',
            '-experience_score': '-experience_score',
            '-total_experience_years': '-candidate__total_experience_years',
        }
        qs = qs.order_by(allowed_sorts.get(sort_by, '-overall_score'), 'rank')

        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = ScreeningResultListSerializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        return Response(ScreeningResultListSerializer(qs, many=True).data)

    @action(detail=True, methods=['get'])
    def compare(self, request, pk=None):
        session = self.get_object()
        ids_param = request.query_params.get('candidate_ids', '')
        candidate_ids = [cid.strip() for cid in ids_param.split(',') if cid.strip()]

        qs = ScreeningResult.objects.filter(screening_session=session).select_related(
            'candidate', 'candidate__resume'
        ).prefetch_related(
            'candidate__skills',
            'candidate__experiences',
            'candidate__educations',
            'candidate__certifications',
            'reviews',
        )
        if candidate_ids:
            qs = qs.filter(candidate_id__in=candidate_ids[:5])
        else:
            qs = qs.order_by('-overall_score')[:4]

        return Response(ScreeningResultDetailSerializer(qs, many=True).data)

    @action(detail=True, methods=['get'])
    def logs(self, request, pk=None):
        session = self.get_object()
        logs = ProcessingLog.objects.filter(screening_session=session).select_related('resume')[:200]
        return Response(ProcessingLogSerializer(logs, many=True).data)

    @action(detail=True, methods=['post'])
    def reprocess(self, request, pk=None):
        session = self.get_object()
        process_screening_batch_task.delay(str(session.id))
        return Response({'detail': 'Reprocessing queued.', 'session_id': str(session.id)})


class ScreeningResultDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request, result_id):
        result = get_object_or_404(
            ScreeningResult.objects.select_related(
                'candidate', 'candidate__resume', 'screening_session'
            ).prefetch_related(
                'candidate__skills',
                'candidate__experiences',
                'candidate__educations',
                'candidate__certifications',
                'reviews',
            ),
            id=result_id,
            organization=request.user.organization,
        )
        return Response(ScreeningResultDetailSerializer(result).data)


class ScreeningResultReviewView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def post(self, request, result_id):
        org = request.user.organization
        result = get_object_or_404(ScreeningResult, id=result_id, organization=org)
        decision = request.data.get('decision', result.shortlist_status)
        notes = request.data.get('notes', '')

        valid_decisions = {c[0] for c in ScreeningResult.SHORTLIST_CHOICES}
        if decision not in valid_decisions:
            return Response(
                {'detail': f'Invalid decision. Must be one of: {", ".join(sorted(valid_decisions))}'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        result.shortlist_status = decision
        result.save(update_fields=['shortlist_status', 'updated_at'])

        review = RecruiterReview.objects.create(
            organization=org,
            screening_result=result,
            reviewer=request.user,
            decision=decision,
            notes=notes,
        )

        record_audit_event(
            organization=org,
            actor=request.user,
            action='candidate.reviewed',
            resource_type='screening_result',
            resource_id=str(result.id),
            metadata={'decision': decision},
            request=request,
        )
        return Response({
            'result_id': str(result.id),
            'shortlist_status': result.shortlist_status,
            'review': RecruiterReviewSerializer(review).data,
        })


class DashboardStatsView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request):
        org = request.user.organization
        sessions_qs = ScreeningSession.objects.filter(organization=org)
        results_qs = ScreeningResult.objects.filter(organization=org)
        resumes_qs = Resume.objects.filter(organization=org)

        total_sessions = sessions_qs.count()
        total_resumes = resumes_qs.count()
        processed_resumes = resumes_qs.filter(status='processed').count()
        failed_resumes = resumes_qs.filter(status='failed').count()
        duplicate_resumes = resumes_qs.filter(status='duplicate').count()
        total_candidates = results_qs.values('candidate_id').distinct().count()
        shortlisted_count = results_qs.filter(shortlist_status='shortlisted').count()

        avg_agg = results_qs.aggregate(avg=Avg('overall_score'))
        avg_score = round(avg_agg['avg'] or 0.0, 1)

        distribution = {
            'strong_85_100': results_qs.filter(overall_score__gte=85).count(),
            'good_70_84': results_qs.filter(overall_score__gte=70, overall_score__lt=85).count(),
            'partial_55_69': results_qs.filter(overall_score__gte=55, overall_score__lt=70).count(),
            'low_under_55': results_qs.filter(overall_score__lt=55).count(),
        }

        recent_sessions = ScreeningSessionSerializer(
            sessions_qs.select_related('job').prefetch_related('job__skills', 'results')[:6],
            many=True,
        ).data

        top_candidates = ScreeningResultListSerializer(
            results_qs.select_related('candidate', 'candidate__resume').order_by('-overall_score')[:5],
            many=True,
        ).data

        return Response({
            'total_sessions': total_sessions,
            'total_resumes_processed': processed_resumes,
            'total_resumes_uploaded': total_resumes,
            'failed_resumes': failed_resumes,
            'duplicate_resumes': duplicate_resumes,
            'total_candidates': total_candidates,
            'average_matching_score': avg_score,
            'shortlisted_candidates': shortlisted_count,
            'score_distribution': distribution,
            'recent_sessions': recent_sessions,
            'top_candidates': top_candidates,
        })
