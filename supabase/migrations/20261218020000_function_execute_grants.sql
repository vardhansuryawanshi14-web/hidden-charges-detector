-- Security fix (Supabase advisor): API roles must not call these SECURITY DEFINER functions directly.
-- handle_new_user() only runs as the signup trigger; is_admin() is needed by authenticated users' RLS policies.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
