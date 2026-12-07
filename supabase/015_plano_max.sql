-- Plano Max (acima do Pro): nível gravado no perfil. Vazio ou 'pro' = Pro.
alter table public.profiles add column if not exists plan_tier text;
alter table public.profiles drop constraint if exists profiles_plan_tier_check;
alter table public.profiles add constraint profiles_plan_tier_check check (plan_tier is null or plan_tier in ('pro', 'max'));
