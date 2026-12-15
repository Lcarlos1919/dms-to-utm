// Regras do plano (puras, sem banco). O servidor carrega o perfil e o uso; aqui fica a decisão.
// Grátis: 3 memoriais no total, de qualquer tipo.
// Pro: 30 dias a partir da confirmação do pagamento; ilimitado enquanto estiver válido.
export const DIAS_PRO = 30
export const DIAS_PRO_SEMESTRAL = 180
/** Pro vitalício: data de fim tão distante que nunca vence (≥ este ano conta como vitalício). */
export const ANO_VITALICIO = 2100
export const FIM_VITALICIO = "2999-12-31T23:59:59.000Z"
export const TOTAL_GRATIS = 3
/** Uso justo por mês (memoriais novos; reprocessar o mesmo projeto não conta de novo). */
export const LIMITE_MES_PRO = 100
/** Limite mensal do Pro conforme o período contratado (meses): quanto maior o compromisso, maior o limite. */
export const LIMITE_MES_PRO_POR_PERIODO = { 1: 100, 3: 120, 6: 160, 12: 240 } as const
export type PeriodoMeses = keyof typeof LIMITE_MES_PRO_POR_PERIODO
export const limiteProDoPeriodo = (meses: number): number => LIMITE_MES_PRO_POR_PERIODO[meses as PeriodoMeses] ?? LIMITE_MES_PRO
/** Dias do pedido (30/90/180/365) → período em meses. */
export const mesesDoPedido = (dias: number): PeriodoMeses => (dias >= 300 ? 12 : dias >= 150 ? 6 : dias >= 75 ? 3 : 1)
export const LIMITE_MES_MAX = 500
export type NivelPlano = "gratis" | "pro" | "max"
export const LIMITE_GRATIS_POR_CATEGORIA = { azimute: 3, ocr: 3, comum: 3 } as const

export type CategoriaMemorial = keyof typeof LIMITE_GRATIS_POR_CATEGORIA
export const CATEGORIAS: CategoriaMemorial[] = ["azimute", "ocr", "comum"]
export const ROTULO_CATEGORIA: Record<CategoriaMemorial, string> = {
  azimute: "Por azimute",
  ocr: "Digitalizado (OCR)",
  comum: "Comum",
}

export interface PerfilPlano {
  plan?: string | null
  plan_expires_at?: string | null
  plan_started_at?: string | null
  bonus_credits?: number | null
  /** "max" libera o plano superior; qualquer outro valor (ou vazio) é Pro. */
  plan_tier?: string | null
  /** Período contratado do Pro em meses (1, 3, 6 ou 12). Vazio: deduzido das datas de início e fim. */
  plan_period_months?: number | null
}

export interface SituacaoPlano {
  plano: "pro" | "gratis"
  proAte: string | null
  diasRestantes: number | null
  /** Vitalício concedido de forma explícita pelo admin (fim em 2100 ou depois). */
  vitalicio: boolean
  /** Pro antigo sem data de fim registrada: continua ativo, mas não é mostrado como vitalício. */
  semDataFim: boolean
  /** Nome do plano para mostrar: Mensal, Trimestral, Semestral, Anual, Vitalício ou Pro (quando não dá para saber). */
  nomePlano: string
  totalUsado: number
  /** Grátis: total de memoriais (3 + bônus). Pro: null (ilimitado). */
  totalLimite: number | null
  /** Grátis: uso e limite por categoria. Pro: limite null (ilimitado). */
  porCategoria: Record<CategoriaMemorial, { usado: number; limite: number | null }>
  nivel: NivelPlano
  /** Pro/Max: memoriais novos neste mês e o limite mensal. Grátis e vitalício: limiteMes null. */
  usoMes: number
  limiteMes: number | null
  /** Vitalício: uso sem limite. */
  ilimitado: boolean
  /** Pode começar um memorial novo (ainda há cota, ou Pro ativo). */
  podeCriar: boolean
}

const MS_DIA = 24 * 60 * 60 * 1000

export function proAtivo(perfil: PerfilPlano, agora: Date): boolean {
  if (perfil.plan !== "pro") return false
  // Pro sem data de fim (concedido pelo admin antes das durações): vale como vitalício.
  if (!perfil.plan_expires_at) return true
  const expira = Date.parse(perfil.plan_expires_at)
  return Number.isFinite(expira) && expira > agora.getTime()
}

/** Nome do plano pela duração contratada (início → fim). Sem os dois extremos, só "Pro". */
export function nomeDoPlano(perfil: PerfilPlano, vitalicio: boolean): string {
  if (vitalicio) return "Vitalício"
  const ini = Date.parse(perfil.plan_started_at ?? "")
  const fim = Date.parse(perfil.plan_expires_at ?? "")
  if (!Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini) return "Pro"
  const dias = (fim - ini) / MS_DIA
  if (dias <= 45) return "Mensal"
  if (dias <= 120) return "Trimestral"
  if (dias <= 240) return "Semestral"
  if (dias <= 400) return "Anual"
  return "Pro"
}

/** Período do Pro em meses: o gravado na compra ou, em contas antigas, deduzido da duração início → fim. */
export function periodoDoPerfil(perfil: PerfilPlano): PeriodoMeses {
  const gravado = Number(perfil.plan_period_months)
  if (gravado in LIMITE_MES_PRO_POR_PERIODO) return gravado as PeriodoMeses
  const nome = nomeDoPlano(perfil, false)
  return nome === "Anual" ? 12 : nome === "Semestral" ? 6 : nome === "Trimestral" ? 3 : 1
}

