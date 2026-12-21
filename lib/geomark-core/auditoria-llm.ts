// Auditoria por LLM em sombra: o modelo relê o texto do memorial e o resultado é COMPARADO com o das regras.
// Nada aqui altera a leitura do usuário; só gera divergências para o diagnóstico (admin).
// Módulo puro (sem rede): o provedor fica em lib/ocr/llm-sombra.ts.

export interface SegmentoLLM {
  de: string
  para: string
  azimute: number // graus decimais
  distancia: number // metros
}

export interface LeituraLLM {
  lote?: string
  gleba?: string
  municipio?: string
  uf?: string
  areaHa?: number
  perimetroM?: number
  datum?: string
  formato?: string
  segmentos: SegmentoLLM[]
  observacoes?: string
}

export interface ReferenciaRegras {
  lote?: string
  gleba?: string
  municipio?: string
  uf?: string
  areaHa?: number
  perimetroM?: number
  segmentos: { de: string; para: string; azimute: number; distancia: number }[]
}

export interface Divergencia {
  campo: string
  regras: string | number | null
  llm: string | number | null
  detalhe?: string
}

export const INSTRUCAO_LLM =
  "Você extrai dados de memoriais descritivos de imóveis (SIGEF/INCRA, lotes urbanos e rurais, texto de PDF ou OCR). " +
  "Responda SOMENTE um JSON, sem comentários nem markdown, no formato: " +
  '{"lote":string|null,"gleba":string|null,"municipio":string|null,"uf":string|null,"areaHa":number|null,"perimetroM":number|null,' +
  '"datum":string|null,"formato":string,"segmentos":[{"de":string,"para":string,"azimute":number,"distancia":number}],"observacoes":string}. ' +
  "azimute em graus decimais (0 a 360, converta rumo e graus/minutos/segundos); distancia em metros; areaHa em hectares (converta m²); " +
  "segmentos na ordem do perímetro, de um vértice ao seguinte, fechando no vértice inicial. " +
  "Copie os números exatamente como aparecem: não corrija nem invente. Se um dado não está no texto, use null. " +
  "Em observacoes, aponte em uma frase qualquer valor que pareça erro de OCR ou de digitação (ex.: 80,03 onde o perímetro indica 8,03)."

export function montarPrompt(texto: string, limiteChars = 24000): string {
  return `${INSTRUCAO_LLM}\n\n--- TEXTO DO MEMORIAL ---\n${texto.slice(0, limiteChars)}`
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : v
  return typeof n === "number" && Number.isFinite(n) ? n : undefined
}
const txt = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : v == null ? undefined : String(v))

/** Extrai o JSON da resposta do modelo (tolera cerca de código e texto em volta). Devolve null se não for válido. */
export function lerRespostaLLM(resposta: string): LeituraLLM | null {
  const ini = resposta.indexOf("{")
  const fim = resposta.lastIndexOf("}")
  if (ini < 0 || fim <= ini) return null
  let bruto: unknown
  try {
    bruto = JSON.parse(resposta.slice(ini, fim + 1))
  } catch {
    return null
  }
  if (!bruto || typeof bruto !== "object") return null
  const o = bruto as Record<string, unknown>
  const segs: SegmentoLLM[] = []
  if (Array.isArray(o.segmentos)) {
    for (const s of o.segmentos) {
      const r = s as Record<string, unknown>
      const azimute = num(r?.azimute)
      const distancia = num(r?.distancia)
      if (azimute === undefined || distancia === undefined) continue
      segs.push({ de: txt(r.de) ?? "", para: txt(r.para) ?? "", azimute, distancia })
    }
  }
  return {
    lote: txt(o.lote),
    gleba: txt(o.gleba),
    municipio: txt(o.municipio),
    uf: txt(o.uf),
    areaHa: num(o.areaHa),
    perimetroM: num(o.perimetroM),
    datum: txt(o.datum),
    formato: txt(o.formato),
    segmentos: segs,
    observacoes: txt(o.observacoes),
  }
}

const norm = (s?: string) => (s ?? "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim()
const difAng = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360
  return Math.min(d, 360 - d)
}

/** Compara a leitura das regras com a do LLM. Tolerâncias: 1" de azimute, 1 cm de distância, 0,5% de área/perímetro. */
export function compararLeituras(regras: ReferenciaRegras, llm: LeituraLLM): { divergencias: Divergencia[]; concordam: boolean } {
  const d: Divergencia[] = []
  const txtDif = (campo: string, a?: string, b?: string) => {
    if (a === undefined && b === undefined) return
    if (norm(a) !== norm(b)) d.push({ campo, regras: a ?? null, llm: b ?? null })
  }
  txtDif("lote", regras.lote, llm.lote)
  txtDif("gleba", regras.gleba, llm.gleba)
  txtDif("municipio", regras.municipio, llm.municipio)
  txtDif("uf", regras.uf, llm.uf)
  const relDif = (campo: string, a?: number, b?: number) => {
    if (a === undefined && b === undefined) return
    if (a === undefined || b === undefined || Math.abs(a - b) > 0.005 * Math.max(Math.abs(a), Math.abs(b))) d.push({ campo, regras: a ?? null, llm: b ?? null })
  }
  relDif("areaHa", regras.areaHa, llm.areaHa)
  relDif("perimetroM", regras.perimetroM, llm.perimetroM)

  if (regras.segmentos.length !== llm.segmentos.length) {
    d.push({ campo: "qtdSegmentos", regras: regras.segmentos.length, llm: llm.segmentos.length })
  }
  const n = Math.min(regras.segmentos.length, llm.segmentos.length)
  for (let i = 0; i < n; i++) {
    const a = regras.segmentos[i]
    const b = llm.segmentos[i]
    const rotulo = `${a.de}→${a.para}`
    if (difAng(a.azimute, b.azimute) > 1 / 3600 + 1e-9) {
      d.push({ campo: `segmento ${i + 1} azimute`, regras: Number(a.azimute.toFixed(5)), llm: Number(b.azimute.toFixed(5)), detalhe: rotulo })
    }
    if (Math.abs(a.distancia - b.distancia) > 0.0101) {
      d.push({ campo: `segmento ${i + 1} distância`, regras: a.distancia, llm: b.distancia, detalhe: rotulo })
    }
  }
  return { divergencias: d, concordam: d.length === 0 }
}
