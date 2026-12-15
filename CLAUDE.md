# CLAUDE.md — Hidden Charges Detector

This file gives Claude Code the full context of this project. Read it before every task.

---

## 1. Project Overview

**Name:** Hidden Charges Detector
**Type:** B.Sc. Computer Science final-semester research project (Mini Project II, University of Mumbai), solo
**Author:** Vardhan Suryawanshi

**Paper title:** *LLM-Based Extraction of Hidden Fees and Effective Cost from Indian Loan and Credit Card Documents: Prompting vs Retrieval-Augmented Generation*

**Problem:** Indian loan agreements and credit card terms (MITC, Key Fact Statements, schedules of charges) hide fees and the real interest cost in long fine print. Borrowers sign without knowing what they will really pay.

**What we build:**
1. A **research pipeline** that extracts 12 fee fields from documents using three methods and compares them.
2. A **multi-page website** (public, user and admin areas) where a user uploads a PDF and gets every charge, its source page, a plain-language cost summary, and can chat with the document.

**Research question:** Which method extracts fee information most accurately and with the fewest hallucinations: rule-based regex, plain LLM prompting, or RAG?

**Hypothesis:** RAG extracts fee clauses more accurately and with fewer hallucinations than plain LLM prompting on long financial documents.

**Build order:** research pipeline (Module 2 experiments) → website → documentation (paper, report, slides) last.

---

## 2. Non-Negotiable Rules

1. **Never invent data, results, metrics or references.** Every number in `results/` must come from code that was actually run.
2. **Never edit ground-truth files** (`data/ground_truth/real_ground_truth.csv`) unless explicitly asked. They are verified by the author. AI-drafted labels go only into `*_DRAFT.csv`.
3. **Never change results by hand.** If a result looks wrong, fix the code and re-run.
4. **Never hardcode or commit secrets.** All keys come from environment variables. `.env` is in `.gitignore`. The Supabase service-role/secret key is used **only** in backend/research code, never in the frontend.
5. **Synthetic data is always labelled as synthetic.** Keep real and synthetic results separate in every table.
6. **Explain code simply.** The author must be able to explain every file in the viva. After writing code, give a short plain-language summary.
7. **Work in small steps.** One feature per task. Pause for the author's ok between steps. Suggest a commit message after each step.
8. **Ask before** deleting files, changing the database schema, or changing the 12-field definition.
9. **Git commits and PRs:** never add a `Co-Authored-By` trailer, a "Generated with Claude Code" line, or any other attribution. The only author is the repository owner.
10. Bank PDFs in `data/raw_real/` are never committed (ignored in `.gitignore`); `data/sources.csv` records where each came from.

---

## 3. Tech Stack (all free)

| Layer | Tool | Hosting |
|---|---|---|
| Research / backend language | Python (3.14 installed; fall back to 3.12 in the venv if a package fails) | - |
| PDF text extraction | PyMuPDF (`fitz`) | - |
| Main LLM | Google Gemini API (Flash model; name from `GEMINI_MODEL`) | Gemini free tier |
| Second LLM (comparison) | Groq API (open model; name from `GROQ_MODEL`) | Groq free tier |
| Local LLM (optional fallback only) | Ollama + Qwen 2.5 7B, only if free API limits block experiments | Author's laptop (RTX 4050) |
| Embeddings (experiments) | sentence-transformers: `all-MiniLM-L6-v2`, `BAAI/bge-small-en-v1.5` | Laptop |
| Embeddings (deployed app) | Gemini embedding API (`output_dimensionality=768`) | Gemini free tier |
| Database + vectors | **Supabase** PostgreSQL + pgvector | Supabase free plan (cloud) — used directly for development. Local Docker stack is optional, not required. |
| Auth | **Supabase Auth**: email/password, Google sign-in, email OTP password reset | Supabase |
| Email | **Brevo** configured as Supabase's custom SMTP (sends OTP / confirmation emails) | Brevo free plan |
| File storage | **Supabase Storage** (uploaded PDFs, demo documents, generated reports) | Supabase |
| DB access (Python) | SQLAlchemy 2.x + `pgvector` + psycopg; `supabase-py` for Storage | - |
| Backend API | FastAPI + Uvicorn | Render free web service |
| Frontend | React + Vite + Tailwind CSS + shadcn/ui + Framer Motion + Recharts + Lucide + React Router + `@supabase/supabase-js` | Vercel free (Hobby) |
| PDF report generation | ReportLab or WeasyPrint (backend) | - |
| Evaluation | pandas, scikit-learn, matplotlib | - |
| Viewing data | Supabase dashboard **Table Editor** (cloud). Optional: pgAdmin connected to the Supabase connection string | - |
| Paper | Overleaf, IEEE conference template | - |

