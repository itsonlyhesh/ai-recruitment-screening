from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsOrganizationMember
from apps.screenings.models import ScreeningResult, ScreeningSession
from apps.screenings.serializers import ScreeningResultListSerializer
from .generators import (
    build_screening_summary_payload,
    generate_candidate_pdf_bytes,
    generate_csv_bytes,
    generate_excel_bytes,
    generate_pdf_bytes,
)


class SessionReportSummaryView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request, session_id):
        session = get_object_or_404(
            ScreeningSession.objects.select_related('job'),
            id=session_id,
            organization=request.user.organization,
        )
        payload = build_screening_summary_payload(session)
        results = payload.pop('results')
        payload['ranked_candidates'] = ScreeningResultListSerializer(results, many=True).data
        return Response(payload)


class SessionReportExportView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request, session_id, export_format):
        session = get_object_or_404(
            ScreeningSession.objects.select_related('job'),
            id=session_id,
            organization=request.user.organization,
        )
        fmt = export_format.lower()
        if fmt == 'csv':
            data = generate_csv_bytes(session)
            resp = HttpResponse(data, content_type='text/csv; charset=utf-8')
            resp['Content-Disposition'] = f'attachment; filename="screening-{session.id}.csv"'
            return resp
        if fmt in ('xlsx', 'excel'):
            data = generate_excel_bytes(session)
            resp = HttpResponse(
                data,
                content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            )
            resp['Content-Disposition'] = f'attachment; filename="screening-{session.id}.xlsx"'
            return resp
        if fmt == 'pdf':
            data = generate_pdf_bytes(session)
            resp = HttpResponse(data, content_type='application/pdf')
            resp['Content-Disposition'] = f'attachment; filename="screening-{session.id}.pdf"'
            return resp
        return Response({'detail': 'Unsupported export format. Use csv, xlsx, or pdf.'}, status=400)


class CandidateReportPdfView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]

    def get(self, request, result_id):
        result = get_object_or_404(
            ScreeningResult.objects.select_related('candidate', 'screening_session'),
            id=result_id,
            organization=request.user.organization,
        )
        pdf_bytes = generate_candidate_pdf_bytes(result)
        resp = HttpResponse(pdf_bytes, content_type='application/pdf')
        resp['Content-Disposition'] = f'attachment; filename="candidate-{result.candidate_id}.pdf"'
        return resp
