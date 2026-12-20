-- 018_base_fundiaria_multiestado.sql  (RASCUNHO - NAO APLICADO; aplicar so no projeto vertix-geodados, com aprovacao)
create extension if not exists postgis;

create table if not exists public.fundiario_stg (
  id bigserial primary key,
  fonte text not null,            -- 'incra_sigef' | 'incra_snci' | 'sedam_ro' ...
  uf char(2) not null,
  municipio text,
  codigo_imovel text,
  nome_imovel text,
  gleba text, lote text,
  area_ha_oficial numeric,
  area_ha_geom numeric,
  geom geometry(MultiPolygon, 4674),
  geom_valida boolean,
  geom_reparada boolean default false,
  area_confere boolean,
  base_date date,
  loaded_at timestamptz not null default now(),
  unique (fonte, uf, codigo_imovel)
);
create index if not exists fundiario_stg_geom_idx on public.fundiario_stg using gist (geom);
create index if not exists fundiario_stg_uf_mun_idx on public.fundiario_stg (uf, municipio);
alter table public.fundiario_stg enable row level security;   -- sem politica: so service_role
revoke all on public.fundiario_stg from anon, authenticated;
