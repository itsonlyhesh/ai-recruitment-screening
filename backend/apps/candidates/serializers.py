from rest_framework import serializers
from .models import (
    Candidate,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidateSkill,
)


class CandidateSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateSkill
        fields = ['id', 'name', 'category', 'evidence_text', 'in_work_experience']


class CandidateExperienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateExperience
        fields = ['id', 'role', 'company', 'period', 'duration_years', 'is_project_only', 'description']


class CandidateEducationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateEducation
        fields = ['id', 'degree', 'institution', 'year']


class CandidateCertificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CandidateCertification
        fields = ['id', 'name', 'issuer', 'year']


class CandidateDetailSerializer(serializers.ModelSerializer):
    skills = CandidateSkillSerializer(many=True, read_only=True)
    experiences = CandidateExperienceSerializer(many=True, read_only=True)
    educations = CandidateEducationSerializer(many=True, read_only=True)
    certifications = CandidateCertificationSerializer(many=True, read_only=True)
    resume_filename = serializers.CharField(source='resume.original_filename', read_only=True)
    resume_id = serializers.UUIDField(source='resume.id', read_only=True)
    used_ocr = serializers.BooleanField(source='resume.used_ocr', read_only=True)

    class Meta:
        model = Candidate
        fields = [
            'id',
            'resume_id',
            'resume_filename',
            'used_ocr',
            'full_name',
            'email',
            'phone',
            'location',
            'current_designation',
            'professional_summary',
            'total_experience_years',
            'relevant_experience_years',
            'soft_skills',
            'projects',
            'achievements',
            'evidence_snippets',
            'skills',
            'experiences',
            'educations',
            'certifications',
            'created_at',
        ]
