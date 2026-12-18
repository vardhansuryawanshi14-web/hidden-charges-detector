-- Website tables (CLAUDE.md section 10): documents, chunks, analyses, extracted_fields.
-- profiles, chat_messages, experiment_results, app_settings, admin_audit_log and admin policies come later.
-- The backend uses the service-role key (bypasses RLS) and checks ownership itself;
-- the policies below protect direct access with a user's token from the frontend.
create extension if not exists vector;
create extension if not exists pgcrypto;

-- One uploaded / demo / research PDF. The PDF itself lives in Supabase Storage (storage_path).
create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users (id) on delete cascade,   -- NULL = guest upload or demo
  file_name    text not null,
  storage_path text,
  doc_type     text,
  bank         text,
  page_count   int,
  source       text not null default 'upload' check (source in ('upload', 'demo', 'research')),
  is_public    boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists documents_user_idx on public.documents (user_id, created_at desc);

-- Text chunks of a document with Gemini embeddings, for "Ask the Document" (RAG chat).
create table if not exists public.chunks (
  id          bigserial primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  chunk_index int  not null,
  page        int  not null,
  text        text not null,
  embedding   vector(768),
  unique (document_id, chunk_index)
);
create index if not exists chunks_embedding_hnsw_idx
  on public.chunks using hnsw (embedding vector_cosine_ops);

-- One extraction run over a document.
create table if not exists public.analyses (
  id                  uuid primary key default gen_random_uuid(),
  document_id         uuid not null references public.documents (id) on delete cascade,
  user_id             uuid references auth.users (id) on delete cascade,   -- NULL = guest
  method              text not null,
  model               text,
  target_variant      text,
  status              text not null default 'processing' check (status in ('processing', 'done', 'failed')),
  error               text,
  summary_text        text,
  total_cost_estimate jsonb,
  red_flags           jsonb,
  created_at          timestamptz not null default now()
);
create index if not exists analyses_user_idx on public.analyses (user_id, created_at desc);
create index if not exists analyses_document_idx on public.analyses (document_id);

-- The 12 fee fields found by one analysis (one row per field).
create table if not exists public.extracted_fields (
  id               bigserial primary key,
  analysis_id      uuid not null references public.analyses (id) on delete cascade,
  field_key        text not null,
  value_raw        text,
  value_normalized text,
  page             int,
  quote            text,
  verified         boolean not null default false,
  corrected_value  text,
  corrected_by     uuid references auth.users (id) on delete set null,
  corrected_at     timestamptz,
  unique (analysis_id, field_key)
);

-- Row Level Security: a logged-in user sees only their own rows; anyone sees public demo documents.
alter table public.documents        enable row level security;
alter table public.chunks           enable row level security;
alter table public.analyses         enable row level security;
alter table public.extracted_fields enable row level security;

create policy documents_own on public.documents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy documents_public_demo on public.documents for select to anon, authenticated
  using (source = 'demo' and is_public);

create policy chunks_read on public.chunks for select to anon, authenticated
  using (exists (select 1 from public.documents d where d.id = document_id
                 and (d.user_id = (select auth.uid()) or (d.source = 'demo' and d.is_public))));

create policy analyses_own on public.analyses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy extracted_fields_own on public.extracted_fields for all to authenticated
  using (exists (select 1 from public.analyses a where a.id = analysis_id and a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.analyses a where a.id = analysis_id and a.user_id = (select auth.uid())));
