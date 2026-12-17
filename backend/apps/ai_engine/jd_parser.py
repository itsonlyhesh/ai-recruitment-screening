import re
from .skills_taxonomy import (
    detect_highest_education_level,
    find_certifications,
    find_skills_in_text,
)


def parse_job_description(raw_text: str, fallback_title: str = '') -> dict:
    """
    Extract structured JD requirements deterministically without inventing
    requirements absent from the uploaded/pasted JD text.
    """
    text = (raw_text or '').strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    title = fallback_title.strip()
    if not title and lines:
        first = lines[0]
        if len(first) <= 120:
            title = re.sub(r'^(job\s+title|role|position)\s*:\s*', '', first, flags=re.IGNORECASE).strip()
    if not title:
        title = 'Untitled Role'

    # Split sections heuristically for required vs preferred skills
    required_section = text
    preferred_section = ''
    pref_match = re.search(
        r'(preferred|nice to have|bonus|plus)\s*(skills|qualifications)?[:\n](.*)',
        text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if pref_match:
        split_idx = pref_match.start()
        required_section = text[:split_idx]
        preferred_section = pref_match.group(3)

    required_skills, _ = find_skills_in_text(required_section)
    preferred_skills, _ = find_skills_in_text(preferred_section)
    preferred_skills = [s for s in preferred_skills if s not in required_skills]

    # If no section split yielded skills, scan full JD for required skills
    if not required_skills:
        required_skills, _ = find_skills_in_text(text)

    # Experience range extraction (e.g. "5+ years", "3-5 years", "minimum 4 years")
    min_exp = 0.0
    max_exp = None
    range_match = re.search(
        r'(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*\+?\s*years?',
        text,
        flags=re.IGNORECASE,
    )
    if range_match:
        min_exp = float(range_match.group(1))
        max_exp = float(range_match.group(2))
    else:
        single_match = re.search(
            r'(?:minimum|at\s+least|min\.?)?\s*(\d+(?:\.\d+)?)\s*\+?\s*years?\s*(?:of\s+experience)?',
            text,
            flags=re.IGNORECASE,
        )
        if single_match:
            min_exp = float(single_match.group(1))

    _, edu_reqs = detect_highest_education_level(text)
    certifications = find_certifications(text)

    # Responsibilities & Qualifications bullets
    responsibilities = []
    qualifications = []
    current_bucket = None
    for ln in lines:
        low = ln.lower()
        if any(k in low for k in ('responsibilities', 'what you will do', 'duties')):
            current_bucket = 'resp'
            continue
        if any(k in low for k in ('qualifications', 'requirements', 'must have', 'what you bring')):
            current_bucket = 'qual'
            continue
        is_bullet = ln.startswith(('-', '*', '•')) or re.match(r'^\d+[.)]\s+', ln)
        cleaned_ln = ln.lstrip('-*• ').strip()
        if is_bullet and len(cleaned_ln) > 8:
            if current_bucket == 'resp':
                responsibilities.append(cleaned_ln)
            elif current_bucket == 'qual':
                qualifications.append(cleaned_ln)

    # Location extraction
    location_mode = 'Unspecified'
    if re.search(r'\bremote\b', text, re.IGNORECASE):
        location_mode = 'Remote'
    elif re.search(r'\bhybrid\b', text, re.IGNORECASE):
        location_mode = 'Hybrid'
    elif re.search(r'\bon-?site\b', text, re.IGNORECASE):
        location_mode = 'On-site'

    summary = ' '.join(lines[:3])[:400] if lines else ''

    return {
        'title': title,
        'summary': summary,
        'required_skills': required_skills,
        'preferred_skills': preferred_skills,
        'min_experience_years': min_exp,
        'max_experience_years': max_exp,
        'education_requirements': edu_reqs,
        'certifications': certifications,
        'responsibilities': responsibilities[:15],
        'qualifications': qualifications[:15],
        'location_requirements': {'work_mode': location_mode},
    }
