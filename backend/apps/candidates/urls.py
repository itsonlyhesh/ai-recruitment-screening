from django.urls import path
from .views import CandidateDetailView, CandidateListView

urlpatterns = [
    path('', CandidateListView.as_view(), name='candidate-list'),
    path('<uuid:pk>/', CandidateDetailView.as_view(), name='candidate-detail'),
]
