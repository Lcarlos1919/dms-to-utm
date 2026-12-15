/** Código gravado em projects.error_code quando o projeto é um croqui aproximado (status ready). */
export const CODIGO_CROQUI = "CROQUI_APROXIMADO"

export interface ResultadoCroquiServidor {
  ok: boolean
  motivo?: string
  confiavel?: boolean
  marcos?: { lon: number; lat: number }[]
  vertices?: { lon: number; lat: number }[]
  erroAreaPct?: number
  erroPerimetroPct?: number
  metrosPorPixel?: number
}

const pct = (v?: number) => (v == null ? "?" : `${v >= 0 ? "+" : ""}${v.toFixed(1).replace(".", ",")}%`)

/** Texto mostrado na tela do projeto. Honesto: aproximado, não oficial, pede o memorial. */
export function avisoCroqui(erroAreaPct?: number, erroPerimetroPct?: number): string {
  return `CROQUI APROXIMADO: vértices lidos da imagem da planta do Sigef, com erro de alguns metros (área ${pct(erroAreaPct)} e perímetro ${pct(erroPerimetroPct)} em relação ao rodapé). Não é dado oficial: envie o memorial descritivo do lote para obter os vértices exatos.`
}

export const ehCroqui = (p: { error_code?: string | null }) => p.error_code === CODIGO_CROQUI
