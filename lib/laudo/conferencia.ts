// Conferência geométrica de um projeto já processado (sem banco, sem I/O).
// Compara o que o memorial diz (azimute e distância de cada lado) com o que as coordenadas UTM dão.

export interface VerticeConf {
  codigo: string
  vante: string
  este: number
  norte: number
  /** Azimute lido do memorial, em graus decimais, ou null se não houver. */
  azimuteMemorial: number | null
  /** Distância lida do memorial (m). */
  distanciaMemorial: number
  editado: boolean
}

export interface LadoConf {
  de: string
  para: string
  distanciaMemorial: number
  distanciaCalculada: number
  difDistancia: number
  /** Diferença de distância em % da distância do memorial (null se a distância escrita for 0). */
  difDistanciaPct: number | null
  azimuteMemorial: number | null
  azimuteCalculado: number
  /** Diferença de azimute em segundos de arco (módulo, menor arco). */
  difAzimuteSeg: number | null
  divergente: boolean
}

export interface ResultadoConferencia {
  lados: LadoConf[]
  perimetroMemorial: number
  perimetroCalculado: number
  /** Soma das projeções dos lados do memorial (fechamento linear em m). */
  erroFechamento: number
  /** 1:N, ou null se o erro for zero. */
  precisao: number | null
  areaM2: number
  areaHa: number
  divergencias: number
  editados: number
  veredito: "conferido" | "atencao"
}

export const TOL_DISTANCIA_M = 0.05
export const TOL_AZIMUTE_SEG = 60
export const TOL_FECHAMENTO_M = 0.1

const RAD = Math.PI / 180

export function azimuteEntre(x1: number, y1: number, x2: number, y2: number): number {
  const a = Math.atan2(x2 - x1, y2 - y1) / RAD
  return (a + 360) % 360
}

export function areaShoelace(pts: { este: number; norte: number }[]): number {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    s += pts[i].este * pts[j].norte - pts[j].este * pts[i].norte
  }
  return Math.abs(s) / 2
}

export function conferir(vertices: VerticeConf[]): ResultadoConferencia {
  const n = vertices.length
  const lados: LadoConf[] = []
  let perimetroMemorial = 0
  let perimetroCalculado = 0
  let px = 0
  let py = 0
  for (let i = 0; i < n; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % n]
    const distCalc = Math.hypot(b.este - a.este, b.norte - a.norte)
    const azCalc = azimuteEntre(a.este, a.norte, b.este, b.norte)
    const difDist = a.distanciaMemorial - distCalc
    let difAz: number | null = null
    if (a.azimuteMemorial !== null) {
      const d = Math.abs(a.azimuteMemorial - azCalc) % 360
      difAz = Math.min(d, 360 - d) * 3600
      px += a.distanciaMemorial * Math.sin(a.azimuteMemorial * RAD)
      py += a.distanciaMemorial * Math.cos(a.azimuteMemorial * RAD)
    }
    perimetroMemorial += a.distanciaMemorial
    perimetroCalculado += distCalc
    lados.push({
      de: a.codigo,
      para: b.codigo,
      distanciaMemorial: a.distanciaMemorial,
      distanciaCalculada: distCalc,
      difDistancia: difDist,
      difDistanciaPct: a.distanciaMemorial > 0 ? (Math.abs(difDist) / a.distanciaMemorial) * 100 : null,
      azimuteMemorial: a.azimuteMemorial,
      azimuteCalculado: azCalc,
      difAzimuteSeg: difAz,
      divergente: Math.abs(difDist) > TOL_DISTANCIA_M || (difAz !== null && difAz > TOL_AZIMUTE_SEG),
    })
  }
  const erro = Math.hypot(px, py)
  const area = areaShoelace(vertices)
  const divergencias = lados.filter((l) => l.divergente).length
  const editados = vertices.filter((v) => v.editado).length
  return {
    lados,
    perimetroMemorial,
    perimetroCalculado,
    erroFechamento: erro,
    precisao: erro > 0 ? perimetroMemorial / erro : null,
    areaM2: area,
    areaHa: area / 10000,
    divergencias,
    editados,
    veredito: divergencias === 0 && erro <= TOL_FECHAMENTO_M && editados === 0 ? "conferido" : "atencao",
  }
}

/** Azimute "123°45'06,7"" (ou "123 45 06") em graus decimais; null se não der para ler. */
export function dmsParaGraus(t: string): number | null {
  const m = t.match(/(\d+)\D+(\d+)\D+(\d+(?:[.,]\d+)?)/)
  return m ? Number(m[1]) + Number(m[2]) / 60 + Number(m[3].replace(",", ".")) / 3600 : null
}
