from .embeddings import compute_tfidf_similarity, cosine_similarity_vectors
from .llm_client import generate_llm_candidate_explanation
from .skills_taxonomy import detect_highest_education_level, normalize_skill

DEFAULT_WEIGHTS = {
    'required_skills': 40,
    'relevant_experience': 25,
    'education': 10,
    'preferred_skills': 15,
    'certifications': 10,
}


def score_candidate_against_job(
    *,
    job_title: str,
    job_raw_text: str,
    job_embedding: list[float],
    required_skills: list[str],
    preferred_skills: list[str],
    min_experience_years: float,
    education_requirements: list[str],
    job_certifications: list[str],
    candidate_profile: dict,
    candidate_raw_text: str,
    candidate_embedding: list[float],
    weights: dict | None = None,
    enable_llm: bool = True,
) -> dict:
    """
    Deterministic hybrid candidate scoring engine combining:
    - Rule-based required/preferred skills (distinguishing work vs project-only)
    - Experience depth & education/certification evaluation
    - TF-IDF cosine similarity & vector embedding similarity
    - Optional LLM qualitative explanation (never invents numeric scores)
    """
    cfg = {**DEFAULT_WEIGHTS, **(weights or {})}
    total_w = sum(cfg.values()) or 100

    cand_skills_map = {
        normalize_skill(s['name']).lower(): s
        for s in candidate_profile.get('technical_skills', [])
    }

    matched_skills = []
    partial_skills = []
    missing_skills = []
    evidence = []

    if required_skills:
        skill_points = 0.0
        for req in required_skills:
            norm = normalize_skill(req)
            entry = cand_skills_map.get(norm.lower())
            if entry:
                if entry.get('in_work_experience', True):
                    skill_points += 1.0
                    matched_skills.append(norm)
                    if entry.get('evidence_text'):
                        evidence.append({'skill': norm, 'type': 'work_experience', 'snippet': entry['evidence_text']})
                else:
                    skill_points += 0.65
                    partial_skills.append(norm)
                    if entry.get('evidence_text'):
                        evidence.append({'skill': norm, 'type': 'project_exposure', 'snippet': entry['evidence_text']})
            else:
                missing_skills.append(norm)
        required_skills_score = round((skill_points / len(required_skills)) * 100, 1)
    else:
        required_skills_score = 75.0

    # Preferred skills
    matched_preferred = []
    if preferred_skills:
        for pref in preferred_skills:
            norm = normalize_skill(pref)
            if norm.lower() in cand_skills_map:
                matched_preferred.append(norm)
        preferred_skills_score = round((len(matched_preferred) / len(preferred_skills)) * 100, 1)
    else:
        preferred_skills_score = round(min(100.0, required_skills_score * 0.9), 1)

    # Experience evaluation
    cand_exp = candidate_profile.get('relevant_experience_years')
    uncertain_info = []
    if cand_exp is None:
        experience_score = 45.0
        uncertain_info.append('Total years of professional experience not explicitly stated in resume.')
    elif min_experience_years <= 0:
        experience_score = min(100.0, 65.0 + cand_exp * 5.0)
    else:
        ratio = cand_exp / min_experience_years
        experience_score = round(min(100.0, max(20.0, ratio * 85.0)), 1)

    # Education evaluation
    cand_edu_text = ' '.join(e.get('degree', '') for e in candidate_profile.get('educations', []))
    cand_edu_level, _ = detect_highest_education_level(cand_edu_text or candidate_raw_text)
    req_edu_level, _ = detect_highest_education_level(' '.join(education_requirements))
    if cand_edu_level == 0:
        education_score = 50.0
        uncertain_info.append('Formal degree level could not be verified from parsed text.')
    elif req_edu_level == 0 or cand_edu_level >= req_edu_level:
        education_score = 92.0
    else:
        education_score = 68.0

    # Certifications evaluation
    cand_certs = [c['name'].lower() for c in candidate_profile.get('certifications', [])]
    if job_certifications:
        cert_hits = sum(
            1 for jc in job_certifications
            if any(jc.lower() in cc or cc in jc.lower() for cc in cand_certs)
        )
        certification_score = round((cert_hits / len(job_certifications)) * 100, 1)
    else:
        certification_score = 85.0 if cand_certs else 60.0

    # Textual & Semantic similarities (supporting factors + mild calibration)
    tfidf_sim = round(compute_tfidf_similarity(job_raw_text, candidate_raw_text) * 100, 1)
    semantic_sim = round(cosine_similarity_vectors(job_embedding, candidate_embedding) * 100, 1)

    weighted_base = (
        required_skills_score * cfg['required_skills']
        + experience_score * cfg['relevant_experience']
        + education_score * cfg['education']
        + preferred_skills_score * cfg['preferred_skills']
        + certification_score * cfg['certifications']
    ) / total_w

    # Blend up to 8% semantic/TF-IDF calibration so semantic relevance differentiates ties
    similarity_blend = 0.5 * semantic_sim + 0.5 * tfidf_sim
    overall_score = round(min(100.0, max(0.0, weighted_base * 0.92 + similarity_blend * 0.08)), 1)

    explanation_parts = [
        f'Matched {len(matched_skills)} of {len(required_skills)} required skills'
        if required_skills
        else 'Evaluated against general role description',
    ]
    if partial_skills:
        explanation_parts.append(f'{len(partial_skills)} skill(s) observed in project work only ({", ".join(partial_skills)})')
    if missing_skills:
        explanation_parts.append(f'Unverified skills: {", ".join(missing_skills[:6])}')
    if cand_exp is not None:
        explanation_parts.append(f'Detected ~{cand_exp} yrs experience (JD min: {min_experience_years} yrs)')

    explanation = '. '.join(explanation_parts) + '.'

    if enable_llm:
        llm_notes = generate_llm_candidate_explanation(
            job_title=job_title,
            required_skills=required_skills,
            candidate_profile=candidate_profile,
            deterministic_scores={
                'overall_score': overall_score,
                'matched_skills': matched_skills,
                'missing_skills': missing_skills,
            },
            untrusted_resume_excerpt=candidate_raw_text,
        )
        if llm_notes and llm_notes.get('summary'):
            explanation = f"{llm_notes['summary']} ({explanation})"

    return {
        'overall_score': overall_score,
        'required_skills_score': required_skills_score,
        'experience_score': experience_score,
        'education_score': education_score,
        'preferred_skills_score': preferred_skills_score,
        'certification_score': certification_score,
        'semantic_similarity': semantic_sim,
        'tfidf_similarity': tfidf_sim,
        'matched_skills': matched_skills,
        'partial_skills': partial_skills,
        'missing_skills': missing_skills,
        'matched_preferred_skills': matched_preferred,
        'evidence': evidence,
        'uncertain_information': uncertain_info,
        'explanation': explanation,
        'score_breakdown': {
            'weights': cfg,
            'weighted_base': round(weighted_base, 1),
            'similarity_blend': round(similarity_blend, 1),
        },
    }
