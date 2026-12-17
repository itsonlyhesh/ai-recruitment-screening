from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import JobDescriptionViewSet, JobExtractPreviewView

router = DefaultRouter()
router.register('', JobDescriptionViewSet, basename='job')

urlpatterns = [
    path('extract/', JobExtractPreviewView.as_view(), name='job-extract'),
    path('', include(router.urls)),
]
