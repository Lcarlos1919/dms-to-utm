-- 013: diagnóstico da leitura só para o servidor/admin. Idempotente.
-- O app lê projects pelo servidor (service role); anon/authenticated não precisam da coluna diagnostico.
do $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ',') into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'projects' and column_name <> 'diagnostico';
  revoke select on public.projects from anon, authenticated;
  execute format('grant select (%s) on public.projects to authenticated', cols);
end $$;
