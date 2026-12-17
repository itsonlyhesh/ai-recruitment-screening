from rest_framework import generics, permissions
from apps.common.permissions import IsOrganizationMember
from .models import Candidate
from .serializers import CandidateDetailSerializer


class CandidateListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    serializer_class = CandidateDetailSerializer
    search_fields = ['full_name', 'email', 'current_designation']

    def get_queryset(self):
        return Candidate.objects.filter(
            organization=self.request.user.organization
        ).select_related('resume').prefetch_related(
            'skills', 'experiences', 'educations', 'certifications'
        )


class CandidateDetailView(generics.RetrieveAPIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationMember]
    serializer_class = CandidateDetailSerializer

    def get_queryset(self):
        return Candidate.objects.filter(
            organization=self.request.user.organization
        ).select_related('resume').prefetch_related(
            'skills', 'experiences', 'educations', 'certifications'
        )
