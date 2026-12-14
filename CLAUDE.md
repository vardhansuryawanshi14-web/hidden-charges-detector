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
2. A **website** where a user uploads a PDF and gets every charge, its source page and a plain-language "what you really pay" summary.

**Research question:** Which method extracts fee information most accurately and with the fewest hallucinations: rule-based regex, plain LLM prompting, or RAG?

**Hypothesis:** RAG extracts fee clauses more accurately and with fewer hallucinations than plain LLM prompting on long financial documents.

---

## 2. Non-Negotiable Rules (Research Integrity)

1. **Never invent data, results, metrics or references.** Every number in `results/` must come from code that was actually run.
2. **Never edit ground-truth files** (`data/ground_truth/*.csv`) unless explicitly asked. They are hand-labelled by the author.
3. **Never change results by hand.** If a result looks wrong, fix the code and re-run.
4. **Never hardcode or commit secrets.** All keys come from environment variables. `.env` is in `.gitignore`.
5. **Synthetic data is always labelled as synthetic.** Keep real and synthetic results separate in every table.
6. **Explain code simply.** The author must be able to explain every file in the viva. After writing code, give a short plain-language summary of what it does.
7. **Work in small steps.** One feature per task. Suggest a git commit message after each completed step.
8. **Ask before** deleting files, changing the database schema, or changing the 12-field definition.
9. **Git commits and PRs:** never add a `Co-Authored-By` trailer, a "Generated with Claude Code" line, or any other attribution. The only author is the repository owner (from `git config user.name` / `user.email`).

---

## 3. Tech Stack (all free)

| Layer | Tool | Hosting |
|---|---|---|
| Research / backend language | Python 3.14 | - |
| PDF text extraction | PyMuPDF (`fitz`) | - |
| Main LLM | Google Gemini API (Flash model; name from `GEMINI_MODEL`) | Gemini free tier |
| Second LLM (comparison) | Groq API (open model; name from `GROQ_MODEL`) | Groq free tier |
| Local LLM (optional fallback only) | Ollama + Qwen 2.5 7B, only if free API limits block experiments | Author's laptop (RTX 4050) |
| Embeddings (experiments) | sentence-transformers: `all-MiniLM-L6-v2`, `BAAI/bge-small-en-v1.5` | Laptop |
| Embeddings (deployed app) | Gemini embedding API (`output_dimensionality=768`) | Gemini free tier |
| Database + vector store | PostgreSQL + pgvector | Neon free plan |
| ORM / DB access | SQLAlchemy 2.x + `pgvector` Python package + psycopg | - |
| Backend API | FastAPI + Uvicorn | Render free web service |
| Auth | Google Sign-In (ID token) + email/password (bcrypt) + JWT | - |
| Password-reset email | Brevo transactional email API | Brevo free plan |
| Frontend | React + Vite + Tailwind CSS + shadcn/ui + Framer Motion + Recharts + Lucide icons | Vercel free (Hobby) |
| Evaluation | pandas, scikit-learn, matplotlib | - |
| Paper | Overleaf, IEEE conference template | - |

**Free-tier constraints to respect in code:**
- Gemini / Groq free tiers have low rate limits → add a configurable delay between calls, retry with backoff on HTTP 429, and **cache every LLM response** on disk (`cache/`, keyed by hash of model + prompt + document).
- Free-tier Gemini data may be used by Google → only public bank documents are processed in research; the UI warns users to upload sample/public documents only.
- Render free service sleeps after 15 min idle and has a temporary filesystem → never store anything on the server's disk; everything persistent goes to Neon.
- Do **not** use Render Postgres (free DBs expire after 30 days). Use Neon.
- Ollama is never used in the deployed app.

---

## 4. Repository Structure

