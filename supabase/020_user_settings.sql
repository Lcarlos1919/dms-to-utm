-- 020: preferências do usuário (tema e exportação). Acesso só pelo servidor (service role).
create table if not exists public.user_settings (
  user_id text primary key,
  theme text not null default 'dark' check (theme in ('light','dark','system')),
  formato_export text not null default 'xlsx' check (formato_export in ('xlsx','dxf','kml')),
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated;
