import json
from django.db import transaction
from rest_framework import serializers
from .models import JobDescription, JobSkill


class MultipartJsonListField(serializers.ListField):
    """Accept both JSON arrays and JSON-encoded strings from multipart/form-data."""

    def to_internal_value(self, data):
        if isinstance(data, str):
            stripped = data.strip()
            if stripped.startswith('['):
                try:
                    data = json.loads(stripped)
                except json.JSONDecodeError:
                    pass
            elif stripped:
                data = [item.strip() for item in stripped.split(',') if item.strip()]
            else:
                data = []
        elif isinstance(data, list) and len(data) == 1 and isinstance(data[0], str) and data[0].strip().startswith('['):
            try:
                data = json.loads(data[0])
            except json.JSONDecodeError:
                pass
        return super().to_internal_value(data)


class JobSkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = JobSkill
        fields = ['id', 'name', 'normalized_name', 'skill_type', 'weight']
        read_only_fields = ['id', 'normalized_name']


class JobDescriptionSerializer(serializers.ModelSerializer):
    required_skills = MultipartJsonListField(
        child=serializers.CharField(max_length=120),
        required=False,
    )
    preferred_skills = MultipartJsonListField(
        child=serializers.CharField(max_length=120),
        required=False,
    )

    class Meta:
        model = JobDescription
        fields = [
            'id',
            'title',
            'department',
            'location',
            'employment_type',
            'source_filename',
            'raw_text',
            'summary',
            'min_experience_years',
            'max_experience_years',
            'education_requirements',
            'certifications',
            'responsibilities',
            'qualifications',
            'location_requirements',
            'required_skills',
            'preferred_skills',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def to_representation(self, instance):
        data = super().to_representation(instance)
        skills = list(instance.skills.all())
        data['required_skills'] = [s.name for s in skills if s.skill_type == 'required']
        data['preferred_skills'] = [s.name for s in skills if s.skill_type == 'preferred']
        return data

    def _sync_skills(self, job: JobDescription, required: list[str], preferred: list[str]):
        JobSkill.objects.filter(job=job).delete()
        seen = set()
        bulk = []
        for sk in required:
            clean = sk.strip()
            if clean and ('required', clean.lower()) not in seen:
                seen.add(('required', clean.lower()))
                bulk.append(
                    JobSkill(
                        job=job,
                        name=clean,
                        normalized_name=clean.lower(),
                        skill_type='required',
                    )
                )
        for sk in preferred:
            clean = sk.strip()
            if clean and ('preferred', clean.lower()) not in seen:
                seen.add(('preferred', clean.lower()))
                bulk.append(
                    JobSkill(
                        job=job,
                        name=clean,
                        normalized_name=clean.lower(),
                        skill_type='preferred',
                    )
                )
        if bulk:
            JobSkill.objects.bulk_create(bulk)

    @transaction.atomic
    def create(self, validated_data):
        req_skills = validated_data.pop('required_skills', [])
        pref_skills = validated_data.pop('preferred_skills', [])
        job = JobDescription.objects.create(**validated_data)
        self._sync_skills(job, req_skills, pref_skills)
        return job

    @transaction.atomic
    def update(self, instance, validated_data):
        req_skills = validated_data.pop('required_skills', None)
        pref_skills = validated_data.pop('preferred_skills', None)
        for attr, val in validated_data.items():
            setattr(instance, attr, val)
        instance.save()
        if req_skills is not None or pref_skills is not None:
            current_req = [s.name for s in instance.skills.filter(skill_type='required')]
            current_pref = [s.name for s in instance.skills.filter(skill_type='preferred')]
            self._sync_skills(
                instance,
                req_skills if req_skills is not None else current_req,
                pref_skills if pref_skills is not None else current_pref,
            )
        return instance
