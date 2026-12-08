create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  nickname text not null,
  image_path text,
  status text not null default 'queued' check (status in ('queued','parsing','done','failed')),
  mercura_job_id text,
  artists text[] not null default '{}',
  songs text[] not null default '{}',
  minutes integer,
  genre text,
  flags jsonb,
  error text,
  is_seed boolean not null default false,
  edit_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_status_created on public.profiles (status, created_at);

-- No client access at all: every read and write goes through Next.js routes with the secret key.
alter table public.profiles enable row level security;

-- Atomically claim the oldest queued row, but only while fewer than max_active rows are parsing.
create or replace function public.claim_next(max_active int)
returns setof public.profiles
language plpgsql
as $$
declare
  active int;
begin
  perform pg_advisory_xact_lock(4242);
  select count(*) into active from public.profiles where status = 'parsing';
  if active >= max_active then
    return;
  end if;
  return query
    update public.profiles
       set status = 'parsing', updated_at = now()
     where id = (
       select id from public.profiles
        where status = 'queued'
        order by created_at
        limit 1
        for update skip locked)
    returning *;
end;
$$;
revoke execute on function public.claim_next(int) from public, anon, authenticated;

insert into storage.buckets (id, name, public) values ('uploads', 'uploads', false)
on conflict (id) do nothing;
