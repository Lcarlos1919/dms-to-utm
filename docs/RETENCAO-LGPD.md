# Política de retenção de dados (LGPD) — rascunho técnico

Dados que o GeoMarkBR guarda e por quanto tempo. Este texto precisa de revisão jurídica antes de virar política pública (ver Termos/Privacidade na landing).

| Dado | Onde | Finalidade | Retenção |
|---|---|---|---|
| PDF do memorial e da planta | Storage `memoriais` (privado, pasta do usuário) | Reprocessar e baixar de novo | Enquanto o projeto existir; apagado junto com o projeto (exclusão pelo usuário) |
| Dados do projeto (vértices, área, diagnóstico) | `projects` e tabelas ligadas | Histórico do usuário | Enquanto o projeto existir |
| Texto lido pelo OCR | `ocr_cache` | Não pagar OCR duas vezes pelo mesmo PDF | 30 dias (`expires_at`), apagado ao gravar novo cache e por `limpar_dados_temporarios()` |
| Tentativas de processamento | `rate_events` | Limite de uso por usuário | 2 dias |
| E-mail e plano | `profiles`, `subscriptions` | Conta e cobrança | Enquanto a conta existir |
| Eventos de cobrança | `billing_events` | Auditoria e deduplicação | 5 anos (obrigação fiscal), sem dados de cartão |

Pendências para fechar a política: endpoint de exportação/exclusão de dados do titular, exclusão automática de PDFs de contas inativas (sugestão: 12 meses sem login, com aviso por e-mail) e agendar `select public.limpar_dados_temporarios()` no pg_cron do Supabase (diário).
