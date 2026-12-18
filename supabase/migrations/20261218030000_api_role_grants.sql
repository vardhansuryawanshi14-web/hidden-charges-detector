-- This project does not grant table privileges to the Data API roles automatically, so without these
-- grants every request from the website (supabase-js) is refused before RLS is even checked.
-- Least privilege: the website's roles may only READ (RLS still decides which rows); every write
-- (uploads, analyses, chat, admin changes) goes through the backend. Users may also edit their own
-- name/avatar (column grant from migration 20261218010000).
grant select on public.profiles, public.documents, public.chunks, public.analyses, public.extracted_fields,
                public.chat_messages, public.experiment_results, public.app_settings, public.admin_audit_log
  to authenticated;
grant select on public.documents, public.chunks, public.experiment_results to anon;

-- Service role (backend, if it ever uses the REST API instead of the direct connection): full access.
grant select, insert, update, delete on public.profiles, public.documents, public.chunks, public.analyses,
  public.extracted_fields, public.chat_messages, public.experiment_results, public.app_settings,
  public.admin_audit_log to service_role;
grant usage, select on all sequences in schema public to service_role;
