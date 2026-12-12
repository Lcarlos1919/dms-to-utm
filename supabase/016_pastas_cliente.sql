-- Plano Max: organizar projetos por cliente e matrícula (campos livres, opcionais).
alter table public.projects add column if not exists client_name text;
alter table public.projects add column if not exists registration text;
alter table public.projects drop constraint if exists projects_client_name_len;
alter table public.projects add constraint projects_client_name_len check (client_name is null or char_length(client_name) <= 120);
alter table public.projects drop constraint if exists projects_registration_len;
alter table public.projects add constraint projects_registration_len check (registration is null or char_length(registration) <= 60);
create index if not exists projects_user_client_idx on public.projects (user_id, client_name);
