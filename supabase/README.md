# Migrações do Supabase

Aplique em ordem numérica no SQL Editor. Antes de aplicar uma nova, rode `verify.sql`.

- **018** não existe: o número era do rascunho da base fundiária multi-estado (PR #106, ainda não mesclado). Não é falha.
- **020** tem dois arquivos (`020_erros_leitura.sql` e `020_user_settings.sql`): são independentes e podem ser aplicados em qualquer ordem entre si.
- **021_escritorio_assentos.sql** só vale com o Escritório ligado (`ESCRITORIO_ATIVO`); sem ela o limite de assentos usa o padrão 3.
- Migrações novas começam em **022**.
