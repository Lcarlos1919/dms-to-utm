-- Pro concedido pelo admin sem data de fim passava a valer como Grátis (o plano exige plan_expires_at).
-- Esses perfis viram Pro vitalício; o admin pode trocar a duração em /admin/usuarios.
update public.profiles
set plan_expires_at = '2999-12-31T23:59:59Z', updated_at = now()
where plan = 'pro' and plan_expires_at is null;
