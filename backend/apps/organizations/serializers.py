from rest_framework import serializers
from .models import Organization


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = [
            'id',
            'name',
            'slug',
            'industry',
            'website',
            'ai_provider',
            'ai_model',
            'enable_llm_analysis',
            'scoring_weights',
            'data_retention_days',
            'auto_delete_expired',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'slug', 'created_at', 'updated_at']

    def validate_scoring_weights(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError('scoring_weights must be an object.')
        required_keys = {
            'required_skills',
            'relevant_experience',
            'education',
            'preferred_skills',
            'certifications',
        }
        if not required_keys.issubset(value.keys()):
            raise serializers.ValidationError(
                f'scoring_weights must include: {", ".join(sorted(required_keys))}'
            )
        total = sum(int(value[k]) for k in required_keys)
        if total != 100:
            raise serializers.ValidationError(
                f'Scoring weights must sum to 100 (currently {total}).'
            )
        return {k: int(value[k]) for k in required_keys}
