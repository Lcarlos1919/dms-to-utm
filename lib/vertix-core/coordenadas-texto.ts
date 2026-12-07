// Camada de coordenadas geográficas por vértice, em texto corrido ou tabela.
// Tolera as variações reais dos memoriais: rótulos "Lat:"/"Latitude"/"Long." opcionais, sinal "-" ou letra N/S/E/W/L/O
// (antes ou depois), vírgula ou ponto decimal nos segundos, "º" ou "°", aspas duplas ou duas simples,
// quebra de linha entre o sinal e os graus. Quando o sinal some (OCR), herda o dos demais vértices do mesmo documento.

export interface GeoLida { lat: number; lon: number; sinalDeduzido?: boolean }

const ID = '([A-Za-z]{1,4}\\s?[-–—]?\\s?\\d{1,4}[A-Za-z]?(?:-\\d+)?)'
const limpaId = (s: string) => s.replace(/[–—]/g, '-').replace(/\s+/g, '').toUpperCase()
const SEG = `(?:''|"|″|”|’’|['’′])?`
// um componente: [rótulo] [sinal|letra] graus ° min ' seg [aspas] [letra]
const GEO = `([-−–])?\\s*(\\d{1,3})\\s*[°º˚o]\\s*(\\d{1,2})\\s*['′’´]\\s*(\\d{1,2}(?:[.,]\\d+)?)\\s*${SEG}\\s*([NSEWLO])?(?![A-Za-zÀ-ÿ])`
const ROT_LAT = '(?:Lat(?:itude)?\\.?\\s*[:=]?\\s*)?'
const ROT_LON = '(?:Long(?:itude)?\\.?\\s*[:=]?\\s*)?'

export function extrairCoordenadasTexto(texto: string): { coords: Record<string, GeoLida>; avisos: string[] } {
  const t = texto.replace(/\s+/g, ' ')
  const re = new RegExp(
    `(?:ponto|v[ée]rtice|marco)\\s+${ID}[^]{0,160}?${ROT_LAT}${GEO}[\\s,;/e]*${ROT_LON}${GEO}`,
    'gi',
  )
  type Bruto = { id: string; lat: number; lon: number; sLat?: string; sLon?: string }
  const brutos: Bruto[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(t))) {
    const comp = (i: number) => {
      const d = Number(m![i + 1]), mi = Number(m![i + 2]), se = parseFloat(m![i + 3].replace(',', '.'))
      if (mi >= 60 || se >= 60) return undefined
      // "e" minúsculo depois dos segundos é a conjunção ("... 49.404'' e Long"), não o hemisfério leste
      const letra = m![i + 4] === 'e' ? undefined : m![i + 4]
      const sinal = m![i] ? '-' : letra
      return { v: d + mi / 60 + se / 3600, sinal: sinal?.toUpperCase() }
    }
    let a = comp(2), b = comp(7)
    if (!a || !b) continue
    // letra decide o eixo: E/W/L/O na primeira posição e N/S na segunda => ordem invertida (lon, lat)
    let lat = a, lon = b
    if (/^[EWLO]$/.test(a.sinal ?? '') && /^[NS]$/.test(b.sinal ?? '')) { lat = b; lon = a }
    else if (a.v > 90 && b.v <= 90) { lat = b; lon = a }
    brutos.push({ id: limpaId(m[1]), lat: lat.v, lon: lon.v, sLat: lat.sinal, sLon: lon.sinal })
    re.lastIndex = m.index + m[0].length - 1 // vértices consecutivos podem compartilhar o "e" final
  }

  const neg = (s?: string) => s === '-' || s === 'S' || s === 'W' || s === 'O'
  const pos = (s?: string) => s === 'N' || s === 'E' || s === 'L'
  // Sinal predominante entre os vértices que o declaram (S/W no Brasil); sem nenhum, assume hemisfério sul/oeste.
  const votos = (f: (b: Bruto) => string | undefined) => {
    let n = 0, p = 0
    for (const b of brutos) { const s = f(b); if (neg(s)) n++; else if (pos(s)) p++ }
    return n >= p ? -1 : 1
  }
  const dominanteLat = votos((b) => b.sLat), dominanteLon = votos((b) => b.sLon)
  const coords: Record<string, GeoLida> = {}
  let deduzidos = 0
  for (const b of brutos) {
    const semLat = !b.sLat, semLon = !b.sLon
    const lat = (semLat ? dominanteLat : neg(b.sLat) ? -1 : 1) * b.lat
    const lon = (semLon ? dominanteLon : neg(b.sLon) ? -1 : 1) * b.lon
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
    if (!coords[b.id]) {
      coords[b.id] = { lat, lon, ...(semLat || semLon ? { sinalDeduzido: true } : {}) }
      if (semLat || semLon) deduzidos++
    }
  }
  const avisos: string[] = []
  if (deduzidos) avisos.push(`${deduzidos} coordenada(s) sem sinal ou letra de hemisfério (OCR): usei o hemisfério dos demais vértices do memorial. Confira.`)
  return { coords, avisos }
}

/** Distância (m) e azimute (graus, 0..360) entre dois pontos geográficos próximos, no plano tangente sobre o GRS80. */
export function distanciaAzimute(a: { lat: number; lon: number }, b: { lat: number; lon: number }): { dist: number; az: number } {
  const A = 6378137, E2 = 0.00669438002290
  const rad = Math.PI / 180
  const fi = ((a.lat + b.lat) / 2) * rad
  const w = Math.sqrt(1 - E2 * Math.sin(fi) ** 2)
  const rM = (A * (1 - E2)) / w ** 3, rN = A / w
  const dN = (b.lat - a.lat) * rad * rM
  const dE = (b.lon - a.lon) * rad * rN * Math.cos(fi)
  const az = (Math.atan2(dE, dN) / rad + 360) % 360
  return { dist: Math.hypot(dE, dN), az }
}
