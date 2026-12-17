-- 019: Escritório (sala compartilhada), fase 1. Acesso só pelo servidor (service role): sem grants para anon/authenticated.
create table if not exists public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id text not null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index if not exists orgs_owner_ativa_idx on public.orgs (owner_id) where closed_at is null;

create table if not exists public.org_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id text not null,
  role text not null check (role in ('owner','editor','reader')),
  status text not null check (status in ('pending','active','removed')),
  can_view boolean not null default true,
  can_edit boolean not null default false,
  can_export boolean not null default false,
  can_laudo boolean not null default false,
  can_delete boolean not null default false,
  clients text[], -- null = todos os clientes; lista = só esses clientes
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, user_id)
);
create index if not exists org_members_user_idx on public.org_members (user_id, status);

create table if not exists public.org_invites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  email text, -- convite por e-mail (minúsculas); null = por código, com aprovação do dono
  code_hash text not null unique, -- sha256 do código; o código em si nunca é guardado
  role text not null check (role in ('editor','reader')),
  can_edit boolean not null default false,
  can_export boolean not null default false,
  can_laudo boolean not null default false,
  can_delete boolean not null default false,
  clients text[],
  created_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_at timestamptz,
  used_by text,
  revoked_at timestamptz
);
create index if not exists org_invites_org_idx on public.org_invites (org_id);

create table if not exists public.org_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  actor_id text not null,
  action text not null,
  project_id uuid,
  meta jsonb not null default '{}'::jsonb, -- nunca CPF/CNPJ
  created_at timestamptz not null default now()
);
create index if not exists org_events_org_idx on public.org_events (org_id, created_at desc);

alter table public.projects add column if not exists org_id uuid references public.orgs(id) on delete set null;
create index if not exists projects_org_idx on public.projects (org_id) where org_id is not null;

alter table public.orgs enable row level security;
alter table public.org_members enable row level security;
alter table public.org_invites enable row level security;
alter table public.org_events enable row level security;
revoke all on public.orgs, public.org_members, public.org_invites, public.org_events from anon, authenticated;
-- Sem policies de propósito: só o servidor (service role) lê e grava, após checar papel e permissão.
