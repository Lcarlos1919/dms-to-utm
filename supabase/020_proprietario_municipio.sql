-- 020_proprietario_municipio.sql (aditiva, pode rodar mais de uma vez)
-- Guarda proprietário e município do projeto para o ExtendedData do KML. Nunca CPF/CNPJ.
alter table public.projects add column if not exists owner_name text;
alter table public.projects add column if not exists municipality text;
