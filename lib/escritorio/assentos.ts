// Assentos da sala: regra pura (sem banco). A cobrança por assento fica fora do app por enquanto (o admin ajusta `orgs.seats`).
export const ASSENTOS_PADRAO = 3
export const ASSENTOS_MAXIMO = 50

/** Ocupam assento: membros ativos, pedidos de entrada pendentes e convites por e-mail em aberto (reservam a vaga). */
export type Uso = { membrosAtivos: number; pendentes: number; convitesPorEmail: number }

export function totalDeAssentos(total: number | null | undefined): number {
  if (typeof total !== "number" || !Number.isFinite(total) || total < 1) return ASSENTOS_PADRAO
  return Math.min(Math.floor(total), ASSENTOS_MAXIMO)
}

export function assentosOcupados(uso: Uso): number {
  return Math.max(0, uso.membrosAtivos) + Math.max(0, uso.pendentes) + Math.max(0, uso.convitesPorEmail)
}

export function assentosLivres(total: number | null | undefined, uso: Uso): number {
  return Math.max(0, totalDeAssentos(total) - assentosOcupados(uso))
}

/** Criar convite (por e-mail ou link) exige vaga livre. */
export function podeConvidar(total: number | null | undefined, uso: Uso): boolean {
  return assentosLivres(total, uso) > 0
}

/**
 * Aceitar convite. `uso` é medido antes de marcar o convite como usado.
 * Convite por e-mail já reservou a vaga (está em `convitesPorEmail`); convite por link precisa de vaga livre.
 */
export function podeEntrar(total: number | null | undefined, uso: Uso, convitePorEmail: boolean): boolean {
  const t = totalDeAssentos(total)
  return convitePorEmail ? assentosOcupados(uso) <= t : assentosOcupados(uso) < t
}
