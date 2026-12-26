// Resumo em Markdown da base de erros de leitura, para o cofre Obsidian.
// Puro (sem banco, sem "server-only"): testável com node. Nunca recebe dado pessoal.

export interface ErroLeituraLinha {
  criado_em: string
  codigo: string
  etapa: string | null
  memorial_type: string | null
  status: string
  leitor_versao: string | null
  contagens: Record<string, number> | null
}

const PISTAS = ["caracteres", "azimute", "rumo", "distancia", "vertice", "coordenadas"] as const

/** Só números inteiros de uma lista fixa: impede que texto livre vá parar na base. */
export function sanitizarContagens(entrada: unknown): Record<string, number> | null {
  if (!entrada || typeof entrada !== "object") return null
  const saida: Record<string, number> = {}
  for (const chave of PISTAS) {
    const v = (entrada as Record<string, unknown>)[chave]
    if (typeof v === "number" && Number.isFinite(v)) saida[chave] = Math.max(0, Math.round(v))
  }
  return Object.keys(saida).length ? saida : null
}

export function resumoMarkdown(linhas: ErroLeituraLinha[], data: string): string {
  const grupos = new Map<string, ErroLeituraLinha[]>()
  for (const l of linhas) {
    const chave = `${l.codigo}|${l.etapa ?? "-"}`
    grupos.set(chave, [...(grupos.get(chave) ?? []), l])
  }
  const ordenados = [...grupos.entries()].sort((a, b) => b[1].length - a[1].length)
  const abertos = linhas.filter((l) => l.status === "aberto").length
  const out: string[] = [
    "---",
    "tipo: erro-memorial",
    `data: ${data}`,
    `total: ${linhas.length}`,
    `abertos: ${abertos}`,
    "autor: app",
    "---",
    `# Erros de leitura ${data}`,
    "",
    `${linhas.length} falhas, ${abertos} abertas. Sem dados pessoais (só código, etapa e contagens).`,
    "",
    "| código | etapa | ocorrências | abertas | tipos | última |",
    "|---|---|---|---|---|---|",
  ]
  for (const [chave, itens] of ordenados) {
    const [codigo, etapa] = chave.split("|")
    const tipos = [...new Set(itens.map((i) => i.memorial_type).filter(Boolean))].join(", ") || "-"
    const ultima = itens.map((i) => i.criado_em).sort().at(-1)?.slice(0, 10) ?? "-"
    out.push(`| ${codigo} | ${etapa} | ${itens.length} | ${itens.filter((i) => i.status === "aberto").length} | ${tipos} | ${ultima} |`)
  }
  out.push("", "## Próximo passo", "Para cada classe aberta: analisar texto, formatação, estrutura e OCR; criar regra de correlação no leitor por camadas (vale para a classe toda e para projetos já processados; atualizar LEITOR_ATUALIZADO_EM). Ver [[Modelos de memorial]] e [[Relatório de leitura de memoriais]].", "")
  return out.join("\n")
}