**Free-tier constraints to respect in code:**
- Gemini / Groq free tiers have low rate limits → configurable delay between calls, retry with backoff on HTTP 429, and **cache every LLM response** on disk (`cache/`, key = hash of model + prompt + document).
- Free-tier Gemini data may be used by Google → only public bank documents in research; the UI warns users to upload sample/public documents only.
- **Supabase free projects pause after ~1 week of inactivity** → the author must open the dashboard and resume the project before any demo. Code should show a clear error if the database is unreachable.
- Supabase free database is 500 MB → store chunks and results, never raw PDF bytes in tables (PDFs go to Storage).
- Render free service sleeps after 15 min idle and has a temporary filesystem → never store anything on the server's disk; use Supabase Storage/DB.
- Ollama is never used in the deployed app.

---

## 4. Repository Structure

```
hidden-charges-detector/
├── CLAUDE.md
├── README.md
├── .gitignore                  # .env, cache/, __pycache__, .venv/, node_modules/, data/raw_real/*.pdf
├── .env.example                # every variable name, no values
├── requirements.txt
│
├── supabase/                   # Supabase CLI project (SQL migrations)
│   ├── config.toml
│   ├── migrations/             # SQL migrations = single source of truth for the schema
│   └── seed.sql                # local test data (one admin, one user, demo rows)
│
├── data/
│   ├── raw_real/               # real public bank PDFs (not committed)
│   ├── raw_real_text/          # extracted text, one .json per document (page-wise)
│   ├── synthetic/              # generated agreements, page-wise .json (same schema as raw_real_text)
│   ├── ground_truth/
│   │   ├── real_ground_truth.csv          # verified by the author
│   │   ├── real_ground_truth_DRAFT.csv    # AI-drafted, pending verification
│   │   └── synthetic_ground_truth.csv
│   └── sources.csv             # file name, bank, doc type, URL, download date
│
├── src/                        # research pipeline (shared with backend)
│   ├── config.py               # loads env vars + experiment settings
│   ├── fields.py               # the 12 field definitions + retrieval queries
│   ├── extract_text.py         # PDF -> page-wise text
│   ├── normalize.py            # value normalisation (currency, %, p.m./p.a.)
│   ├── llm_client.py           # Gemini / Groq (/ optional Ollama) wrapper + cache + retry
│   ├── embeddings.py           # local + Gemini embedding wrapper
│   ├── db.py                   # SQLAlchemy engine/session (DATABASE_URL)
│   ├── storage.py              # Supabase Storage helpers
│   ├── generate_synthetic.py
│   ├── baseline_regex.py       # Method 1
│   ├── llm_prompting.py        # Method 2
│   ├── rag_pipeline.py         # Method 3
│   ├── evaluate.py             # metrics + charts
│   └── run_experiments.py      # runs E1–E5 from a config
│
├── results/                    # predictions/*.csv, metrics/*.csv, charts/*.png
├── cache/                      # LLM response cache (git-ignored)
├── notebooks/                  # exploration only, not source of truth
│
├── backend/
│   ├── main.py                 # FastAPI app, CORS, routers
│   ├── auth.py                 # verifies Supabase JWT, loads profile + role, admin guard
│   ├── routes_analyze.py       # upload, analyses, compare, chat, report
│   ├── routes_public.py        # demo documents, experiments, health
│   ├── routes_admin.py         # admin endpoints
│   ├── schemas.py              # Pydantic models
│   └── render.yaml
│
├── frontend/                   # React + Vite app
│   ├── src/
│   │   ├── pages/public/       # Landing, Demo, Research, About, Login, Register,
│   │   │                       # ForgotPassword, VerifyOtp, ResetPassword
│   │   ├── pages/user/         # Dashboard, Upload, Results, AskDocument, Compare,
│   │   │                       # Calculator, History, Profile
│   │   ├── pages/admin/        # AdminDashboard, Users, AllAnalyses, ReviewCorrect,
│   │   │                       # DemoLibrary, ResearchManager, Settings
│   │   ├── components/         # shared UI (cards, charts, layout, sidebar, etc.)
│   │   ├── layouts/            # PublicLayout, UserLayout, AdminLayout
│   │   ├── lib/supabase.js     # supabase-js client (URL + anon/publishable key)
│   │   ├── lib/api.js          # backend API client (VITE_API_URL, sends Supabase token)
│   │   └── context/AuthContext.jsx   # session, profile, role
│   └── vercel.json
│
└── paper/                      # IEEE paper drafts (written last)
```

