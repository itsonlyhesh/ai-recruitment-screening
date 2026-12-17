from django.urls import path
from .views import (
    CandidateReportPdfView,
    SessionReportExportView,
    SessionReportSummaryView,
)

urlpatterns = [
    path('sessions/<uuid:session_id>/summary/', SessionReportSummaryView.as_view(), name='report-session-summary'),
    path('sessions/<uuid:session_id>/export/<str:export_format>/', SessionReportExportView.as_view(), name='report-session-export'),
    path('candidates/<uuid:result_id>/pdf/', CandidateReportPdfView.as_view(), name='report-candidate-pdf'),
]
