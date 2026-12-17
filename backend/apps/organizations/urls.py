from django.urls import path
from .views import DataRetentionPurgeView, OrganizationSettingsView

urlpatterns = [
    path('current/', OrganizationSettingsView.as_view(), name='organization-current'),
    path('retention-purge/', DataRetentionPurgeView.as_view(), name='organization-retention-purge'),
]