---

## 5. System Architecture

```
            ┌──────────────────── RESEARCH PIPELINE (laptop) ────────────────────┐
 Real PDFs ─► extract_text ─┐                                                      │
 Synthetic ─────────────────┼─► Method 1: Regex ───────┐                          │
                            ├─► Method 2: Prompting ───┼─► predictions ─► evaluate ─► metrics + charts ─┐
                            └─► Method 3: RAG ─────────┘        ▲                                       │
                                chunk → embed → pgvector → LLM   ground truth (verified by author)       │
            └────────────────────────────────────────────────────────────────────┘                     │
                                                                                                        ▼
 ┌───── USER / ADMIN ─────┐    ┌──── BACKEND (Render) ────┐    ┌────────── SUPABASE ──────────┐
 │ React app on Vercel    │──► │ FastAPI                  │──► │ Postgres + pgvector          │
 │ supabase-js: login,    │    │  verifies Supabase JWT   │    │ Auth (email, Google, OTP)    │
 │ Google, OTP reset      │◄── │  /analyze → RAG pipeline │◄── │ Storage (PDFs, reports)      │
 │ public / user / admin  │    │  /chat, /compare, /admin │    │ Row Level Security           │
 └────────────────────────┘    └──────┬───────────────────┘    └──────────────┬───────────────┘
                                      ▼                                       ▼
                                 Gemini API                         Brevo SMTP (auth emails)
                             (LLM + embeddings)
```

**Development:** we work directly against the Supabase **cloud** project (no Docker needed). Schema changes are SQL migrations in `supabase/migrations/`, applied with `npx supabase db push` (or pasted into the dashboard SQL editor). Running Supabase locally in Docker is optional and NOT set up unless the author asks.

**Analyze flow:** upload PDF (frontend → Supabase Storage `user-uploads`, or via backend) → backend validates (PDF only, max 10 MB, max 40 pages) → PyMuPDF text per page → chunk → Gemini embeddings → `chunks` (pgvector) → for each of 12 fields: field-specific query → top-k chunks → LLM returns JSON `{value, page, quote}` → verify the quote exists in the document text (else `UNVERIFIED`) → normalise → summary + red flags → save to `analyses` / `extracted_fields` → return to frontend.

---

## 6. The 12 Fee Fields

Defined once in `src/fields.py`. Each field has: `key`, `label`, `retrieval_query`, `type` (amount / percent / rate / days / text).

| # | key | Label |
|---|---|---|
| 1 | `annual_fee` | Annual / joining fee |
| 2 | `interest_rate` | Interest rate (monthly and annual) |
| 3 | `processing_fee` | Processing fee |
| 4 | `late_payment_fee` | Late payment fee |
| 5 | `penal_charges` | Penal interest / penal charges |
| 6 | `interest_free_period` | Interest-free period |
| 7 | `foreclosure_charge` | Foreclosure / prepayment charge |
| 8 | `cash_advance_fee` | Cash advance fee |
| 9 | `overlimit_fee` | Over-limit fee |
| 10 | `forex_markup` | Foreign currency markup |
| 11 | `bounce_charge` | Cheque / ECS / NACH bounce charge |
| 12 | `effective_apr` | Effective annual cost (APR) if stated |

