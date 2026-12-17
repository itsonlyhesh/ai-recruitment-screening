# RecruitAI — Enterprise AI Recruitment Screening Platform

RecruitAI is an end-to-end, multi-tenant AI recruitment screening SaaS platform built with **React + Vite + Tailwind CSS** on the frontend and **Django REST Framework + PostgreSQL (`pgvector`) + Celery + Redis** on the backend.

---

## Features

- **Authentication & Multi-Tenant Organization Isolation:** JWT registration, login, token refresh & blacklisting, forgot/reset password, profile management, and organization-scoped permissions.
- **Job Description (JD) Intelligence:** Upload JD files (`.pdf`, `.doc`, `.docx`, `.txt`, `.rtf`, `.html`) or paste JD text, extract structured requirements (`POST /api/v1/jobs/extract/`), and edit required/preferred skills, experience range, education, and certifications before screening.
- **Batch & ZIP Resume Ingestion (100–500 Resumes):** Drag-and-drop up to 500 resumes or `.zip` archives with magic-byte MIME validation, ZIP-bomb & path-traversal protection, SHA-256 duplicate detection, private storage (local private disk or AWS S3 with expiring signed download links), and chunked upload progress.
- **Multi-Format Extraction & OCR:** Extracts text from PDF (`PyMuPDF`), DOCX (`python-docx`), DOC/XLS/PPT (LibreOffice headless conversion + fallback), XLSX (`openpyxl`), CSV, PPTX (`python-pptx`), HTML (`BeautifulSoup`), RTF (`striprtf`), TXT, and scanned PDFs / images (`pytesseract` + Pillow OCR).
- **Hybrid Fair-Recruitment AI/NLP Matching:**
  - Deterministic weighted scoring across **Required Technical Skills (40%)**, **Relevant Experience (25%)**, **Education (10%)**, **Preferred Skills (15%)**, and **Certifications (10%)** (configurable per organization/session).
  - Distinguishes work-experience skill evidence from project-only exposure, preserves resume evidence snippets, and marks absent fields as `Unknown` (never invented).
  - Combines rule-based ontology matching, scikit-learn TF-IDF cosine similarity, and 384-d embeddings (`SentenceTransformer`, OpenAI `text-embedding-3-small`, or deterministic feature-hash fallback) with prompt-injection sanitization and protected-attribute stripping.
  - Optional OpenAI-compatible qualitative analysis when `OPENAI_API_KEY` is configured (LLMs never invent numerical scores).
- **Asynchronous Celery + Redis Processing:** Live batch progress (`Total Uploaded`, `Processed`, `Processing`, `Failed`, `Duplicates`, `Remaining`, `Completion %`), idempotent task execution, and `ProcessingLog` audit trails.
- **Reports, Comparison & Analytics:** Interactive Recharts dashboards, side-by-side candidate comparison matrix, recruiter review notes, and real database-backed **PDF** (`reportlab`), **Excel `.xlsx`** (`openpyxl`), **CSV**, and individual candidate evaluation PDF exports.

---

## Technology Stack

- **Frontend:** React.js, Vite, Tailwind CSS, React Router, Axios, Recharts, React Dropzone, React Hot Toast, JSZip, Lucide Icons, Vitest + React Testing Library
- **Backend:** Python 3.12, Django 5.1, Django REST Framework, SimpleJWT, `drf-spectacular` (OpenAPI/Swagger), Celery, Redis
- **Database:** PostgreSQL 16 + `pgvector` (with SQLite fallback for local development without Postgres)
- **Document Processing & OCR:** PyMuPDF (`fitz`), `python-docx`, `python-pptx`, `openpyxl`, `pandas`, `striprtf`, `beautifulsoup4`, `Pillow`, `pytesseract`, LibreOffice
- **AI / NLP:** `scikit-learn` (TF-IDF + cosine similarity), `numpy`, `spacy`, `openai` (compatible API), optional `sentence-transformers`
- **Storage & Deployment:** Private local storage / AWS S3 (`boto3` + `django-storages`), Docker, Docker Compose, Nginx, Vercel, Render

---

## Architecture

```text
React + Vite SPA (Axios + JWT + Recharts + Dropzone)
        │  HTTPS / REST (/api/v1/)
        ▼
Django REST Framework API (Auth, Org Isolation, Validation, OpenAPI Docs)
        ├──► Private Storage (Local private_media/ or AWS S3 + Signed URLs)
        ├──► PostgreSQL + pgvector (Users, Orgs, JDs, Resumes, Candidates, Scores, Audit)
        └──► Redis Broker ──► Celery Worker Pool
                                  ├── Document Extraction & OCR
                                  ├── Prompt-Injection & Fair-Recruitment Sanitization
                                  └── Hybrid AI/NLP Scoring & Ranking
```

---

## Folder Structure

