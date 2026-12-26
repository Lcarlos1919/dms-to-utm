/**
 * Mapa dos dados pessoais por tabela (LGPD). Fonte única para exportação e exclusão.
 * acao: "excluir" apaga a linha; "reter" mantém por obrigação legal (art. 16, I) e só anonimiza no job de retenção.
 */
export type TabelaLgpd = {
  tabela: string
  coluna: string
  acao: "excluir" | "reter"
  exportar: boolean
  motivo?: string
}

export const TABELAS_LGPD: TabelaLgpd[] = [
  { tabela: "profiles", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "usage", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "memorial_uso", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "suporte_mensagens", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "rate_events", coluna: "user_id", acao: "excluir", exportar: false },
  { tabela: "checkout_tokens", coluna: "user_id", acao: "excluir", exportar: false },
  { tabela: "org_members", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "user_settings", coluna: "user_id", acao: "excluir", exportar: true },
  { tabela: "subscriptions", coluna: "user_id", acao: "reter", exportar: true, motivo: "obrigação fiscal/contábil (5 anos)" },
  { tabela: "billing_events", coluna: "user_id", acao: "reter", exportar: true, motivo: "obrigação fiscal/contábil (5 anos)" },
  { tabela: "audit_logs", coluna: "target_user_id", acao: "reter", exportar: false, motivo: "trilha de auditoria (anonimizar)" },
]

export const BUCKET_MEMORIAIS = "memoriais"
export const MARCADOR_ERRO_TABELA_AUSENTE = /does not exist|schema cache|42P01/i