If a field is not in the document, the correct answer is `NOT_PRESENT`. Documents listing many card variants are labelled for one `target_variant` (recorded in the ground truth); all methods are asked about that same variant.

---

## 7. The Three Methods

**Method 1 — Regex baseline (`baseline_regex.py`):** keyword lists per field + regex for rupee amounts, percentages and `p.m.` / `p.a.` rates near the keyword. No AI.

**Method 2 — Plain LLM prompting (`llm_prompting.py`):** the whole document (truncated to the model's context limit; truncation logged) with one fixed prompt asking for all 12 fields as strict JSON. Same prompt for every document and model.

**Method 3 — RAG (`rag_pipeline.py`):** chunk (configurable size/overlap) → embed → store in pgvector → per-field retrieval of top-k chunks → LLM answers only from those chunks with value + page + supporting quote.

**LLM output contract (methods 2 and 3):**
```json
{"field": "late_payment_fee", "value": "Rs. 1,300", "page": 4, "quote": "exact sentence from the document"}
```
Temperature 0. Retry up to 3 times on invalid JSON. Never accept a RAG value without a quote.

---

## 8. Datasets

- **Real:** 30 public PDFs from 10 Indian banks (credit card MITC/KFS, loan KFS, schedules of charges), listed in `data/sources.csv`.
- **Real ground truth:** drafted by AI into `real_ground_truth_DRAFT.csv` (value + page + quote, `UNSURE` when unsure, never guessed), then **verified line by line by the author** and copied into `real_ground_truth.csv`. The paper states: labels were AI-assisted and manually verified against the source documents. Check quotes with `python -m src.verify_ground_truth [csv]`.
- **Labelling conventions (real ground truth):**
  1. Slab late fees → record the highest slab (e.g. `Rs. 1,300`).
  2. `annual_fee` → the recurring annual fee; joining fee goes in `notes` when different.
  3. `effective_apr` → filled only where the document itself says "APR" (even if it equals the annual interest rate); otherwise `NOT_PRESENT`.
  4. `penal_charges` → includes "overdue interest" / "overdue finance charges" rates.
  5. Ranges and tiered values → recorded exactly as written, with a note.
  6. Values are copied exactly as extracted, including font substitutes such as `` ` `` for ₹.
- **Synthetic:** 50–100 agreements made by `generate_synthetic.py`; values chosen first, LLM writes the document, a check confirms each value appears (regenerate if not); some fields deliberately `NOT_PRESENT`.

---

## 9. Evaluation

**Normalisation first (`normalize.py`):** strip `Rs.`, `INR`, `₹`, commas, spaces; unify `%`; compare numbers with a small tolerance.

| Metric | Definition |
|---|---|
| Field accuracy | % of fields where normalised prediction = ground truth (including correct `NOT_PRESENT`) |
| Precision | correct extracted values / all values extracted |
| Recall | correct extracted values / all values actually present |
| F1 | harmonic mean of precision and recall |
| Hallucination rate | % of fields with a returned value where ground truth is `NOT_PRESENT`, plus values not found anywhere in the document |
| Latency / cost | seconds and API calls per document |

**Experiments (`run_experiments.py`, config-driven, seed 42):**
- **E1:** Regex vs Prompting vs RAG (main result)
- **E2:** Real vs synthetic documents
- **E3:** RAG chunk size 300 / 600 / 1000 tokens
- **E4 (optional):** `all-MiniLM-L6-v2` vs `bge-small-en-v1.5`
- **E5 (optional):** Gemini vs Groq (add local Ollama only if installed)

Each run saves `results/predictions/<run_id>.csv`, `results/metrics/<run_id>.csv`, and a row in `experiment_results`.

---

## 10. Database Schema (Supabase Postgres)

Written as SQL migrations in `supabase/migrations/`. Enable `vector` and `pgcrypto` extensions. Users live in Supabase's `auth.users`; app data references `auth.users(id)`.

```
profiles(id uuid PK → auth.users.id, full_name, avatar_url, role 'user'|'admin' DEFAULT 'user',
         is_blocked bool DEFAULT false, created_at)
  -- created automatically by a trigger on new auth user

documents(id uuid PK, user_id uuid NULL → auth.users, file_name, storage_path, doc_type,
          bank, page_count, source 'upload'|'demo'|'research', is_public bool, created_at)

chunks(id bigserial PK, document_id → documents, chunk_index, page, text, embedding vector(768))
  -- deployed app (Gemini embeddings). HNSW index, cosine.

research_chunks_gemini(id bigserial PK, dataset 'real'|'synthetic', doc_id text, chunk_size, chunk_index,
                       page, text, embedding vector(768))
  -- research RAG only (E1-E3); exact search per document, RLS on with no policies
research_chunks_minilm / research_chunks_bge (same columns as research_chunks_gemini, embedding vector(384))

analyses(id uuid PK, document_id → documents, user_id → auth.users NULL, method, model,
         target_variant, status 'processing'|'done'|'failed', error, summary_text,
         total_cost_estimate jsonb, red_flags jsonb, created_at)

extracted_fields(id bigserial PK, analysis_id → analyses, field_key, value_raw, value_normalized,
                 page, quote, verified bool,
                 corrected_value NULL, corrected_by → auth.users NULL, corrected_at NULL)

chat_messages(id bigserial PK, analysis_id → analyses, user_id → auth.users,
              role 'user'|'assistant', content, citations jsonb, created_at)

experiment_results(id bigserial PK, run_id, experiment, method, model, embedding_model,
                   chunk_size, dataset 'real'|'synthetic', accuracy, precision, recall, f1,
                   hallucination_rate, avg_latency_s, config jsonb, created_at)

app_settings(key text PK, value jsonb, updated_by, updated_at)
  -- e.g. active_llm, max_upload_mb, max_pages, maintenance_mode

admin_audit_log(id bigserial PK, admin_id → auth.users, action, target_type, target_id,
                details jsonb, created_at)
```

**Row Level Security (RLS) on every table:**
- Users: read/write only their own `documents`, `analyses`, `extracted_fields`, `chat_messages`, own `profiles` row (cannot change their own `role` or `is_blocked`).
- Admins (`profiles.role = 'admin'`, via a `is_admin()` SQL function): read everything, update roles, block users, correct fields, manage demo documents and settings.
- Public: read `documents` where `source = 'demo' AND is_public`, and `experiment_results`.
- The backend uses the service-role/secret key and must still check ownership and role itself.

**Storage buckets:** `user-uploads` (private, path `<user_id>/<document_id>.pdf`), `demo-documents` (public read, admin write), `reports` (private).

**First admin:** created by running an SQL update on `profiles.role` for the author's account (documented in README; never hardcoded).

---

## 11. Authentication (Supabase Auth)

- **Frontend handles auth with `supabase-js`:** sign up / log in with email + password, "Continue with Google" (`signInWithOAuth`), log out, session refresh.
- **Forgot password with 6-digit OTP:**
  1. `resetPasswordForEmail(email)` — Supabase sends the email through **Brevo SMTP**; the "Reset password" email template shows the code `{{ .Token }}`.
  2. User enters the code → `verifyOtp({ email, token, type: 'recovery' })`.
  3. User sets a new password → `updateUser({ password })`.
  - UI always says: *"If this email is registered, a code has been sent."*
- **Backend (FastAPI):** every protected request sends `Authorization: Bearer <supabase access token>`. `backend/auth.py` verifies the token (Supabase JWKS / JWT secret), loads the user's `profiles` row, rejects blocked users, and provides `require_user` and `require_admin` dependencies.
- **Google:** enabled in Supabase Auth providers with a Google Cloud OAuth client; redirect URLs = Vercel URL + `http://localhost:5173`.
- **Brevo:** Supabase → Auth → SMTP settings: host `smtp-relay.brevo.com`, port 587, Brevo SMTP login and SMTP key, verified sender email.

---

## 12. API Endpoints (FastAPI)

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | Health check (wakes Render) |
| GET | `/demo-documents` | public | Sample documents for the Demo page |
| POST | `/demo/{document_id}/analyze` | public (rate-limited) | Analyze a demo document (cached result) |
| GET | `/experiments` | public | Research metrics for the Research page |
| POST | `/analyze` | user | Upload PDF → full analysis |
| GET | `/analyses` | user | Own history (search, pagination) |
| GET | `/analyses/{id}` | user (own) | One analysis with fields |
| DELETE | `/analyses/{id}` | user (own) | Delete own analysis + file |
| POST | `/compare` | user | Compare two own analyses |
| POST | `/analyses/{id}/chat` | user (own) | Ask the Document (RAG Q&A with page citations) |
| GET | `/analyses/{id}/chat` | user (own) | Chat history |
| GET | `/analyses/{id}/report` | user (own) | Download one-page PDF report |
| POST | `/analyses/{id}/calculate` | user (own) | Cost calculator scenarios |
| GET | `/admin/stats` | admin | Totals, analyses per day, top red flags, API usage |
| GET | `/admin/users` | admin | List / search users |
| PATCH | `/admin/users/{id}` | admin | Change role, block / unblock |
| GET | `/admin/analyses` | admin | All analyses, filter failed / unverified |
| PATCH | `/admin/fields/{id}` | admin | Correct an extracted value (Review & Correct) |
| GET/POST/DELETE | `/admin/demo-documents` | admin | Manage demo library |
| POST | `/admin/experiments/import` | admin | Load results/metrics CSVs into `experiment_results` |
| GET/PATCH | `/admin/settings` | admin | App settings (active model, limits, maintenance) |

Every admin action writes a row to `admin_audit_log`. Errors return `{"detail": "..."}`. CORS allows only `FRONTEND_URL` and `http://localhost:5173`.

---

## 13. Frontend (React)

**Design direction:** polished modern fintech look (inspired by Groww / CRED, lighter). Light theme + dark mode toggle, one accent colour (deep teal or indigo), neutral greys, generous white space, rounded-2xl cards, soft shadows, Inter font, smooth Framer Motion transitions and skeleton loaders, fully mobile responsive, accessible contrast, toast notifications, empty states with helpful text. Public pages use a top navbar; user and admin areas use a sidebar layout (admin sidebar visually distinct). Route guards: user pages need login; admin pages need `role = 'admin'`.

**Public pages**
1. **Landing** — hero ("Know what your loan really costs"), how it works in 3 steps, live research stats, CTA.
2. **Demo** — try sample bank documents without signing up.
3. **Research** — charts (Recharts) of E1–E5 from `/experiments`: accuracy, F1, hallucination by method; plain-language findings.
4. **About / How it works** — the 3 methods explained simply.
5. **Login / Register / Forgot password → Verify OTP → Reset password** — with "Continue with Google".

**User pages**
6. **Dashboard** — recent analyses, total charges found, quick upload.
7. **Upload & Analyze** — drag-and-drop, privacy notice, animated progress steps (Reading → Finding clauses → Extracting → Checking), note that the server may take a minute to wake.
8. **Results** — total-cost summary card, 12 charge cards (value, page badge, verified tick), red-flag badges, tap a card to see the exact source quote.
9. **Ask the Document** — chat about one document; answers cite page numbers.
10. **Compare** — two analyses side by side, cheaper option highlighted.
11. **Cost Calculator** — scenarios (late by N months, early closure, cash withdrawal) using extracted charges.
12. **History** — search, filter, delete.
13. **Download Report** — one-page PDF summary (button on Results).
14. **Profile & Settings** — name, avatar, password, dark mode, delete account.

**Admin pages**
15. **Admin Dashboard** — total users, analyses per day, top red flags, API usage vs free-tier limits.
16. **User Management** — list, search, block/unblock, change role.
17. **All Analyses** — view any analysis; filter failed / unverified.
18. **Review & Correct** — compare AI values with the document text and correct them (human-in-the-loop).
19. **Demo Document Library** — upload/remove demo documents.
20. **Research Results Manager** — import experiment results so the Research page updates.
21. **System Settings** — active LLM (Gemini / Groq), upload limits, maintenance mode.

**Priority:** must-have = 1, 3, 5, 6, 7, 8, 10, 12, 14, 15, 16, 17. Then 9 and 18 (biggest wow), then 2, 4, 11, 13, 19, 20, 21.

---

## 14. Environment Variables

`.env.example` (backend / research):
```
# Supabase (values from the dashboard: Project Settings → API / Connect)
SUPABASE_URL=
SUPABASE_ANON_KEY=            # publishable key
SUPABASE_SERVICE_ROLE_KEY=    # secret key — backend/research only
SUPABASE_JWT_SECRET=          # only if verifying with the legacy JWT secret
DATABASE_URL=                 # Supabase Postgres connection string (dashboard → Connect)

GEMINI_API_KEY=
GEMINI_MODEL=
GEMINI_EMBED_MODEL=
GROQ_API_KEY=
GROQ_MODEL=
OLLAMA_MODEL=qwen2.5:7b       # optional, only if Ollama is installed
LLM_DELAY_SECONDS=4

FRONTEND_URL=
APP_ENV=local                 # local | production
```
Frontend (`frontend/.env.example`):
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=
```
Brevo SMTP credentials and Google OAuth client secret are entered in the **Supabase dashboard**, not in code.

---

## 15. Commands

```bash
# Python environment (Windows)
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

# Supabase CLI (no Docker needed for these)
npx supabase init                 # once, creates supabase/ folder
npx supabase migration new <name> # create a migration file

# Push schema to the cloud project
npx supabase link --project-ref <ref>
npx supabase db push

# Research pipeline
python -m src.extract_text
python -m src.generate_synthetic --n 60
python -m src.run_experiments --experiment E1
python -m src.evaluate --run-id <run_id>

# Backend
uvicorn backend.main:app --reload --port 8000

# Frontend
cd frontend && npm install && npm run dev
```

**Viewing data:** Supabase dashboard → Table Editor. Optional local Docker stack (only if the author asks later): `npx supabase start` gives Studio at `http://localhost:54323` and Postgres at `127.0.0.1:54322`.

---

## 16. Deployment

- **Supabase (cloud):** create project (Mumbai region) → `supabase link` → `supabase db push` → create Storage buckets → enable Google provider → set Brevo SMTP → edit the "Reset password" email template to show `{{ .Token }}` → set Site URL / redirect URLs to the Vercel domain.
- **Render (backend):** web service from GitHub; build `pip install -r requirements.txt`; start `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`; add env vars. Keep it light: **no sentence-transformers / torch / Ollama in production**, use Gemini embeddings.
- **Vercel (frontend):** root directory `frontend`, framework Vite, `VITE_*` env vars, SPA rewrite in `vercel.json`.
- **Before any demo:** open the Supabase dashboard (resume if paused) and open the backend `/health` URL to wake Render.

---

## 17. Coding Conventions

- Python: type hints, small functions, plain-English docstrings, `logging` in backend code.
- One source of truth: fields in `src/fields.py`, settings in `src/config.py`, schema in `supabase/migrations/`.
- Research code and backend share `src/` — no duplicated pipeline logic in `backend/`.
- Experiments are reproducible from their config (seed 42).
- Frontend: functional components, hooks, Tailwind utilities, reusable components, layouts per area, route guards.
- Commit messages: `feat:`, `fix:`, `exp:`, `data:`, `docs:`, `refactor:`.

---

## 18. Progress Checklist

**Setup**
- [x] Repo skeleton, CLAUDE.md, `.gitignore`
- [x] 30 real PDFs + `sources.csv` + answer-key template
- [x] `.venv` + requirements, `.env`
- [x] Supabase cloud project created (Mumbai); keys in `.env`
- [ ] (Optional, later) local Supabase via Docker

**Research (Module 2)**
- [x] `config.py`, `fields.py`, text extraction
- [x] Draft answer key → verified by author
- [ ] Synthetic documents + ground truth
- [ ] Method 1: Regex · Method 2: Prompting · Method 3: RAG with pgvector
- [ ] Evaluation + E1–E3 (E4, E5 optional)

**Website**
- [ ] Supabase migrations (schema, RLS, triggers, buckets) + seed
- [ ] Auth: email, Google, OTP reset via Brevo
- [ ] Backend: analyze, history, compare, chat, report, admin endpoints
- [ ] Frontend: public → user → admin pages
- [ ] Deployed: Supabase + Render + Vercel

**Documentation (last)**
- [ ] README with live links and results
- [ ] IEEE paper, report, presentation
