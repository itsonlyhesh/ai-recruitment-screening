import hashlib
import logging
import math
from django.conf import settings
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

logger = logging.getLogger(__name__)

_LOCAL_TRANSFORMER = None


def _get_sentence_transformer():
    global _LOCAL_TRANSFORMER
    if not settings.ENABLE_LOCAL_TRANSFORMERS:
        return None
    if _LOCAL_TRANSFORMER is not None:
        return _LOCAL_TRANSFORMER
    try:
        from sentence_transformers import SentenceTransformer
        _LOCAL_TRANSFORMER = SentenceTransformer(settings.SENTENCE_TRANSFORMER_MODEL)
        return _LOCAL_TRANSFORMER
    except Exception as exc:
        logger.warning('SentenceTransformer unavailable, falling back: %s', exc)
        return None


def _hash_project_text_to_vector(text: str, dims: int = 384) -> list[float]:
    """Deterministic signed feature-hashing embedding into 384-d unit vector."""
    vec = [0.0] * dims
    tokens = [t.lower() for t in text.split() if len(t) > 1]
    if not tokens:
        return vec
    for tok in tokens:
        digest = hashlib.sha256(tok.encode('utf-8')).digest()
        idx = int.from_bytes(digest[:2], 'big') % dims
        sign = 1.0 if (digest[2] & 1) == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


def generate_embedding(text: str) -> tuple[list[float], str]:
    """
    Generate a 384-dimensional embedding vector using:
    1) Sentence Transformers (if enabled & installed)
    2) OpenAI embeddings API (if key configured, sliced/normalized to 384-d)
    3) Deterministic feature-hashed vector fallback
    """
    clean = (text or '').strip()[:8000]
    if not clean:
        return [0.0] * 384, 'empty'

    st_model = _get_sentence_transformer()
    if st_model is not None:
        vec = st_model.encode([clean], normalize_embeddings=True)[0].tolist()
        return [round(float(x), 6) for x in vec[:384]], f'sentence-transformers:{settings.SENTENCE_TRANSFORMER_MODEL}'

    if settings.OPENAI_API_KEY:
        try:
            from openai import OpenAI
            client = OpenAI(api_key=settings.OPENAI_API_KEY, base_url=settings.OPENAI_BASE_URL)
            resp = client.embeddings.create(
                model='text-embedding-3-small',
                input=clean,
                dimensions=384,
            )
            vec = resp.data[0].embedding
            return [round(float(x), 6) for x in vec], 'openai:text-embedding-3-small'
        except Exception as exc:
            logger.warning('OpenAI embedding call failed, falling back to deterministic vector: %s', exc)

    return _hash_project_text_to_vector(clean, 384), 'deterministic-hash-384'


def cosine_similarity_vectors(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


def compute_tfidf_similarity(jd_text: str, resume_text: str) -> float:
    if not (jd_text or '').strip() or not (resume_text or '').strip():
        return 0.0
    try:
        vectorizer = TfidfVectorizer(stop_words='english', ngram_range=(1, 2), max_features=3000)
        matrix = vectorizer.fit_transform([jd_text, resume_text])
        score = float(cosine_similarity(matrix[0:1], matrix[1:2])[0][0])
        return max(0.0, min(1.0, score))
    except ValueError:
        return 0.0
