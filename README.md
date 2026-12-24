# Hidden Charges Detector (FeeLens AI)

Indian credit card and loan documents list their fees deep in the fine print. This project reads such a PDF, finds 12 common fees, and shows the page and the exact sentence for each one, so people can see what they may have to pay before they sign.

It has two parts:

1. **Research:** three ways to extract fees (rules, plain LLM prompting, and Retrieval-Augmented Generation) are compared on real and synthetic documents.
2. **Website:** upload a PDF and get every fee, its source, red flags, a cost calculator and a chat about the document.

**Live website:** https://feelens-ai.vercel.app
(The backend runs on a free server that sleeps when unused, so the first request can take a minute.)

B.Sc. Computer Science final-semester project, University of Mumbai, by Vardhan Suryawanshi.

## Features

- **12 fees per document**, each with its value, page and quote: annual fee, interest rate, processing fee, late payment fee, penal charges, interest-free period, foreclosure charge, cash advance fee, over-limit fee, forex markup, bounce charge and APR.
- **Quote check:** a value is marked *Verified* only if its quote is found in the PDF text. Otherwise it is marked *Unverified*.
- **Red flags** for fees higher than more than 75% of the values for the same fee in the study documents.
- **Cost calculator** for late payment, cash withdrawal and early closure. A fee that is missing or unclear is shown as "Not available", never guessed.
- **Compare** two documents fee by fee.
- **FeeLens Assistant:** ask questions about a document; answers cite their page.
- **PDF report** on one page, plus history and search.
- **Accounts:** email and password, Google sign-in, password reset with a 6-digit code, account deletion.
- **Admin area:** users, all analyses, correction of wrong values, settings and an audit log.

## The three methods

| Method | How it works |
|---|---|
| **1. Regex** | Fixed rules, no AI: keywords for each fee, and the amount or percentage near them. |
| **2. Prompting** | The whole document goes to the LLM in one prompt, which returns all 12 fees with page and quote. |
| **3. RAG** | The document is split into chunks. For each fee, only the most similar chunks go to the LLM. A value is kept only if its quote is in those chunks. |

The website uses **prompting** to extract the fees, because it scored best on real documents, and **RAG** for the chat.

## Results (experiment E1, 29 real documents)

29 public documents from Indian banks, 334 scored fields. LLM: `gemini-3.5-flash-lite`. RAG: Gemini embeddings, 600-token chunks, top 4. The answer key was drafted with AI help and reviewed by the author.

| Method | Accuracy | Precision | Recall | F1 | Hallucination rate |
|---|---|---|---|---|---|
| Regex | 54.5% | 31.4% | 36.3% | 33.7% | 19.3% |
| **Prompting** | **87.4%** | **84.4%** | **84.9%** | **84.7%** | **9.4%** |
| RAG | 79.9% | 83.1% | 74.3% | 78.5% | 14.4% |

- **Accuracy:** share of fields that are right, including a correct "not in the document".
- **Hallucination rate:** share of returned values that are for a fee the document does not state, or that contain a number found nowhere in it.

The hypothesis was that RAG would beat plain prompting. **It was not supported** at the planned settings. All scores, also for synthetic documents and RAG chunk sizes, are in [`results/metrics/`](results/metrics/).

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui (hosted on Vercel) |
| Backend | Python 3.14, FastAPI, SQLAlchemy, PyMuPDF, ReportLab (hosted on Render) |
| Database, login, files | Supabase: PostgreSQL with pgvector, Auth, Storage |
| AI | Google Gemini (LLM and embeddings), Groq as a second LLM |
| Research only | sentence-transformers (local embeddings), matplotlib |

## Folders

| Folder | Contents |
|---|---|
| `src/` | Research pipeline, shared with the backend |
| `backend/` | FastAPI server |
| `frontend/` | React website |
| `supabase/migrations/` | Database schema, security rules and storage buckets |
| `data/` | Source list, extracted text, synthetic documents and answer keys. The bank PDFs are not included; `data/sources.csv` lists where each one came from. |
| `results/` | Predictions and scores made by running the code |
| `tests/` | Backend tests |

## Setup

You need Python 3.14, Node.js, a free Supabase project and a Gemini API key. The commands are for Windows.

**1. Python**

```bash
git clone https://github.com/vardhansuryawanshi14-web/hidden-charges-detector.git
cd hidden-charges-detector
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

`backend/requirements.txt` is a smaller list with only what the website backend needs.

**2. Environment variables**

```bash
copy .env.example .env
copy frontend\.env.example frontend\.env
```

Fill in both files; the comments in them say where each value comes from. The minimum is:

| File | Variables |
|---|---|
| `.env` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBED_MODEL` |
| `frontend/.env` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the publishable key), `VITE_API_URL=http://localhost:8000` |

Never commit `.env`, and never put the Supabase service-role key in the frontend.

**3. Database**

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
python -m src.check_connections
python -m src.import_experiments
```

The last command loads the scores from `results/metrics/`, which the website shows.

**4. Run**

```bash
uvicorn backend.main:app --reload --port 8000
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To make the first admin, sign up and then run this in the Supabase SQL editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = '<your email>');
```

Google sign-in and emails are set up in the Supabase dashboard (Auth), not in the code.

**5. Tests and research**

```bash
python -m tests.test_backend                             # needs .env, the bank PDFs and the LLM cache
python -m src.baseline_regex --dataset real              # method 1
python -m src.llm_prompting --dataset real               # method 2
python -m src.rag_pipeline --dataset real                # method 3
python -m src.evaluate --run-id llm_real                 # score one run
```

The tests use the real Supabase project: they create temporary users and delete them again.

## Limitations

- Results can be wrong or incomplete. *Verified* means the quote is in the PDF, not that the value is right. Always check the original document.
- Only PDFs with real text work, not scans or photos. The default limits are 10 MB and 40 pages.
- A document that lists many cards is analysed for one card or loan at a time.
- The test set is small: 29 real documents from Indian banks.
- Red flags need at least 5 study values for a fee. For loans, only penal and foreclosure charges have enough.
- The calculator uses simple interest, leaves out GST, and uses the highest late fee found.
- The website has not been tested with real users.
- On the free Gemini tier, Google may use the uploaded text. Upload only sample or public documents.
- This is a student project, not financial advice.