```text
ai-recruitment-screening/
├── .env.example                 # Root reference environment template
├── .gitignore                   # Excludes .env, venv, node_modules, builds, sqlite, media
├── docker-compose.yml           # Postgres (pgvector), Redis, Django API, Celery worker, Nginx
├── render.yaml                  # Render Blueprint deployment configuration
├── README.md
├── frontend/                    # React + Vite + Tailwind CSS application
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── vercel.json
│   ├── .env.example
│   ├── package.json
│   └── src/
└── backend/                     # Django REST Framework + Celery + AI/NLP backend
    ├── Dockerfile
    ├── .env.example
    ├── requirements.txt
    ├── requirements-ml.txt      # Optional heavy SentenceTransformers + PyTorch worker deps
    ├── pytest.ini
    ├── manage.py
    ├── config/
    ├── apps/
    │   ├── accounts/
    │   ├── ai_engine/
    │   ├── audit/
    │   ├── candidates/
    │   ├── common/
    │   ├── document_processing/
    │   ├── jobs/
    │   ├── organizations/
    │   ├── reports/
    │   ├── resumes/
    │   └── screenings/
    └── tests/
        ├── test_api_and_pipeline.py
        └── test_batch_benchmark.py   # 100, 250, 500 synthetic resume benchmarks
```

---

## Prerequisites

- **Node.js** v20+ & **npm**
- **Python** 3.12+
- **Optional for full distributed stack / OCR:** Docker & Docker Compose, PostgreSQL 16 + `pgvector`, Redis, Tesseract OCR, LibreOffice

---

## Environment Variable Setup

Copy the example templates before starting locally (never commit `.env` files):

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

Key variables in `backend/.env`:
- `DJANGO_SECRET_KEY`: Strong random secret key (required when `DJANGO_DEBUG=false`).
- `DATABASE_URL`: PostgreSQL connection string (`postgresql://user:pass@host:5432/db`). Leave unset locally to use the built-in SQLite fallback.
- `USE_PGVECTOR`: `true` on PostgreSQL with `pgvector`, `false` on SQLite.
- `CELERY_BROKER_URL` / `CELERY_RESULT_BACKEND`: Redis URLs (`redis://localhost:6379/0`).
- `CELERY_TASK_ALWAYS_EAGER`: `false` when running a dedicated Celery + Redis worker; `true` for single-process local runs without Redis.
- `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`: Optional OpenAI-compatible credentials.
- `STORAGE_BACKEND`: `local` (private disk) or `s3` (with `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_STORAGE_BUCKET_NAME`, `AWS_S3_REGION_NAME`).

---

## Installation & Local Startup

### 1. Backend Setup & Startup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py check
python manage.py migrate
python manage.py seed_demo_data   # Optional: creates synthetic demo org & 4 resumes
python manage.py runserver 127.0.0.1:8000
```

### 2. Celery & Redis Setup (Async Worker)

Start Redis, set `CELERY_TASK_ALWAYS_EAGER=false` and `USE_CELERY_WORKER=true` in `backend/.env`, then launch the Celery worker in a separate terminal:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
celery -A config worker --loglevel=info --concurrency=4
```

### 3. Frontend Setup & Startup

```powershell
cd frontend
npm install
npm run dev
```

### Local URLs
- **Frontend App:** `http://127.0.0.1:5173`
- **Backend API:** `http://127.0.0.1:8000/api/v1/`
- **Swagger / OpenAPI Docs:** `http://127.0.0.1:8000/api/v1/docs/`
- **Django Admin:** `http://127.0.0.1:8000/admin/`
- **Health Check:** `http://127.0.0.1:8000/api/v1/health/`

---

## Database Configuration

- **Production / Docker (PostgreSQL + `pgvector`):** Uses `pgvector/pgvector:pg16` with `DATABASE_URL` configured. Enable `USE_PGVECTOR=true` for 384-d semantic embedding vectors.
- **Local Zero-Dependency Fallback:** When `DATABASE_URL` is omitted, Django defaults to `backend/db.sqlite3` so migrations, API endpoints, and tests run cleanly out of the box.

---

## AI API Configuration

- Set `OPENAI_API_KEY` (and optionally `OPENAI_BASE_URL` / `OPENAI_MODEL`) in `backend/.env` to enable OpenAI qualitative candidate explanations and `text-embedding-3-small` embeddings.
- Set `ENABLE_LOCAL_TRANSFORMERS=true` (with `pip install -r requirements-ml.txt`) to run local HuggingFace `SentenceTransformer` embeddings.
- When `OPENAI_API_KEY` is omitted, `GET /api/v1/health/` reports `"ai_provider_configured": false`, and the engine runs its deterministic rule-based + TF-IDF + 384-d vector scoring pipeline without inventing LLM outputs.

---

## Running Automated Tests

```powershell
# Backend tests (auth, org isolation, extraction, ZIP security, reports, 100/250/500-resume benchmarks)
cd backend
.\.venv\Scripts\pytest.exe -s

# Frontend tests & production build
cd frontend
npm test
npm run build
```

---

## Docker & Cloud Deployment

### Full Stack via Docker Compose (PostgreSQL + pgvector + Redis + Celery + Nginx)
```powershell
docker compose up --build
```

### Cloud Deployment Targets
- **Frontend (Vercel):** Deploy `frontend/`, set `VITE_API_BASE_URL=https://<your-backend-domain>/api/v1`, uses [frontend/vercel.json](frontend/vercel.json) SPA rewrites.
- **Backend & Worker (Render / AWS ECS):** Deploy using [render.yaml](render.yaml) or [backend/Dockerfile](backend/Dockerfile), attach Managed PostgreSQL (`pgvector` enabled) and Managed Redis, set `DJANGO_DEBUG=false`, a strong `DJANGO_SECRET_KEY`, and `STORAGE_BACKEND=s3` with private S3 credentials.
