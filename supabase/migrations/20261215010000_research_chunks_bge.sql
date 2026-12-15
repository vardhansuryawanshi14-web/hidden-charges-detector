-- Research RAG chunks embedded locally with BAAI/bge-small-en-v1.5 (384 dimensions). Used for E3 (chunk sizes).
-- Same columns as research_chunks_gemini; used only by the research pipeline, never by the website.
create extension if not exists vector;

create table if not exists public.research_chunks_bge (
  id          bigserial primary key,
  dataset     text    not null check (dataset in ('real', 'synthetic')),
  doc_id      text    not null,
  chunk_size  int     not null,
  chunk_index int     not null,
  page        int     not null,
  text        text    not null,
  embedding   vector(384) not null,
  unique (dataset, doc_id, chunk_size, chunk_index)
);

create index if not exists research_chunks_bge_doc_idx
  on public.research_chunks_bge (dataset, doc_id, chunk_size);

alter table public.research_chunks_bge enable row level security;
