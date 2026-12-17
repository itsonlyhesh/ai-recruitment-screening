from rest_framework import serializers
from apps.candidates.serializers import CandidateDetailSerializer
from apps.jobs.serializers import JobDescriptionSerializer
from .models import RecruiterReview, ScreeningResult, ScreeningSession


class RecruiterReviewSerializer(serializers.ModelSerializer):
    reviewer_email = serializers.EmailField(source='reviewer.email', read_only=True, default=None)
    reviewer_name = serializers.CharField(source='reviewer.full_name', read_only=True, default=None)

    class Meta:
        model = RecruiterReview
        fields = ['id', 'decision', 'notes', 'reviewer_email', 'reviewer_name', 'created_at']
        read_only_fields = ['id', 'reviewer_email', 'reviewer_name', 'created_at']


class ScreeningResultListSerializer(serializers.ModelSerializer):
    candidate_id = serializers.UUIDField(source='candidate.id', read_only=True)
    candidate_name = serializers.CharField(source='candidate.full_name', read_only=True)
    candidate_email = serializers.CharField(source='candidate.email', read_only=True)
    current_designation = serializers.CharField(source='candidate.current_designation', read_only=True)
    location = serializers.CharField(source='candidate.location', read_only=True)
    total_experience_years = serializers.FloatField(source='candidate.total_experience_years', read_only=True)
    resume_filename = serializers.CharField(source='candidate.resume.original_filename', read_only=True)
    resume_id = serializers.UUIDField(source='candidate.resume.id', read_only=True)
    source_type = serializers.CharField(source='candidate.resume.source_type', read_only=True)
    latest_note = serializers.SerializerMethodField()

    class Meta:
        model = ScreeningResult
        fields = [
            'id',
            'candidate_id',
            'resume_id',
            'resume_filename',
            'source_type',
            'candidate_name',
            'candidate_email',
            'current_designation',
            'location',
            'total_experience_years',
            'rank',
            'overall_score',
            'required_skills_score',
            'experience_score',
            'education_score',
            'preferred_skills_score',
            'certification_score',
            'semantic_similarity',
            'tfidf_similarity',
            'shortlist_status',
            'matched_skills',
            'partial_skills',
            'missing_skills',
            'matched_preferred_skills',
            'explanation',
            'latest_note',
            'created_at',
        ]

    def get_latest_note(self, obj):
        latest = obj.reviews.first()
        return latest.notes if latest else ''


class ScreeningResultDetailSerializer(ScreeningResultListSerializer):
    candidate = CandidateDetailSerializer(read_only=True)
    reviews = RecruiterReviewSerializer(many=True, read_only=True)

    class Meta(ScreeningResultListSerializer.Meta):
        fields = ScreeningResultListSerializer.Meta.fields + [
            'candidate',
            'score_breakdown',
            'evidence',
            'uncertain_information',
            'scoring_config_version',
            'reviews',
        ]


class ScreeningSessionSerializer(serializers.ModelSerializer):
    job_details = JobDescriptionSerializer(source='job', read_only=True)
    remaining_count = serializers.IntegerField(read_only=True)
    completion_percentage = serializers.IntegerField(read_only=True)
    shortlisted_count = serializers.SerializerMethodField()
    average_score = serializers.SerializerMethodField()
    top_score = serializers.SerializerMethodField()

    class Meta:
        model = ScreeningSession
        fields = [
            'id',
            'title',
            'job',
            'job_details',
            'status',
            'scoring_weights',
            'model_version',
            'total_uploaded',
            'processed_count',
            'processing_count',
            'failed_count',
            'duplicate_count',
            'remaining_count',
            'completion_percentage',
            'shortlisted_count',
            'average_score',
            'top_score',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'status',
            'total_uploaded',
            'processed_count',
            'processing_count',
            'failed_count',
            'duplicate_count',
            'started_at',
            'completed_at',
            'created_at',
            'updated_at',
        ]

    def get_shortlisted_count(self, obj):
        return obj.results.filter(shortlist_status='shortlisted').count()

    def get_average_score(self, obj):
        scores = list(obj.results.values_list('overall_score', flat=True))
        return round(sum(scores) / len(scores), 1) if scores else 0.0

    def get_top_score(self, obj):
        top = obj.results.order_by('-overall_score').values_list('overall_score', flat=True).first()
        return round(top, 1) if top is not None else 0.0
