from django.urls import path
from .views import (
    ResumeBatchUploadView,
    ResumeSignedDownloadServeView,
    ResumeSignedLinkView,
)

urlpatterns = [
    path('sessions/<uuid:session_id>/upload/', ResumeBatchUploadView.as_view(), name='resume-batch-upload'),
    path('<uuid:resume_id>/download-link/', ResumeSignedLinkView.as_view(), name='resume-download-link'),
    path('download/<str:token>/', ResumeSignedDownloadServeView.as_view(), name='resume-signed-download'),
]
