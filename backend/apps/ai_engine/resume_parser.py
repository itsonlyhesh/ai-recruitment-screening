import re
from .skills_taxonomy import (
    find_certifications,
    find_skills_in_text,
    find_soft_skills,
)

EMAIL_REGEX = re.compile(r'[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}')
PHONE_REGEX = re.compile(r'(?:\+?\d{1,3}[\s.\-]?)?(?:\(?\d{3}\)?[\s.\-]?)?\d{3}[\s.\-]?\d{4}')
PROTECTED_TRAIT_LINE_REGEX = re.compile(
    r'(?i)^\s*(gender|sex|religion|race|ethnicity|marital\s+status|date\s+of\s+birth|dob|age|nationality|disability)\s*:'
)


def strip_protected_attributes(text: str) -> str:
    """Fair recruitment guardrail: remove protected personal attribute lines before scoring."""
    kept = []
    for line in text.splitlines():
        if not PROTECTED_TRAIT_LINE_REGEX.match(line):
            kept.append(line)
    return '\n'.join(kept)


def _split_sections(lines: list[str]) -> dict[str, list[str]]:
    sections = {
        'header': [],
        'summary': [],
        'experience': [],
        'projects': [],
        'education': [],
        'certifications': [],
        'achievements': [],
        'other': [],
    }
    current = 'header'
    for ln in lines:
        low = ln.lower().strip(': ')
        if low in ('summary', 'professional summary', 'profile', 'objective', 'about me'):
            current = 'summary'
            continue
        if any(k == low or low.startswith(k) for k in ('experience', 'work experience', 'employment history', 'professional experience')):
            current = 'experience'
            continue
        if any(k == low or low.startswith(k) for k in ('projects', 'personal projects', 'academic projects', 'key projects')):
            current = 'projects'
            continue
        if any(k == low or low.startswith(k) for k in ('education', 'academic background')):
            current = 'education'
            continue
        if any(k == low or low.startswith(k) for k in ('certifications', 'licenses', 'certificates')):
            current = 'certifications'
            continue
        if any(k == low or low.startswith(k) for k in ('achievements', 'awards', 'honors')):
            current = 'achievements'
            continue
        sections[current].append(ln)
    return sections


def parse_resume_text(raw_text: str) -> dict:
    """
    Extract structured candidate profile from resume text.
    Never invents missing fields: absent values are marked 'Unknown' or None.
    """
    fair_text = strip_protected_attributes(raw_text or '')
    lines = [ln.strip() for ln in fair_text.splitlines() if ln.strip()]
    sections = _split_sections(lines)

    # Email & Phone
    email_match = EMAIL_REGEX.search(fair_text)
    email = email_match.group(0) if email_match else 'Unknown'

    phone_match = PHONE_REGEX.search(fair_text)
    phone = phone_match.group(0).strip() if phone_match else 'Unknown'

    # Candidate Name heuristic: first non-contact line in header that looks like a name
    full_name = 'Unknown Candidate'
    for ln in sections['header'][:5]:
        if '@' in ln or re.search(r'\d{4,}', ln):
            continue
        if any(w in ln.lower() for w in ('resume', 'curriculum vitae', 'cv', 'http', 'linkedin')):
            continue
        words = [w for w in re.split(r'\s+', ln) if w]
        if 1 <= len(words) <= 4 and all(re.match(r"^[A-Za-z.\-']+$", w) for w in words):
            full_name = ln
            break

    # Location heuristic
    location = 'Unknown'
    for ln in sections['header'][:6]:
        loc_match = re.search(r'\b([A-Z][a-zA-Z\s]+,\s*(?:[A-Z]{2}|India|UK|Canada|USA|Remote))\b', ln)
        if loc_match:
            location = loc_match.group(1)
            break

    # Current designation
    current_designation = 'Unknown'
    for ln in sections['header'][1:6] + sections['experience'][:3]:
        if re.search(
            r'\b(engineer|developer|architect|scientist|analyst|manager|lead|designer|director|consultant)\b',
            ln,
            re.IGNORECASE,
        ) and len(ln) <= 100 and '@' not in ln:
            current_designation = ln.split('|')[0].split(' at ')[0].strip()
            break

    # Professional summary
    summary = ' '.join(sections['summary'][:4]).strip()
    if not summary and lines:
        summary = ' '.join(lines[:4])[:320]

    # Employment history parsing
    work_text = '\n'.join(sections['experience'])
    project_text = '\n'.join(sections['projects'])

    experiences = []
    for ln in sections['experience']:
        if re.search(r'(19|20)\d{2}', ln) or 'present' in ln.lower():
            experiences.append({
                'role': ln[:120],
                'company': 'Extracted from resume',
                'period': ', '.join(re.findall(r'(?:19|20)\d{2}|Present', ln, flags=re.IGNORECASE)) or 'Unknown',
                'is_project_only': False,
                'description': ln,
            })

    if not experiences and sections['experience']:
        experiences.append({
            'role': current_designation if current_designation != 'Unknown' else 'Experience Entry',
            'company': 'See resume text',
            'period': 'Unknown',
            'is_project_only': False,
            'description': ' '.join(sections['experience'][:4])[:300],
        })

    # Years of experience extraction
    total_exp = None
    exp_matches = re.findall(r'(\d+(?:\.\d+)?)\s*\+?\s*years?\s*(?:of)?\s*(?:experience|exp)?', fair_text, flags=re.IGNORECASE)
    if exp_matches:
        total_exp = max(float(v) for v in exp_matches if float(v) <= 45)
    elif experiences:
        years = [int(y) for y in re.findall(r'\b(19\d{2}|20\d{2})\b', work_text)]
        if len(years) >= 2:
            span = max(years) - min(years)
            if 0 < span <= 45:
                total_exp = float(span)

    # Skills & evidence (distinguishing work experience vs project exposure)
    all_skills, all_evidence = find_skills_in_text(fair_text)
    work_skills, _ = find_skills_in_text(work_text)
    project_skills, _ = find_skills_in_text(project_text)

    structured_skills = []
    for sk in all_skills:
        in_work = (sk in work_skills) or (not project_text and bool(work_text)) or (sk not in project_skills)
        structured_skills.append({
            'name': sk,
            'category': 'technical',
            'evidence_text': all_evidence.get(sk, ''),
            'in_work_experience': in_work,
        })

    soft_skills = find_soft_skills(fair_text)

    # Education parsing
    educations = []
    edu_lines = sections['education'] or [
        ln for ln in lines
        if re.search(r'\b(b\.?s\.?|m\.?s\.?|b\.?tech|m\.?tech|ph\.?d|bachelor|master|university|institute)\b', ln, re.IGNORECASE)
    ]
    for ln in edu_lines[:4]:
        yr_match = re.search(r'\b(19\d{2}|20\d{2})\b', ln)
        educations.append({
            'degree': ln[:160],
            'institution': 'Extracted from resume',
            'year': yr_match.group(1) if yr_match else '',
        })

    certifications = [{'name': c, 'issuer': '', 'year': ''} for c in find_certifications(fair_text)]

    return {
        'full_name': full_name,
        'email': email,
        'phone': phone,
        'location': location,
        'current_designation': current_designation,
        'professional_summary': summary,
        'total_experience_years': total_exp,
        'relevant_experience_years': total_exp,
        'technical_skills': structured_skills,
        'soft_skills': soft_skills,
        'experiences': experiences[:10],
        'educations': educations[:5],
        'certifications': certifications[:8],
        'projects': sections['projects'][:8],
        'achievements': sections['achievements'][:8],
        'evidence_snippets': all_evidence,
    }
