from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    DashboardStatsView,
    ScreeningResultDetailView,
    ScreeningResultReviewView,
    ScreeningSessionViewSet,
)

router = DefaultRouter()
router.register('', ScreeningSessionViewSet, basename='screening-session')

urlpatterns = [
    path('dashboard/stats/', DashboardStatsView.as_view(), name='dashboard-stats'),
    path('results/<uuid:result_id>/', ScreeningResultDetailView.as_view(), name='screening-result-detail'),
    path('results/<uuid:result_id>/review/', ScreeningResultReviewView.as_view(), name='screening-result-review'),
    path('', include(router.urls)),
]
