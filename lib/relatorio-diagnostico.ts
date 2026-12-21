// Monta o relatório completo (TXT) da leitura de memoriais. Puro: serve no cliente e no servidor.
// Remove qualquer campo que pareça segredo (chave, token, senha) antes de gerar o texto.

export type EventoRelatorio = {
  hora: string
  etapa: string
  nivel: string
  mensagem: string
  dados?: Record<string, unknown>
}

export type ProjetoRelatorio = {
  id: string
  name?: string | null
  user_id?: string | null
  status?: string | null
  memorial_type?: string | null
  error_code?: string | null
  error_message?: string | null
  updated_at?: string | null
  eventos: EventoRelatorio[]
}

const SEGREDO = /key|token|secret|senha|password|authorization|cookie|bearer|apikey/i

export function limparSegredos(valor: unknown, profundidade = 0): unknown {
  if (profundidade > 12) return "[profundo demais]"
  if (Array.isArray(valor)) return valor.map((v) => limparSegredos(v, profundidade + 1))
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>).map(([k, v]) => [k, SEGREDO.test(k) ? "[oculto]" : limparSegredos(v, profundidade + 1)]),
    )
  }
  return valor
}

export function relatorioProjeto(p: ProjetoRelatorio): string {
  const linhas = [
    `PROJETO: ${p.name ?? "—"}`,
    `id: ${p.id}`,
    `usuário (id): ${p.user_id ?? "—"}`,
    `status: ${p.status ?? "—"} · tipo: ${p.memorial_type ?? "—"} · atualizado: ${p.updated_at ?? "—"}`,
  ]
  if (p.error_code || p.error_message) linhas.push(`ERRO: ${p.error_code ?? ""} ${p.error_message ?? ""}`.trim())
  linhas.push(`eventos: ${p.eventos.length}`, "")
  p.eventos.forEach((e, i) => {
    linhas.push(`[${i + 1}] ${e.hora} · ${String(e.nivel).toUpperCase()} · ${e.etapa}`, `    ${e.mensagem}`)
    if (e.dados) linhas.push(JSON.stringify(limparSegredos(e.dados), null, 2).split("\n").map((l) => `    ${l}`).join("\n"))
    linhas.push("")
  })
  return linhas.join("\n")
}

export function relatorioCompleto(projetos: ProjetoRelatorio[], titulo = "Relatório de leituras GEOMARKBR"): string {
  const cab = [`${titulo}`, `Gerado em: ${new Date().toISOString()}`, `Projetos: ${projetos.length}`, "=".repeat(60), ""]
  return [...cab, ...projetos.map((p) => `${relatorioProjeto(p)}\n${"=".repeat(60)}\n`)].join("\n")
}
