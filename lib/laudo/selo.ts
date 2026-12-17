// Selo de confiança do resultado (sem banco, sem I/O): resume fechamento, área declarada x calculada e avisos.
import type { ResultadoConferencia } from "./conferencia"

export type NivelSelo = "alta" | "media" | "baixa"

export interface Selo {
  nivel: NivelSelo
  rotulo: string
  /** Diferença entre a área declarada no memorial e a calculada, em % (null sem área declarada). */
  difAreaPct: number | null
  motivos: string[]
}

export interface EntradaSelo {
  resultado: ResultadoConferencia
  /** Área declarada no memorial, em hectares. */
  areaDeclaradaHa?: number | null
  /** Avisos da leitura (datum assumido, OCR, etc.). */
  avisos?: string[]
}

const ROTULOS: Record<NivelSelo, string> = { alta: "Confiança alta", media: "Confiança média", baixa: "Confiança baixa" }
const TOL_AREA_PCT = 0.5
const LIMITE_AREA_BAIXA_PCT = 2

export function dmsParaGraus(t: string): number | null {
  const m = t.match(/(\d+)\D+(\d+)\D+(\d+(?:[.,]\d+)?)/)
  return m ? Number(m[1]) + Number(m[2]) / 60 + Number(m[3].replace(",", ".")) / 3600 : null
}

export function calcularSelo({ resultado: r, areaDeclaradaHa, avisos = [] }: EntradaSelo): Selo {
  const motivos: string[] = []
  let pontos = 0 // 0 ok, 1 atenção, 2 problema
  const sobe = (n: number, m: string) => { pontos = Math.max(pontos, n); motivos.push(m) }

  if (r.erroFechamento > 1) sobe(2, `Fechamento linear de ${r.erroFechamento.toFixed(2)} m`)
  else if (r.erroFechamento > 0.1) sobe(1, `Fechamento linear de ${r.erroFechamento.toFixed(2)} m, acima de 0,10 m`)

  let difAreaPct: number | null = null
  if (areaDeclaradaHa && areaDeclaradaHa > 0 && r.areaHa > 0) {
    difAreaPct = ((r.areaHa - areaDeclaradaHa) / areaDeclaradaHa) * 100
    const a = Math.abs(difAreaPct)
    if (a > LIMITE_AREA_BAIXA_PCT) sobe(2, `Área calculada difere ${a.toFixed(2)}% da declarada`)
    else if (a > TOL_AREA_PCT) sobe(1, `Área calculada difere ${a.toFixed(2)}% da declarada`)
  }

  const fracao = r.lados.length ? r.divergencias / r.lados.length : 0
  if (r.divergencias > 0) sobe(fracao > 0.25 ? 2 : 1, `${r.divergencias} lado(s) divergente(s) entre memorial e coordenadas`)
  if (r.editados > 0) sobe(1, `${r.editados} vértice(s) editado(s) manualmente`)
  if (avisos.length > 0) sobe(1, `${avisos.length} aviso(s) da leitura a conferir`)

  const nivel: NivelSelo = pontos === 0 ? "alta" : pontos === 1 ? "media" : "baixa"
  if (nivel === "alta") motivos.push("Fecha dentro da tolerância e sem divergências")
  return { nivel, rotulo: ROTULOS[nivel], difAreaPct, motivos }
}
