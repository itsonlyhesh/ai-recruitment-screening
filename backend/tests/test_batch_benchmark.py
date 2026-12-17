import time
import tracemalloc
import pytest
from django.contrib.auth import get_user_model

from apps.common.storage import save_private_file
from apps.document_processing.validators import sha256_bytes
from apps.jobs.models import JobDescription, JobSkill
from apps.organizations.models import Organization
from apps.resumes.models import Resume
from apps.screenings.models import ScreeningResult, ScreeningSession
from apps.screenings.tasks import process_screening_batch_task

User = get_user_model()


def _synthetic_resume_bytes(index: int) -> bytes:
    tier = index % 4
    if tier == 0:
        skills = 'Python, Django REST Framework, PostgreSQL, Redis, AWS, Docker, Celery'
        years = 7
    elif tier == 1:
        skills = 'Python, PostgreSQL, Docker, AWS'
        years = 5
    elif tier == 2:
        skills = 'Python, HTML/CSS, React'
        years = 3
    else:
        skills = 'Java, Spring Boot'
        years = 2

    text = (
        f'Candidate {index:04d}\n'
        f'candidate.{index}@synthetic-bench.test\n'
        f'+1 415 555 {1000 + (index % 8999)}\n'
        f'Software Engineer\n'
        f'Professional Summary\n'
        f'{years} years of software engineering experience.\n'
        f'Work Experience\n'
        f'Engineer | BenchCorp (2020 - 2026)\n'
        f'Built production systems using {skills}.\n'
        f'Education\n'
        f'B.S. Computer Science, State University\n'
    )
    return text.encode('utf-8')


@pytest.mark.django_db
@pytest.mark.parametrize('batch_size', [100, 250, 500])
def test_batch_resume_processing_benchmark(batch_size):
    org = Organization.objects.create(name=f'BenchOrg-{batch_size}', enable_llm_analysis=False)
    user = User.objects.create_user(
        email=f'bench{batch_size}@test.io',
        password='BenchPassword#2026',
        full_name='Benchmark Runner',
        organization=org,
    )
    job = JobDescription.objects.create(
        organization=org,
        created_by=user,
        title='Senior Python Engineer',
        raw_text='5+ years Python, Django REST Framework, PostgreSQL, Redis, AWS, Docker.',
        min_experience_years=5.0,
        education_requirements=['Bachelors'],
    )
    for sk in ['Python', 'Django REST Framework', 'PostgreSQL', 'Redis', 'AWS', 'Docker']:
        JobSkill.objects.create(job=job, name=sk, skill_type='required')

    session = ScreeningSession.objects.create(
        organization=org,
        job=job,
        created_by=user,
        title=f'Benchmark Batch {batch_size}',
        total_uploaded=batch_size,
    )

    resume_ids = []
    for i in range(batch_size):
        content = _synthetic_resume_bytes(i)
        fname = f'synthetic_resume_{i:04d}.txt'
        r = Resume.objects.create(
            organization=org,
            screening_session=session,
            uploaded_by=user,
            original_filename=fname,
            file_extension='.txt',
            mime_type='text/plain',
            file_size_bytes=len(content),
            sha256_hash=sha256_bytes(content),
            status='queued',
        )
        key = f'orgs/{org.id}/screenings/{session.id}/{r.id}_{fname}'
        save_private_file(key, content)
        r.storage_key = key
        r.save(update_fields=['storage_key'])
        resume_ids.append(str(r.id))

    tracemalloc.start()
    t0 = time.perf_counter()
    summary = process_screening_batch_task(str(session.id), resume_ids)
    elapsed = time.perf_counter() - t0
    _, peak_bytes = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    session.refresh_from_db()
    assert summary['processed'] == batch_size
    assert summary['failed'] == 0
    assert session.status == 'completed'
    assert session.completion_percentage == 100

    ranked = list(
        ScreeningResult.objects.filter(screening_session=session).order_by('rank')
    )
    assert len(ranked) == batch_size
    assert [r.rank for r in ranked] == list(range(1, batch_size + 1))
    # Ensure monotonic descending score order
    for idx in range(len(ranked) - 1):
        assert ranked[idx].overall_score >= ranked[idx + 1].overall_score

    peak_mb = round(peak_bytes / (1024 * 1024), 2)
    print(
        f'\n[BENCHMARK batch={batch_size}] elapsed={elapsed:.2f}s '
        f'peak_mem={peak_mb}MB top_score={ranked[0].overall_score} low_score={ranked[-1].overall_score}'
    )
