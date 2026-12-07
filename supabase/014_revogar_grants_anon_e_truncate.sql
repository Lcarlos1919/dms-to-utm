-- 014: anon não usa tabelas do app; TRUNCATE/REFERENCES/TRIGGER não passam por RLS. Aplicada em produção em 2026-12-07.
revoke all on public.projects, public.project_files, public.project_vertices from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke truncate, references, trigger on all tables in schema public from anon;
