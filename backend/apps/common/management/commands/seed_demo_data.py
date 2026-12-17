from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from apps.common.storage import save_private_file
from apps.document_processing.validators import sha256_bytes
from apps.jobs.models import JobDescription, JobSkill
from apps.organizations.models import Organization
from apps.resumes.models import Resume
from apps.screenings.models import ScreeningSession
from apps.screenings.tasks import process_screening_batch_task

User = get_user_model()

DEMO_JD = """Senior Full-Stack Engineer (React & Python)
Location: San Francisco, CA (Hybrid)

Responsibilities:
- Architect scalable React and TypeScript interfaces for enterprise SaaS workflows.
- Build Django REST Framework APIs backed by PostgreSQL, Redis, and Celery.
- Deploy containerized services on AWS using Docker and CI/CD pipelines.

Requirements:
- 5+ years of production software engineering experience.
- Strong proficiency in React, TypeScript, Python, Django REST Framework, PostgreSQL, Redis, AWS, Docker.
- Bachelor's or Master's degree in Computer Science or related field.

Preferred Skills:
- Celery, Kubernetes, Tailwind CSS, GraphQL, Sentence Transformers.
"""

DEMO_RESUMES = [
    (
        'Aarav_Mehta_Resume.txt',
        """Aarav Mehta
San Francisco, CA | aarav.mehta@example.com | +1 (415) 555-0101
Senior Software Engineer

Professional Summary
7 years of experience building distributed SaaS platforms with React, TypeScript, Python, Django REST Framework, PostgreSQL, Redis, Celery, Docker, and AWS.

Work Experience
Senior Software Engineer | StripeScale (2022 - Present)
- Led React + TypeScript frontend and Django REST API architecture serving 1M+ daily users.
- Tuned PostgreSQL queries and scaled Celery + Redis queues on AWS ECS with Docker.

Education
M.S. Computer Science, UC Berkeley, 2019

Certifications
AWS Certified Solutions Architect
""",
    ),
    (
        'Maya_Lin_CV.txt',
        """Maya Lin
Oakland, CA | maya.lin@example.com | +1 (650) 555-0142
Lead Frontend & API Engineer

Professional Summary
6 years of experience delivering React, TypeScript, Tailwind CSS, Python, Django REST Framework, PostgreSQL, and AWS applications.

Work Experience
Lead Frontend Engineer | FinLedger AI (2021 - Present)
- Built enterprise React + TypeScript portals and Python Django REST services deployed with Docker on AWS.

Education
B.S. Computer Engineering, UCLA, 2020
""",
    ),
    (
        'Daniel_Brooks_Resume.txt',
        """Daniel Brooks
San Jose, CA | daniel.brooks@example.com | +1 (408) 555-0199
Backend Python Engineer

Professional Summary
6 years of experience in Python, Django REST Framework, PostgreSQL, Redis, Celery, Docker, and AWS.

Work Experience
Backend Python Engineer | DataForge Inc (2020 - Present)
- Scaled Celery + Redis document processing pipelines on AWS with PostgreSQL.

Projects
- Built personal React dashboard prototype.

Education
B.S. Software Engineering, SJSU, 2020
""",
    ),
    (
        'Hannah_Kim_Resume.txt',
        """Hannah Kim
San Francisco, CA | hannah.kim@example.com | +1 (415) 555-0177
Junior Web Developer

Professional Summary
2 years of experience building marketing websites with React, TypeScript, and HTML/CSS.

Work Experience
Junior Web Developer | PixelCraft (2024 - Present)
- Developed responsive landing pages in React and TypeScript.

Education
B.A. Cognitive Science, UC San Diego, 2024
""",
    ),
]


class Command(BaseCommand):
    help = 'Seed clearly labelled synthetic demo organization, recruiter, JD, and processed resumes.'

    def handle(self, *args, **options):
        org, _ = Organization.objects.get_or_create(
            slug='acme-demo-talent',
            defaults={'name': 'Acme Demo Talent (Synthetic)', 'industry': 'Enterprise Software'},
        )
        user, created = User.objects.get_or_create(
            email='elena.vance@acmecorp.io',
            defaults={
                'full_name': 'Elena Vance',
                'role': 'admin',
                'job_title': 'Lead Technical Recruiter',
                'organization': org,
            },
        )
        if created:
            user.set_password('RecruitAI#2026')
            user.save()

        if ScreeningSession.objects.filter(organization=org).exists():
            self.stdout.write(self.style.SUCCESS('Demo data already seeded.'))
            return

        job = JobDescription.objects.create(
            organization=org,
            created_by=user,
            title='Senior Full-Stack Engineer (React & Python)',
            department='Engineering',
            location='San Francisco, CA (Hybrid)',
            raw_text=DEMO_JD,
            summary='Synthetic demo JD for React + TypeScript + Python/Django + AWS full-stack engineering.',
            min_experience_years=5.0,
            education_requirements=['Bachelors', 'Masters'],
            certifications=['AWS Certified Solutions Architect'],
        )
        for sk in ['React', 'TypeScript', 'Python', 'Django REST Framework', 'PostgreSQL', 'Redis', 'AWS', 'Docker']:
            JobSkill.objects.create(job=job, name=sk, skill_type='required')
        for sk in ['Celery', 'Kubernetes', 'Tailwind CSS', 'GraphQL']:
            JobSkill.objects.create(job=job, name=sk, skill_type='preferred')

        session = ScreeningSession.objects.create(
            organization=org,
            job=job,
            created_by=user,
            title='Senior Full-Stack Engineer (Demo Synthetic Cohort)',
            total_uploaded=len(DEMO_RESUMES),
        )

        resume_ids = []
        for fname, content_str in DEMO_RESUMES:
            raw = content_str.encode('utf-8')
            r = Resume.objects.create(
                organization=org,
                screening_session=session,
                uploaded_by=user,
                original_filename=fname,
                file_extension='.txt',
                mime_type='text/plain',
                file_size_bytes=len(raw),
                sha256_hash=sha256_bytes(raw),
                status='queued',
            )
            key = f'orgs/{org.id}/screenings/{session.id}/{r.id}_{fname}'
            save_private_file(key, raw)
            r.storage_key = key
            r.save(update_fields=['storage_key'])
            resume_ids.append(str(r.id))

        process_screening_batch_task(str(session.id), resume_ids)
        self.stdout.write(self.style.SUCCESS('Seeded synthetic RecruitAI demo data cleanly.'))
