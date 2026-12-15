-- Research RAG chunks embedded with Gemini (gemini-embedding-001, 768 dimensions).
-- Used only by the research pipeline (src/rag_pipeline.py), never by the website.
create extension if not exists vector;

create table if not exists public.research_chunks_gemini (
  id          bigserial primary key,
  dataset     text    not null check (dataset in ('real', 'synthetic')),
  doc_id      text    not null,          -- R01..R30 / S001..S060 from the ground-truth CSVs
  chunk_size  int     not null,          -- target size in tokens (E3: 300 / 600 / 1000)
  chunk_index int     not null,
  page        int     not null,
  text        text    not null,
  embedding   vector(768) not null,
  unique (dataset, doc_id, chunk_size, chunk_index)
);

-- Retrieval always filters to one document, so an exact scan over its few chunks is used;
-- an HNSW index is not needed at this size (and would drop rows under the doc filter).
create index if not exists research_chunks_gemini_doc_idx
  on public.research_chunks_gemini (dataset, doc_id, chunk_size);

-- No policies: only the service role / direct Postgres connection can read or write.
alter table public.research_chunks_gemini enable row level security;
