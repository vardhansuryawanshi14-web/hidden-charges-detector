-- The card/loan products found in the document (list of names), so the website can offer a re-run
-- for another product later. NULL when the user named the product at upload.
alter table public.analyses add column if not exists variants jsonb;

-- Read access for the website (table-level SELECT already covers new columns; repeated here on purpose).
grant select on public.analyses to authenticated;
