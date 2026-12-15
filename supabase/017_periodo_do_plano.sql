-- Período contratado do Pro em meses (1, 3, 6 ou 12): define o limite mensal de memoriais.
-- Vazio: o app deduz das datas de início e fim (contas antigas).
alter table public.profiles add column if not exists plan_period_months smallint;
alter table public.profiles drop constraint if exists profiles_plan_period_months_check;
alter table public.profiles add constraint profiles_plan_period_months_check check (plan_period_months is null or plan_period_months in (1, 3, 6, 12));
