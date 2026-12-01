-- Cobrança Cakto: eventos recebidos (idempotência) e tokens de checkout (vínculo pedido -> conta).
-- Estas tabelas já eram usadas pelo webhook e por /api/assinatura/checkout, mas nenhuma migração as criava.

create table if not exists public.billing_events (
  id bigserial primary key,
  provider text not null,
  event text not null,
  order_id text not null,
  user_id text,
  status text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  -- O mesmo evento do mesmo pedido só é aplicado uma vez (a Cakto pode reenviar).
  constraint billing_events_unico unique (provider, event, order_id)
);
create index if not exists billing_events_user_idx on public.billing_events (user_id, created_at desc);
create index if not exists billing_events_pedido_idx on public.billing_events (provider, order_id);

create table if not exists public.checkout_tokens (
  token text primary key,
  user_id text not null,
  created_at timestamptz not null default now()
);
create index if not exists checkout_tokens_user_idx on public.checkout_tokens (user_id);

-- Acesso só pelo servidor (chave service role). Sem políticas: clientes anônimos não leem.
alter table public.billing_events enable row level security;
alter table public.checkout_tokens enable row level security;
