# Plano LGPD: exclusão e exportação (GeoMark) — 26/12/2026
Status: plano + código de exportação e dry-run em PR rascunho. **Nada destrutivo aplicado** (sem migração, webhook intacto, exclusão real desligada).

## Problema
`user.deleted` (Clerk) apaga só `profiles`. Sobram órfãos: projetos, vértices, arquivos, PDFs no Storage, uso, suporte, Escritório. Não há exportação nem retenção.

## Dados por tabela (mapa em `lib/lgpd/tabelas.ts`)
| Tabela (chave) | Ação na exclusão | Exporta |
|---|---|---|
| projects (user_id) + project_vertices, project_files, processing_jobs (cascade por project_id) | Excluir | sim |
| Storage bucket `memoriais` (source_pdf_path, planta_path, project_files.storage_path) | Excluir objetos ANTES das linhas | metadados (arquivo sob pedido) |
| profiles, usage, memorial_uso, suporte_mensagens, user_settings (#148), org_members | Excluir | sim |
| rate_events, checkout_tokens | Excluir | não |
| orgs (owner_id), org_invites (created_by), org_events (actor_id) | Dono: encerrar sala (closed_at) e transferir/avisar membros; convites/eventos: anonimizar autor | sim (membro) |
| subscriptions, billing_events | **Reter 5 anos** (art. 16, I: obrigação legal fiscal); depois anonimizar user_id | sim |
| audit_logs (target_user_id) | Reter anonimizando (user_id → hash) | não |
| ocr_cache | sem user_id (chave por hash); expira por retenção existente (012) | não |
| `memoriais` (tabela) | Existe só em produção, sem DDL no repo: **conferir colunas** antes de incluir | a verificar |
Observação: `projects.user_id` não tem FK; por isso a cascata é feita em código (ordem: storage → filhos → projects → demais → profiles) e não por FK.

## Fluxo de exclusão (futuro, após ok)
1. Usuário pede em Configurações ("Excluir minha conta") → confirma digitando o e-mail; app grava `exclusao_agendada_em` (carência 7 dias, cancelável).
2. Dry-run (já pronto): `POST /api/lgpd/excluir` devolve contagens por tabela, itens retidos e nº de objetos no Storage.
3. Passada o prazo, job (cron com CRON_SECRET) executa: Storage → project_* → tabelas "excluir" → anonimiza "reter" → remove usuário no Clerk (API) → grava linha em `lgpd_log` (sem dado pessoal: hash do user_id, data, contagens).
4. Webhook `user.deleted`: passa a **enfileirar** a mesma rotina (idempotente) em vez de só apagar profiles. Só ativar com ok.
5. Falha parcial: rotina idempotente, repete no próximo ciclo; alerta ao admin se falhar 3 vezes.

## Prazos e retenção
- Pedido do titular: atender em até 15 dias (art. 19, II); carência de 7 dias dentro disso.
- PDFs de memorial: propor retenção automática de 90 dias após o último acesso (opt-out em Configurações) — decisão do kleber.
- Cobrança: 5 anos. Suporte: 12 meses. rate_events: 30 dias. audit_logs: 12 meses.
- Texto de Privacidade/Termos deve citar esses prazos (revisar com advogado).

## Exportação (feita)
`GET /api/lgpd/exportar` → JSON com projetos, vértices, metadados de arquivos, perfil, uso, suporte, assinatura/cobrança, Escritório. Próximo: ZIP com os PDFs (URLs assinadas curtas) e botão em Configurações (arquivo da página #148/#149: coordenar).

## Trilha de auditoria
Tabela `lgpd_log(id, user_hash, acao, contagens jsonb, created_at)`, sem e-mail/nome. Exportação também registra (acao='exportar').

## Testes (a fazer antes de ativar)
- Unit: `caminhosStorage`, mapa de tabelas cobre toda tabela com user_id (teste que lê os .sql e falha se surgir tabela nova sem entrada).
- Integração em branch do Supabase (não produção): criar usuário fake com projeto+PDF, rodar exclusão, afirmar 0 linhas/objetos e retidas anonimizadas.
- Dry-run de produção só leitura com a conta de teste do kleber.

## Riscos
Apagar errado (mitigação: dry-run, carência, só service role, rodar primeiro em branch); org compartilhada (dono saindo afeta membros); tabela `memoriais` sem DDL.

## Entregue / pendente
- PR rascunho em branch `claude/project-thread-jugnym` (dms-to-utm): `lib/lgpd/*`, `/api/lgpd/exportar`, `/api/lgpd/excluir` (só dry-run). tsc e eslint ok.
- Pendente com ok do kleber: migração (`lgpd_log`, `exclusao_agendada_em`), rotina real, job, webhook, botão na UI, prazos de retenção.
