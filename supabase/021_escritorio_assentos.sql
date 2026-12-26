-- 021: assentos da sala do Escritório. NÃO aplicada em produção: aplicar só com ok do kleber.
-- Padrão 3 assentos (dono incluso). O admin ajusta por sala; sem cobrança automática por enquanto.
alter table public.orgs add column if not exists seats integer not null default 3 check (seats between 1 and 50);
