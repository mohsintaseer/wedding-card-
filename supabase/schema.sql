

create table if not exists public.wishes (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 40),
  rating smallint check (rating between 1 and 5),
  message text not null check (char_length(message) <= 400),
  invitation text not null check (invitation in ('Wedding', 'Walima')),
  created_at timestamptz not null default now()
);

alter table public.wishes enable row level security;
revoke all on table public.wishes from anon, authenticated;
