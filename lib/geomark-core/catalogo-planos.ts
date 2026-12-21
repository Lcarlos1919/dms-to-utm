// Fonte única dos planos (limites, recursos e preços exibidos). A landing espelha este arquivo
// em content/plans.ts do repo landingpage-vertix. Limites reais: lib/geomark-core/plano.ts.
// Regra: só entra aqui o que o app realmente entrega hoje.
import { LIMITE_MES_MAX, LIMITE_MES_PRO, TOTAL_GRATIS, limiteProDoPeriodo } from "./plano"

export const PRECO_PRO_MES = 69.99
export const PRECO_MAX_MES = 149.99

export const brl = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`

/** Períodos do Pro à venda (o anual saiu da venda em 17/12/2026; contas antigas seguem até o fim). Quanto maior o período, maior o limite mensal (limiteProDoPeriodo) e o desconto. */
export const PERIODOS_PRO = [
  { periodo: "mensal", label: "Mensal", meses: 1, preco: 69.99, sufixo: "/mês" },
  { periodo: "trimestral", label: "3 meses", meses: 3, preco: 189.99, sufixo: "/3 meses" },
  { periodo: "semestral", label: "6 meses", meses: 6, preco: 349.99, sufixo: "/6 meses" },
] as const

/** Limite mensal do Pro no período escolhido. */
export const limiteDoPeriodo = (p: (typeof PERIODOS_PRO)[number]) => limiteProDoPeriodo(p.meses)

/** Recursos do Pro para o período escolhido (limite e custo por memorial mudam com o período). */
export function recursosPro(p: (typeof PERIODOS_PRO)[number]): string[] {
  const limite = limiteDoPeriodo(p)
  return [
    `Até ${limite} memoriais por mês (renova no dia 1º)`,
    `A partir de ${custoPorMemorial(p.preco / p.meses, limite)} por memorial usando o limite`,
    ...CATALOGO.pro.recursos.slice(2),
  ]
}

/** Economia calculada contra pagar o mensal todos os meses. */
export function economia(p: (typeof PERIODOS_PRO)[number]) {
  const cheio = PRECO_PRO_MES * p.meses
  const valor = Math.round((cheio - p.preco) * 100) / 100
  return { porMes: p.preco / p.meses, valor, percentual: Math.round((valor / cheio) * 100) }
}

/** Custo por memorial usando todo o limite do mês. */
export const custoPorMemorial = (precoMes: number, limite: number) => brl(precoMes / limite)

export const CATALOGO = {
  gratis: {
    nome: "Grátis",
    publico: "Para testar",
    descricao: "Teste completo, sem cartão",
    recursos: [
      `${TOTAL_GRATIS} memoriais no total, de qualquer tipo, inclusive escaneados (OCR)`,
      "Exportação em XLSX, DXF e KML",
      "Histórico dos seus projetos",
      "Suporte pelo chat",
    ],
  },
  pro: {
    nome: "Pro",
    publico: "Para uso diário",
    descricao: "Para quem processa memoriais toda semana",
    recursos: [
      `Até ${LIMITE_MES_PRO} memoriais por mês (renova no dia 1º)`,
      `A partir de ${custoPorMemorial(PRECO_PRO_MES, LIMITE_MES_PRO)} por memorial usando o limite`,
      "Tudo do Grátis, sem o teto de 3",
      "Reprocessar o mesmo memorial não gasta limite",
    ],
  },
  max: {
    nome: "Max",
    publico: "Para volume alto",
    descricao: "Para escritórios com muitos memoriais",
    recursos: [
      `Até ${LIMITE_MES_MAX} memoriais por mês (${LIMITE_MES_MAX / LIMITE_MES_PRO}× o Pro)`,
      `A partir de ${custoPorMemorial(PRECO_MAX_MES, LIMITE_MES_MAX)} por memorial usando o limite`,
      "Tudo do Pro",
      "Laudo de conferência em PDF: fechamento, área e divergências lado a lado",
      "Exportação em Shapefile, GeoJSON e CSV de vértices",
      "Organização por cliente e matrícula, com busca e filtro",
      "Memorial descritivo novo em DOCX, gerado dos vértices e pronto para editar",
    ],
  },
  escritorio: {
    nome: "Escritório",
    publico: "Para equipes",
    descricao: "Uma sala compartilhada: o dono convida a equipe e define o que cada pessoa acessa",
    recursos: [
      "Tudo do Max",
      "Mais de uma pessoa no mesmo plano, com cota compartilhada",
    ],
    emBreve: [
      "Sala do escritório com convite por e-mail ou código",
      "Permissões por pessoa: clientes, exportar, laudo, excluir",
      "Laudo de conferência com a marca do escritório",
      "Registro de quem fez o quê",
    ],
  },
} as const