```
hidden-charges-detector/
├── CLAUDE.md
├── README.md
├── .gitignore                  # .env, cache/, __pycache__, node_modules, data/raw_real/*.pdf (optional)
├── .env.example                # every variable name, no values
├── requirements.txt
│
├── data/
│   ├── raw_real/               # real public bank PDFs
│   ├── raw_real_text/          # extracted text, one .json per document (page-wise)
│   ├── synthetic/              # generated agreements (.txt)
│   ├── ground_truth/
│   │   ├── real_ground_truth.csv
│   │   └── synthetic_ground_truth.csv
│   └── sources.csv             # file name, bank, doc type, URL, download date
│
├── src/                        # research pipeline (shared with backend)
│   ├── config.py               # loads env vars + experiment settings
│   ├── fields.py               # the 12 field definitions + retrieval queries
│   ├── extract_text.py         # PDF -> page-wise text
│   ├── normalize.py            # value normalisation (currency, %, p.m./p.a.)
│   ├── llm_client.py           # Gemini / Groq / Ollama wrapper + cache + retry
│   ├── embeddings.py           # local + Gemini embedding wrapper
│   ├── db.py                   # SQLAlchemy engine, session, models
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
│   ├── auth.py                 # Google sign-in, register/login, JWT, OTP reset
│   ├── email_service.py        # Brevo API calls
│   ├── routes_analyze.py       # upload + analysis endpoints
│   ├── routes_experiments.py   # serves research results to the frontend
│   ├── schemas.py              # Pydantic models
│   └── render.yaml
│
├── frontend/                   # React + Vite app
│   ├── src/
│   │   ├── pages/              # Landing, Login, Register, ForgotPassword, ResetPassword,
│   │   │                       # Dashboard, Upload, Results, Compare, History, Research
│   │   ├── components/
│   │   ├── lib/api.js          # API client, reads VITE_API_URL
│   │   └── context/AuthContext.jsx
│   └── vercel.json
│
└── paper/                      # IEEE paper drafts, figures exported from results/
```

---

## 5. System Architecture

```
                ┌─────────────────────────── RESEARCH PIPELINE (laptop) ───────────────────────────┐
                │                                                                                  │
 Real PDFs ──► extract_text ──┐                                                                    │
 Synthetic docs ──────────────┼──► Method 1: Regex baseline ──────┐                               │
                              ├──► Method 2: Plain LLM prompting ─┼──► predictions ──► evaluate ──► metrics + charts
                              └──► Method 3: RAG ─────────────────┘        ▲                       │      │
                                     chunk → embed → pgvector → retrieve   │                       │      │
                                     → LLM                         ground truth (hand-labelled)    │      │
                └──────────────────────────────────────────────────────────────────────────────────┘      │
                                                                                                           ▼
 ┌──────────── USER ────────────┐     ┌──────── BACKEND (Render) ────────┐     ┌──── Neon Postgres ────┐
 │ React app on Vercel           │ ──► │ FastAPI                          │ ──► │ users, otps           │
 │ Login / Google sign-in        │     │  auth (JWT, Google, bcrypt)      │     │ documents, chunks     │
 │ Upload PDF → Results          │ ◄── │  /analyze → RAG pipeline         │ ◄── │ (pgvector)            │
 │ History, Compare, Research    │     │  /experiments → research metrics │     │ analyses, fields      │
 └───────────────────────────────┘     └───────┬──────────────┬───────────┘     │ experiment_results    │
                                               │              │                 └───────────────────────┘
                                               ▼              ▼
                                         Gemini API      Brevo API
                                     (LLM + embeddings)  (OTP emails)
```

**Analyze flow (deployed):** upload PDF → validate (PDF only, max 10 MB, max 40 pages) → PyMuPDF text per page → chunk → Gemini embeddings → store in `chunks` (pgvector) → for each of 12 fields: field-specific query → top-k similar chunks → LLM returns JSON `{value, page, quote}` → verify the quote actually exists in the document text (else mark `UNVERIFIED`) → normalise → compute summary + red flags → save to `analyses` / `extracted_fields` → return to frontend.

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

