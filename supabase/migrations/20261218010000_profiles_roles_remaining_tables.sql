-- Profiles + roles, the remaining website tables (CLAUDE.md section 10), admin read policies, Storage buckets.
-- Admin WRITE actions (change role, block, correct a field, settings) go through the backend, which uses the
-- service-role key and writes admin_audit_log; so the policies below give admins read access only.

-- ---------- profiles ----------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  avatar_url text,
  role       text not null default 'user' check (role in ('user', 'admin')),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now()
);

-- Creates the profiles row when someone signs up (email or Google; Google sends "name"/"picture").
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (new.id,
          coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
          coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Users who signed up before this migration also get a profile.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

-- True when the logged-in user is an admin. security definer: reads profiles without hitting its own RLS.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Users may change only their name and avatar, never role or is_blocked.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- ---------- chat_messages ("Ask the Document") ----------
create table if not exists public.chat_messages (
  id          bigserial primary key,
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  user_id     uuid references auth.users (id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  content     text not null,
  citations   jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists chat_messages_analysis_idx on public.chat_messages (analysis_id, created_at);

alter table public.chat_messages enable row level security;
create policy chat_messages_own on public.chat_messages for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- experiment_results (Research page) ----------
create table if not exists public.experiment_results (
  id                 bigserial primary key,
  run_id             text not null,
  experiment         text not null,
  method             text not null,
  model              text,
  embedding_model    text,
  chunk_size         int,
  dataset            text not null check (dataset in ('real', 'synthetic')),
  accuracy           double precision,
  precision          double precision,
  recall             double precision,
  f1                 double precision,
  hallucination_rate double precision,
  avg_latency_s      double precision,
  config             jsonb,
  created_at         timestamptz not null default now()
);
create index if not exists experiment_results_experiment_idx on public.experiment_results (experiment, dataset);

alter table public.experiment_results enable row level security;
create policy experiment_results_public_read on public.experiment_results for select to anon, authenticated
  using (true);

-- ---------- app_settings ----------
create table if not exists public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
create policy app_settings_admin_read on public.app_settings for select to authenticated
  using ((select public.is_admin()));

-- ---------- admin_audit_log ----------
create table if not exists public.admin_audit_log (
  id          bigserial primary key,
  admin_id    uuid references auth.users (id) on delete set null,
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
alter table public.admin_audit_log enable row level security;
create policy admin_audit_log_admin_read on public.admin_audit_log for select to authenticated
  using ((select public.is_admin()));

-- ---------- admin read access to the step-2 tables ----------
create policy documents_admin_read on public.documents for select to authenticated
  using ((select public.is_admin()));
create policy chunks_admin_read on public.chunks for select to authenticated
  using ((select public.is_admin()));
create policy analyses_admin_read on public.analyses for select to authenticated
  using ((select public.is_admin()));
create policy extracted_fields_admin_read on public.extracted_fields for select to authenticated
  using ((select public.is_admin()));
create policy chat_messages_admin_read on public.chat_messages for select to authenticated
  using ((select public.is_admin()));

-- ---------- Storage buckets ----------
-- user-uploads: private, path <user_id>/<document_id>.pdf, PDF only, max 10 MB.
-- demo-documents: public read. reports: private, path <user_id>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('user-uploads',   'user-uploads',   false, 10485760, array['application/pdf']),
  ('demo-documents', 'demo-documents', true,  10485760, array['application/pdf']),
  ('reports',        'reports',        false, null,     array['application/pdf'])
on conflict (id) do nothing;

-- A user may read / upload / delete only files in their own folder; admins may read all.
create policy user_uploads_own on storage.objects for all to authenticated
  using (bucket_id = 'user-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'user-uploads' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy reports_own_read on storage.objects for select to authenticated
  using (bucket_id = 'reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy private_buckets_admin_read on storage.objects for select to authenticated
  using (bucket_id in ('user-uploads', 'reports') and (select public.is_admin()));
-- demo-documents is a public bucket (anyone can download by URL); only the backend (service role) uploads.
