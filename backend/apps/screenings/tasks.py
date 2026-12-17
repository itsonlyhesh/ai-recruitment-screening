import logging
from celery import shared_task
from django.db import transaction
from django.utils import timezone

from apps.ai_engine.embeddings import generate_embedding
from apps.ai_engine.resume_parser import parse_resume_text
from apps.ai_engine.scorer import score_candidate_against_job
from apps.candidates.models import (
    Candidate,
    CandidateCertification,
    CandidateEducation,
    CandidateExperience,
    CandidateSkill,
)
from apps.common.storage import read_private_file
from apps.document_processing.extractor import extract_text_from_document
from apps.resumes.models import ProcessingLog, Resume
from .models import ScreeningResult, ScreeningSession

logger = logging.getLogger(__name__)


def _recalculate_ranks(session: ScreeningSession) -> None:
    results = list(
        ScreeningResult.objects.filter(screening_session=session).order_by('-overall_score', 'created_at')
    )
    for idx, res in enumerate(results, start=1):
        res.rank = idx
    if results:
        ScreeningResult.objects.bulk_update(results, ['rank'])


def process_single_resume(resume_id: str) -> bool:
    """
    Process one resume end-to-end (extraction, OCR, NLP parsing, embedding, deterministic scoring).
    Idempotent: safely updates existing Candidate/ScreeningResult if re-run.
    """
    resume = Resume.objects.select_related(
        'screening_session',
        'screening_session__job',
        'screening_session__organization',
    ).get(id=resume_id)
    session = resume.screening_session
    job = session.job
    org = session.organization

    if resume.status == 'duplicate':
        return False

    resume.status = 'processing'
    resume.error_message = ''
    resume.save(update_fields=['status', 'error_message'])

    try:
        file_bytes = read_private_file(resume.storage_key)
        extraction = extract_text_from_document(
            resume.original_filename,
            resume.file_extension,
            file_bytes,
        )

        for warn in extraction.warnings:
            ProcessingLog.objects.create(
                organization=org,
                screening_session=session,
                resume=resume,
                stage='extraction',
                level='warning',
                message=warn,
            )

        if extraction.prompt_injection_flagged:
            ProcessingLog.objects.create(
                organization=org,
                screening_session=session,
                resume=resume,
                stage='security',
                level='warning',
                message='Untrusted prompt-injection pattern neutralized in resume content.',
            )

        if not extraction.text.strip():
            raise ValueError('No readable text could be extracted from document.')

        profile = parse_resume_text(extraction.text)
        cand_embedding, embed_model = generate_embedding(extraction.text)

        job_skills = list(job.skills.all())
        required_skills = [s.name for s in job_skills if s.skill_type == 'required']
        preferred_skills = [s.name for s in job_skills if s.skill_type == 'preferred']

        job_embedding = job.embedding or []
        if not job_embedding:
            job_embedding, _ = generate_embedding(f'{job.title}\n{job.raw_text}')
            job.embedding = job_embedding
            job.save(update_fields=['embedding'])

        score_data = score_candidate_against_job(
            job_title=job.title,
            job_raw_text=job.raw_text,
            job_embedding=job_embedding,
            required_skills=required_skills,
            preferred_skills=preferred_skills,
            min_experience_years=job.min_experience_years,
            education_requirements=job.education_requirements,
            job_certifications=job.certifications,
            candidate_profile=profile,
            candidate_raw_text=extraction.text,
            candidate_embedding=cand_embedding,
            weights=session.scoring_weights,
            enable_llm=org.enable_llm_analysis,
        )

        with transaction.atomic():
            resume.extracted_text = extraction.text
            resume.used_ocr = extraction.used_ocr
            resume.status = 'processed'
            resume.processed_at = timezone.now()
            resume.save(update_fields=['extracted_text', 'used_ocr', 'status', 'processed_at'])

            candidate, _ = Candidate.objects.update_or_create(
                resume=resume,
                defaults={
                    'organization': org,
                    'full_name': profile['full_name'],
                    'email': profile['email'],
                    'phone': profile['phone'],
                    'location': profile['location'],
                    'current_designation': profile['current_designation'],
                    'professional_summary': profile['professional_summary'],
                    'total_experience_years': profile['total_experience_years'],
                    'relevant_experience_years': profile['relevant_experience_years'],
                    'soft_skills': profile['soft_skills'],
                    'projects': profile['projects'],
                    'achievements': profile['achievements'],
                    'evidence_snippets': profile['evidence_snippets'],
                    'raw_extracted_profile': profile,
                    'embedding': cand_embedding,
                },
            )

            CandidateSkill.objects.filter(candidate=candidate).delete()
            skill_objs = []
            seen_sk = set()
            for sk in profile['technical_skills']:
                norm = sk['name'].strip().lower()
                if norm not in seen_sk:
                    seen_sk.add(norm)
                    skill_objs.append(
                        CandidateSkill(
                            candidate=candidate,
                            name=sk['name'],
                            normalized_name=norm,
                            category=sk.get('category', 'technical'),
                            evidence_text=sk.get('evidence_text', ''),
                            in_work_experience=sk.get('in_work_experience', True),
                        )
                    )
            if skill_objs:
                CandidateSkill.objects.bulk_create(skill_objs)

            CandidateExperience.objects.filter(candidate=candidate).delete()
            if profile['experiences']:
                CandidateExperience.objects.bulk_create([
                    CandidateExperience(
                        candidate=candidate,
                        role=exp.get('role', 'Unknown'),
                        company=exp.get('company', 'Unknown'),
                        period=exp.get('period', 'Unknown'),
                        is_project_only=exp.get('is_project_only', False),
                        description=exp.get('description', ''),
                    )
                    for exp in profile['experiences']
                ])

            CandidateEducation.objects.filter(candidate=candidate).delete()
            if profile['educations']:
                CandidateEducation.objects.bulk_create([
                    CandidateEducation(
                        candidate=candidate,
                        degree=edu.get('degree', 'Unknown'),
                        institution=edu.get('institution', 'Unknown'),
                        year=edu.get('year', ''),
                    )
                    for edu in profile['educations']
                ])

            CandidateCertification.objects.filter(candidate=candidate).delete()
            if profile['certifications']:
                CandidateCertification.objects.bulk_create([
                    CandidateCertification(
                        candidate=candidate,
                        name=cert.get('name', ''),
                        issuer=cert.get('issuer', ''),
                        year=cert.get('year', ''),
                    )
                    for cert in profile['certifications']
                    if cert.get('name')
                ])

            ScreeningResult.objects.update_or_create(
                screening_session=session,
                candidate=candidate,
                defaults={
                    'organization': org,
                    'overall_score': score_data['overall_score'],
                    'required_skills_score': score_data['required_skills_score'],
                    'experience_score': score_data['experience_score'],
                    'education_score': score_data['education_score'],
                    'preferred_skills_score': score_data['preferred_skills_score'],
                    'certification_score': score_data['certification_score'],
                    'semantic_similarity': score_data['semantic_similarity'],
                    'tfidf_similarity': score_data['tfidf_similarity'],
                    'matched_skills': score_data['matched_skills'],
                    'partial_skills': score_data['partial_skills'],
                    'missing_skills': score_data['missing_skills'],
                    'matched_preferred_skills': score_data['matched_preferred_skills'],
                    'score_breakdown': score_data['score_breakdown'],
                    'explanation': score_data['explanation'],
                    'evidence': score_data['evidence'],
                    'uncertain_information': score_data['uncertain_information'],
                    'scoring_config_version': f'{session.model_version}|{embed_model}',
                },
            )

        ProcessingLog.objects.create(
            organization=org,
            screening_session=session,
            resume=resume,
            stage='scoring',
            level='info',
            message=f'Processed {profile["full_name"]} — Score {score_data["overall_score"]}%',
        )
        return True

    except Exception as exc:
        logger.exception('Failed processing resume %s', resume_id)
        resume.status = 'failed'
        resume.error_message = str(exc)
        resume.save(update_fields=['status', 'error_message'])
        ProcessingLog.objects.create(
            organization=org,
            screening_session=session,
            resume=resume,
            stage='extraction',
            level='error',
            message=f'Processing failed: {exc}',
        )
        return False