If a field is not in the document, the correct answer is the string `NOT_PRESENT`. This is essential for measuring hallucination.

---

## 7. The Three Methods

**Method 1 — Regex baseline (`baseline_regex.py`):** keyword lists per field + regex for rupee amounts, percentages and `p.m.` / `p.a.` rates within a window around the keyword. No AI.

**Method 2 — Plain LLM prompting (`llm_prompting.py`):** the whole document (truncated to the model's context limit; truncation is logged) is sent with one fixed prompt asking for all 12 fields as strict JSON. Same prompt for every document and model.

**Method 3 — RAG (`rag_pipeline.py`):** chunk (configurable size/overlap) → embed → store in pgvector → per-field retrieval of top-k chunks → LLM answers only from those chunks with value + page + supporting quote.

**LLM output contract (methods 2 and 3):**
```json
{"field": "late_payment_fee", "value": "Rs. 1,300", "page": 4, "quote": "exact sentence from the document"}
```
Use temperature 0. Retry up to 3 times on invalid JSON. Never accept a value without a quote in the RAG method.

---

## 8. Datasets

- **Real:** 30–40 public PDFs (credit card MITC, loan Key Fact Statements, sample agreements, schedules of charges) from Indian bank / NBFC websites. Every file is listed in `data/sources.csv` with its URL and download date.
- **Real ground truth:** hand-labelled by the author in `real_ground_truth.csv` (12 fields + page for each).
- **Synthetic:** 50–100 agreements made by `generate_synthetic.py`. Values are chosen first, then the LLM writes the document; a check confirms each value appears in the text (regenerate if not). Some fields are deliberately left out (`NOT_PRESENT`).
- Columns of both ground-truth files: `doc_id, doc_type, source(real|synthetic), <field>, <field>_page …`

---

## 9. Evaluation

**Normalisation first (`normalize.py`):** strip `Rs.`, `INR`, `₹`, commas, spaces; unify `%`; convert `p.m.` ↔ `p.a.` only where the document states both; compare numbers with a small tolerance.

| Metric | Definition |
|---|---|
| Field accuracy | % of fields where normalised prediction = ground truth (including correct `NOT_PRESENT`) |
| Precision | correct extracted values / all values extracted (excluding `NOT_PRESENT` predictions) |
| Recall | correct extracted values / all values actually present |
| F1 | harmonic mean of precision and recall |
| Hallucination rate | % of fields where ground truth is `NOT_PRESENT` but a value was returned, **plus** values not found anywhere in the document text |
| Latency / cost | seconds per document, API calls per document |

Report overall, per field, and separately for real vs synthetic.

**Experiments (`run_experiments.py`, config-driven):**
- **E1:** Regex vs Prompting vs RAG (main result)
- **E2:** Real vs synthetic documents
- **E3:** RAG chunk size 300 / 600 / 1000 tokens
- **E4 (optional):** `all-MiniLM-L6-v2` vs `bge-small-en-v1.5`
- **E5 (optional):** Gemini vs Groq (add local Ollama only if installed)

Each run saves `results/predictions/<run_id>.csv` and `results/metrics/<run_id>.csv`, and a row in `experiment_results` with the full config as JSON.

---

## 10. Database Schema (Neon Postgres)

Run `CREATE EXTENSION IF NOT EXISTS vector;` once.

```
users(id PK, name, email UNIQUE, password_hash NULL, google_id NULL UNIQUE,
      auth_provider 'email'|'google', created_at)

password_reset_otps(id PK, user_id FK, otp_hash, expires_at, attempts INT DEFAULT 0,
                    used BOOL DEFAULT false, created_at)

documents(id PK, user_id FK NULL, file_name, doc_type, page_count, source 'upload'|'research',
          created_at)

chunks(id PK, document_id FK, chunk_index, page, text, embedding vector(768))
  -- deployed app (Gemini embeddings, 768 dims). HNSW index on embedding (cosine).

research_chunks_minilm / research_chunks_bge (same columns, embedding vector(384))
  -- one table per local embedding model used in experiments

analyses(id PK, document_id FK, user_id FK NULL, method, model, summary_text,
         red_flags JSONB, created_at)

extracted_fields(id PK, analysis_id FK, field_key, value_raw, value_normalized, page,
                 quote, verified BOOL)

experiment_results(id PK, run_id, experiment, method, model, embedding_model, chunk_size,
                   dataset 'real'|'synthetic', accuracy, precision, recall, f1,
                   hallucination_rate, avg_latency_s, config JSONB, created_at)
```

Users may only read their own `documents` / `analyses` (check `user_id` on every query).

---

## 11. Authentication

- **Email + password:** bcrypt hash (`passlib[bcrypt]` or `bcrypt`). Minimum 8 characters.
- **Google Sign-In:** frontend uses Google Identity Services (`@react-oauth/google`) to get an ID token → `POST /auth/google` → backend verifies with `google.oauth2.id_token.verify_oauth2_token` against `GOOGLE_CLIENT_ID` → find or create user → return JWT.
- **JWT:** HS256, signed with `JWT_SECRET`, expiry 24 h, sent as `Authorization: Bearer <token>`.
- **Forgot password (Brevo):**
  1. `POST /auth/forgot-password {email}` → if the user exists, create a 6-digit OTP (`secrets` module), store **only its hash**, expiry 10 min, send via Brevo. Always respond: *"If this email is registered, a code has been sent."*
  2. `POST /auth/verify-otp {email, otp}` → max 5 attempts, then the OTP is invalid; returns a short-lived reset token.
  3. `POST /auth/reset-password {reset_token, new_password}` → update hash, mark OTP used.
  - Limit to 3 OTP requests per email per 15 minutes.
- Google-only users who use "forgot password" get an email telling them to sign in with Google.
- Brevo call: `POST https://api.brevo.com/v3/smtp/email` with header `api-key: BREVO_API_KEY`, sender from `BREVO_SENDER_EMAIL` / `BREVO_SENDER_NAME`.

---

## 12. API Endpoints (FastAPI)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | no | Health check (used to wake Render) |
| POST | `/auth/register` | no | Email sign-up |
| POST | `/auth/login` | no | Email login → JWT |
| POST | `/auth/google` | no | Google ID token → JWT |
| POST | `/auth/forgot-password` | no | Send OTP via Brevo |
| POST | `/auth/verify-otp` | no | Verify OTP → reset token |
| POST | `/auth/reset-password` | no | Set new password |
| GET | `/auth/me` | yes | Current user |
| POST | `/analyze` | yes | Upload PDF → full analysis |
| GET | `/analyses` | yes | User's history |
| GET | `/analyses/{id}` | yes | One analysis (own only) |
| DELETE | `/analyses/{id}` | yes | Delete own analysis |
| POST | `/compare` | yes | Compare two analyses |
| GET | `/experiments` | no | Research metrics for the Research page |
| GET | `/demo-documents` | no | List of sample public documents to try |

Errors return `{"detail": "..."}` with proper status codes. CORS allows only `FRONTEND_URL` (and `http://localhost:5173` in development).

---

## 13. Frontend (React)

**Design direction:** clean, modern fintech look. Light theme (optional dark mode), one accent colour (deep teal or indigo), neutral greys, generous white space, rounded-2xl cards, soft shadows, Inter font, subtle Framer Motion transitions, fully mobile responsive, accessible contrast. No clutter.

**Pages:**
1. **Landing:** hero ("Know what your loan really costs"), how it works in 3 steps, live research stats, call to action.
2. **Login / Register:** email + password and "Continue with Google".
3. **Forgot password → Verify OTP → Reset password.**
4. **Dashboard:** recent analyses, quick upload.
5. **Upload:** drag-and-drop PDF, privacy notice ("upload only sample or public documents"), animated progress steps (Reading → Finding clauses → Extracting → Checking). Explain that the first request may take up to a minute while the server wakes.
6. **Results:** total-cost summary card, 12 charge cards (value, page badge, verified tick), red-flag badges, click a card to see the exact source quote.
7. **Compare:** two analyses side by side, cheaper option highlighted.
8. **History:** list of past analyses with delete.
9. **Research:** charts (Recharts) of E1–E5 from `/experiments`: accuracy, F1 and hallucination rate by method; short plain-language findings.

`VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID` come from environment variables. JWT is stored in memory + `localStorage`; on 401 the user is logged out.

---

## 14. Environment Variables

`.env.example` (backend / research):
```
DATABASE_URL=            # Neon connection string (sslmode=require)
GEMINI_API_KEY=
GEMINI_MODEL=            # e.g. a current Gemini Flash model name
GEMINI_EMBED_MODEL=
GROQ_API_KEY=
GROQ_MODEL=
OLLAMA_MODEL=qwen2.5:7b    # optional, only if Ollama is installed
LLM_DELAY_SECONDS=4
JWT_SECRET=
GOOGLE_CLIENT_ID=
BREVO_API_KEY=
BREVO_SENDER_EMAIL=
BREVO_SENDER_NAME=Hidden Charges Detector
FRONTEND_URL=
```
Frontend (`frontend/.env.example`):
```
VITE_API_URL=
VITE_GOOGLE_CLIENT_ID=
```

---

## 15. Commands

```bash
# setup
python -m venv .venv && .venv\Scripts\activate        # Windows
pip install -r requirements.txt

# research pipeline
python -m src.extract_text
python -m src.generate_synthetic --n 60
python -m src.run_experiments --experiment E1
python -m src.evaluate --run-id <run_id>

# backend
uvicorn backend.main:app --reload --port 8000

# frontend
cd frontend && npm install && npm run dev
```

---

## 16. Deployment

- **Neon:** create project → enable `vector` extension → copy connection string to `DATABASE_URL`.
- **Render (backend):** web service from GitHub, root = repo, build `pip install -r requirements.txt`, start `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`, add all env vars. Keep the deployed backend light: **no sentence-transformers / torch / Ollama in production**, use Gemini embeddings.
- **Vercel (frontend):** import repo, root directory `frontend`, framework Vite, add `VITE_*` env vars, add SPA rewrite in `vercel.json`.
- **Google Cloud Console:** OAuth client (Web) with authorised JavaScript origins = Vercel URL + `http://localhost:5173`.
- **Brevo:** verify sender email, create API key.

---

## 17. Coding Conventions

- Python: type hints, small functions, docstrings in plain English, `logging` instead of `print` in backend code.
- One source of truth: field definitions in `src/fields.py`, settings in `src/config.py`.
- Research code and backend share `src/` — do not duplicate pipeline logic in `backend/`.
- Every experiment is reproducible from its config (fixed random seed = 42).
- Frontend: functional components, hooks, Tailwind utility classes, reusable components in `components/`.
- Commit messages: `feat:`, `fix:`, `exp:`, `docs:`, `refactor:`.

---

## 18. Progress Checklist

- [ ] Accounts: GitHub, Neon, Render, Vercel, Google AI Studio, Groq, Brevo, Google Cloud OAuth
- [ ] Repo skeleton + `.env.example`
- [ ] Real PDFs collected + `sources.csv`
- [ ] Text extraction
- [ ] Real ground truth labelled
- [ ] Synthetic documents + ground truth
- [ ] Method 1: Regex baseline
- [ ] Method 2: Plain prompting
- [ ] Method 3: RAG with pgvector
- [ ] Evaluation + E1–E3 (E4, E5 optional)
- [ ] Backend: auth (email, Google, OTP via Brevo)
- [ ] Backend: analyze, history, compare, experiments
- [ ] Frontend: all pages
- [ ] Deployed: Neon + Render + Vercel
- [ ] README with live links and results
- [ ] IEEE paper, report, presentation