/** Situação da conta a partir do perfil e das categorias dos memoriais já contados (uma entrada por memorial). */
export function calcularSituacao(perfil: PerfilPlano, usos: CategoriaMemorial[], agora: Date, usoMes = 0): SituacaoPlano {
  const pro = proAtivo(perfil, agora)
  const porCategoria = {} as SituacaoPlano["porCategoria"]
  for (const categoria of CATEGORIAS) {
    const usado = usos.filter((u) => u === categoria).length
    porCategoria[categoria] = { usado, limite: pro ? null : LIMITE_GRATIS_POR_CATEGORIA[categoria] }
  }
  const totalUsado = usos.length
  const nivel: NivelPlano = !pro ? "gratis" : perfil.plan_tier === "max" ? "max" : "pro"
  const totalLimite = pro ? null : TOTAL_GRATIS + Math.max(0, Math.floor(Number(perfil.bonus_credits ?? 0)))
  const semDataFim = pro && !perfil.plan_expires_at
  const vitalicio = pro && !semDataFim && new Date(perfil.plan_expires_at as string).getUTCFullYear() >= ANO_VITALICIO
  // Vitalício (ou Pro antigo sem data de fim, que já valia como vitalício) não tem limite de uso.
  const semLimite = vitalicio || semDataFim
  const limiteMes = !pro || semLimite ? null : nivel === "max" ? LIMITE_MES_MAX : limiteProDoPeriodo(periodoDoPerfil(perfil))
  const diasRestantes = pro && !vitalicio && !semDataFim ? Math.max(0, Math.ceil((Date.parse(perfil.plan_expires_at ?? "") - agora.getTime()) / MS_DIA)) : null
  return {
    plano: pro ? "pro" : "gratis",
    proAte: pro && !vitalicio && !semDataFim ? (perfil.plan_expires_at ?? null) : null,
    diasRestantes,
    vitalicio,
    semDataFim,
    nomePlano: pro ? (nivel === "max" ? "Max · " : "") + nomeDoPlano(perfil, vitalicio) : "Grátis",
    nivel,
    usoMes,
    limiteMes,
    ilimitado: pro && semLimite,
    totalUsado,
    totalLimite,
    porCategoria,
    podeCriar: pro ? limiteMes === null || usoMes < limiteMes : totalUsado < (totalLimite ?? 0),
  }
}

/**
 * Motivo do bloqueio de um memorial desta categoria, ou null se ele pode ser processado.
 * `jaContado`: o projeto já consumiu cota (reprocessar não cobra de novo).
 */
export function motivoBloqueio(situacao: SituacaoPlano, categoria: CategoriaMemorial, jaContado: boolean): string | null {
  if (jaContado) return null
  if (situacao.plano === "pro") {
    if (situacao.limiteMes !== null && situacao.usoMes >= situacao.limiteMes) {
      return situacao.nivel === "max"
        ? `Você chegou ao limite de ${situacao.limiteMes} memoriais deste mês. Ele renova no dia 1º.`
        : `Você chegou ao limite de ${situacao.limiteMes} memoriais do Pro neste mês. Ele renova no dia 1º; para mais, assine um período maior ou o Max.`
    }
    return null
  }
  if (situacao.totalLimite !== null && situacao.totalUsado >= situacao.totalLimite) {
    return "Você já usou os memoriais do plano Grátis. Assine o Pro para continuar."
  }
  return null
}

export type AvisoUso = { nivel: "ok" | "ultimo" | "limite"; restantes: number; mensagem: string | null }

/** Aviso de uso do Grátis: nunca bloquear de surpresa. Pro não tem aviso. */
export function avisoDeUso(situacao: Pick<SituacaoPlano, "plano" | "totalUsado" | "totalLimite">): AvisoUso {
  if (situacao.plano === "pro" || situacao.totalLimite === null) return { nivel: "ok", restantes: Infinity, mensagem: null }
  const restantes = Math.max(0, situacao.totalLimite - situacao.totalUsado)
  if (restantes === 0) return { nivel: "limite", restantes, mensagem: "Você usou todos os memoriais grátis. Seus projetos continuam acessíveis." }
  if (restantes === 1) return { nivel: "ultimo", restantes, mensagem: "Falta 1 memorial grátis. O Pro não tem limite de memoriais." }
  return { nivel: "ok", restantes, mensagem: null }
}

/** Nova data de fim do Pro: 30 dias a partir de agora, ou a partir do fim atual se ainda estiver válido (renovação soma). */
export function fimDoProApos(expiraAtual: string | null | undefined, agora: Date, dias: number = DIAS_PRO): Date {
  const atual = expiraAtual ? Date.parse(expiraAtual) : NaN
  const base = Number.isFinite(atual) && atual > agora.getTime() ? atual : agora.getTime()
  // Já vitalício: uma renovação não encurta nem estende.
  if (new Date(base).getUTCFullYear() >= ANO_VITALICIO) return new Date(base)
  return new Date(base + dias * MS_DIA)
}

/** Aviso de uso do Pro/Max: avisa a partir de 90% do mês. */
export function avisoMensal(situacao: Pick<SituacaoPlano, "plano" | "nivel" | "usoMes" | "limiteMes">): string | null {
  if (situacao.plano !== "pro" || situacao.limiteMes === null) return null
  const restantes = situacao.limiteMes - situacao.usoMes
  if (restantes <= 0) return `Limite mensal atingido (${situacao.limiteMes}). Renova no dia 1º.`
  if (restantes <= Math.ceil(situacao.limiteMes * 0.1)) return `Restam ${restantes} memoriais neste mês.`
  return null
}