def _refresh_session_counters(session: ScreeningSession) -> None:
    qs = Resume.objects.filter(screening_session=session)
    session.total_uploaded = qs.count()
    session.processed_count = qs.filter(status='processed').count()
    session.processing_count = qs.filter(status='processing').count()
    session.failed_count = qs.filter(status='failed').count()
    session.duplicate_count = qs.filter(status='duplicate').count()

    queued = qs.filter(status='queued').count()
    if queued == 0 and session.processing_count == 0 and session.total_uploaded > 0:
        session.completed_at = timezone.now()
        if session.failed_count > 0 and session.processed_count > 0:
            session.status = 'completed_with_errors'
        elif session.failed_count > 0 and session.processed_count == 0:
            session.status = 'failed'
        else:
            session.status = 'completed'
    else:
        session.status = 'processing'

    session.save(
        update_fields=[
            'total_uploaded',
            'processed_count',
            'processing_count',
            'failed_count',
            'duplicate_count',
            'status',
            'completed_at',
        ]
    )


@shared_task(bind=True, max_retries=2, default_retry_delay=5)
def process_screening_batch_task(self, session_id: str, resume_ids: list[str] | None = None):
    session = ScreeningSession.objects.get(id=session_id)
    if not session.started_at:
        session.started_at = timezone.now()
    session.status = 'processing'
    session.save(update_fields=['started_at', 'status'])

    if resume_ids is None:
        resume_ids = [
            str(rid)
            for rid in Resume.objects.filter(
                screening_session=session,
                status__in=['queued', 'uploaded', 'failed'],
            ).values_list('id', flat=True)
        ]

    for rid in resume_ids:
        process_single_resume(rid)

    _recalculate_ranks(session)
    _refresh_session_counters(session)
    return {
        'session_id': str(session.id),
        'processed': session.processed_count,
        'failed': session.failed_count,
        'duplicates': session.duplicate_count,
    }
