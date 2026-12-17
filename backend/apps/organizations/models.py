from django.db import models
from django.utils.text import slugify
from apps.common.models import TimeStampedUUIDModel


def default_scoring_weights():
    return {
        'required_skills': 40,
        'relevant_experience': 25,
        'education': 10,
        'preferred_skills': 15,
        'certifications': 10,
    }


class Organization(TimeStampedUUIDModel):
    name = models.CharField(max_length=180)
    slug = models.SlugField(max_length=200, unique=True, blank=True)
    industry = models.CharField(max_length=120, blank=True, default='Technology')
    website = models.URLField(blank=True, default='')

    # Configurable AI & Scoring Settings
    ai_provider = models.CharField(max_length=60, default='openai')
    ai_model = models.CharField(max_length=80, default='gpt-4o-mini')
    enable_llm_analysis = models.BooleanField(default=True)
    scoring_weights = models.JSONField(default=default_scoring_weights)

    # Data Retention Policy
    data_retention_days = models.PositiveIntegerField(default=90)
    auto_delete_expired = models.BooleanField(default=False)

    class Meta:
        ordering = ['name']

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or 'org'
            candidate = base
            idx = 1
            while Organization.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                candidate = f'{base}-{idx}'
                idx += 1
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
