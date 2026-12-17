import re

TECHNICAL_SKILLS_ONTOLOGY = {
    'Python': ['python', 'python3'],
    'Django': ['django'],
    'Django REST Framework': ['django rest framework', 'django rest', 'drf'],
    'FastAPI': ['fastapi'],
    'Flask': ['flask'],
    'React': ['react', 'react.js', 'reactjs'],
    'TypeScript': ['typescript', 'ts'],
    'JavaScript': ['javascript', 'js', 'es6'],
    'Next.js': ['next.js', 'nextjs'],
    'Tailwind CSS': ['tailwind', 'tailwind css', 'tailwindcss'],
    'HTML/CSS': ['html', 'css', 'html5', 'css3'],
    'Node.js': ['node.js', 'nodejs'],
    'PostgreSQL': ['postgresql', 'postgres', 'psql', 'pgvector'],
    'MySQL': ['mysql'],
    'MongoDB': ['mongodb', 'mongo'],
    'Redis': ['redis'],
    'Celery': ['celery'],
    'Docker': ['docker', 'dockerfile', 'docker compose'],
    'Kubernetes': ['kubernetes', 'k8s', 'eks', 'helm'],
    'Terraform': ['terraform'],
    'AWS': ['aws', 'amazon web services', 's3', 'ec2', 'ecs', 'rds', 'lambda'],
    'GCP': ['gcp', 'google cloud'],
    'Azure': ['azure', 'microsoft azure'],
    'CI/CD': ['ci/cd', 'github actions', 'gitlab ci', 'jenkins'],
    'Git': ['git', 'github', 'gitlab'],
    'Machine Learning': ['machine learning', 'ml'],
    'NLP': ['nlp', 'natural language processing'],
    'spaCy': ['spacy'],
    'Sentence Transformers': ['sentence transformers', 'sentence-transformers', 'sbert'],
    'PyTorch': ['pytorch'],
    'TensorFlow': ['tensorflow'],
    'Scikit-learn': ['scikit-learn', 'sklearn'],
    'Pandas': ['pandas'],
    'NumPy': ['numpy'],
    'OpenAI API': ['openai', 'openai api', 'gpt-4', 'llm'],
    'GraphQL': ['graphql'],
    'REST API': ['rest api', 'restful', 'rest'],
    'Java': ['java'],
    'Spring Boot': ['spring boot'],
    'C++': ['c++'],
    'Go': ['golang', 'go'],
    'SQL': ['sql'],
    'Linux': ['linux', 'ubuntu'],
    'OCR': ['ocr', 'tesseract', 'pytesseract'],
    'PyMuPDF': ['pymupdf', 'fitz'],
    'Vitest': ['vitest'],
    'Pytest': ['pytest'],
}

SOFT_SKILLS = [
    'Leadership',
    'Communication',
    'Mentoring',
    'Collaboration',
    'Problem Solving',
    'Agile',
    'Scrum',
    'Stakeholder Management',
    'System Design',
    'Project Management',
]

CERTIFICATION_PATTERNS = [
    r'AWS Certified [A-Za-z0-9\-\s]+',
    r'Google Cloud Certified [A-Za-z0-9\-\s]+',
    r'Microsoft Certified[:\s]+[A-Za-z0-9\-\s]+',
    r'Certified Kubernetes Administrator(?:\s*\(CKA\))?',
    r'CKA\b',
    r'CKAD\b',
    r'PMP\b',
    r'CISSP\b',
    r'CompTIA [A-Za-z0-9\+\-\s]+',
    r'Scrum Master\b',
]

DEGREE_KEYWORDS = [
    ('phd', ['ph.d', 'phd', 'doctorate']),
    ('masters', ['m.s.', 'ms ', 'm.sc', 'master of', 'masters', 'm.tech', 'mba']),
    ('bachelors', ['b.s.', 'bs ', 'b.sc', 'bachelor of', 'bachelors', 'b.tech', 'b.e.']),
    ('associate', ['associate degree', 'diploma']),
]


def normalize_skill(raw: str) -> str:
    low = raw.strip().lower()
    for canonical, aliases in TECHNICAL_SKILLS_ONTOLOGY.items():
        if low == canonical.lower() or low in aliases:
            return canonical
    return raw.strip()


def find_skills_in_text(text: str) -> tuple[list[str], dict[str, str]]:
    """
    Detect technical skills in text using boundary-safe regex matching.
    Returns (ordered_canonical_skills, evidence_snippet_map).
    """
    if not text:
        return [], {}

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    matched: list[str] = []
    evidence: dict[str, str] = {}
    lowered_text = text.lower()

    for canonical, aliases in TECHNICAL_SKILLS_ONTOLOGY.items():
        for alias in aliases:
            escaped = re.escape(alias)
            pattern = rf'(?<![a-z0-9+#]){escaped}(?![a-z0-9+#])'
            if re.search(pattern, lowered_text):
                if canonical not in matched:
                    matched.append(canonical)
                    for ln in lines:
                        if re.search(pattern, ln.lower()):
                            evidence[canonical] = ln[:220]
                            break
                break

    return matched, evidence


def find_soft_skills(text: str) -> list[str]:
    low = text.lower()
    return [s for s in SOFT_SKILLS if re.search(rf'\b{re.escape(s.lower())}\b', low)]


def find_certifications(text: str) -> list[str]:
    found = []
    for pat in CERTIFICATION_PATTERNS:
        for match in re.findall(pat, text, flags=re.IGNORECASE):
            cleaned = ' '.join(match.split()).strip(' .,-')
            if cleaned and cleaned not in found:
                found.append(cleaned)
    return found


def detect_highest_education_level(text: str) -> tuple[int, list[str]]:
    low = text.lower()
    levels = {'phd': 4, 'masters': 3, 'bachelors': 2, 'associate': 1}
    best = 0
    matched_labels = []
    for key, keywords in DEGREE_KEYWORDS:
        if any(kw in low for kw in keywords):
            best = max(best, levels[key])
            matched_labels.append(key.capitalize())
    return best, matched_labels
