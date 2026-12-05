create table if not exists public.mashhad_records (
  id text not null default gen_random_uuid()::text,
  user_id uuid not null default auth.uid(),
  collection text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);
alter table public.mashhad_records enable row level security;
create policy "mashhad own rows" on public.mashhad_records for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- storage bucket "mashhad" (public read, writes only inside the user's own folder)
