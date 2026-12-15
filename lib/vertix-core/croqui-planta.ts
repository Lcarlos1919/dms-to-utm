/**
 * CROQUI APROXIMADO a partir da planta do Sigef (peça técnica prévia).
 * O desenho da planta é imagem raster; a grade lat/long (cruzes + rótulos) permite calibrar os pixels.
 * Resultado SEMPRE aproximado (alguns metros): não substitui o memorial descritivo.
 * Sem dependências: recebe a imagem já decodificada (RGB/RGBA/cinza).
 */

export interface Imagem { largura: number; altura: number; canais: 1 | 3 | 4; dados: ArrayLike<number> }
export interface PontoPx { x: number; y: number }
export interface Calibracao {
  /** lon/lat do ponto de referência (centro da cruz central) e graus por pixel (lat cresce para cima). */
  lon0: number; lat0: number; x0: number; y0: number; grausPorPxLon: number; grausPorPxLat: number
}
export interface MarcoCroqui { px: PontoPx; lon: number; lat: number }
export interface ResultadoCroqui {
  ok: boolean
  motivo?: string
  marcos: MarcoCroqui[]
  /** Vértices do croqui (anel do contorno, cantos presos nos marcos), em ordem. */
  vertices: MarcoCroqui[]
  /** Passou na conferência com o rodapé: perímetro até 5% e área até 15% de diferença. */
  confiavel: boolean
  areaContornoHa?: number
  perimetroContornoM?: number
  areaMarcosHa?: number
  perimetroMarcosM?: number
  areaAnelHa?: number
  perimetroAnelM?: number
  /** Erro relativo contra o rodapé da planta (área do contorno desenhado). */
  erroAreaPct?: number
  erroPerimetroPct?: number
  metrosPorPixel?: number
  aproximado: true
}

const A = 6378137.0
const F = 1 / 298.257222101
const E2 = F * (2 - F)

/** Metros por grau de lat/long na latitude dada (SIRGAS 2000 ≈ GRS80). */
export function metrosPorGrau(latGraus: number): { lat: number; lon: number } {
  const phi = (latGraus * Math.PI) / 180
  const s = Math.sin(phi)
  const w = 1 - E2 * s * s
  const N = A / Math.sqrt(w)
  const M = (A * (1 - E2)) / (w * Math.sqrt(w))
  return { lat: (Math.PI / 180) * M, lon: (Math.PI / 180) * N * Math.cos(phi) }
}

/** "-62°41'11,257\"" -> -62.68646... (aceita ponto ou vírgula, aspas simples/duplas/′″). */
export function dmsParaGraus(s: string): number | null {
  const m = /(-)?\s*(\d{1,3})\s*[°º]\s*(\d{1,2})\s*['′’]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”]|'')?/.exec(s)
  if (!m) return null
  const v = Number(m[2]) + Number(m[3]) / 60 + Number(m[4].replace(",", ".")) / 3600
  return m[1] ? -v : v
}

/** Rótulos da grade no texto (OCR do desenho): separa longitudes (|graus| >= 34) de latitudes. */
export function lerRotulosGrade(texto: string): { lons: number[]; lats: number[] } {
  const vistos = new Set<number>()
  const lons: number[] = []
  const lats: number[] = []
  for (const m of texto.matchAll(/-?\s*\d{1,3}\s*[°º]\s*\d{1,2}\s*['′’]\s*\d{1,2}(?:[.,]\d+)?\s*(?:["″”]|'')?/g)) {
    const v = dmsParaGraus(m[0])
    if (v === null) continue
    const k = Math.round(v * 1e7)
    if (vistos.has(k)) continue
    vistos.add(k)
    ;(Math.abs(v) >= 34 ? lons : lats).push(v)
  }
  lons.sort((a, b) => a - b)
  lats.sort((a, b) => a - b)
  return { lons, lats }
}

function cinza(img: Imagem, i: number): number {
  const d = img.dados
  if (img.canais === 1) return d[i]
  const o = i * img.canais
  return (d[o] + d[o + 1] + d[o + 2]) / 3
}
const vermelho = (img: Imagem, i: number) => {
  if (img.canais === 1) return false
  const o = i * img.canais, d = img.dados
  return d[o] - d[o + 2] > 100 && d[o + 1] < 120
}
const verde = (img: Imagem, i: number) => {
  if (img.canais === 1) return false
  const o = i * img.canais, d = img.dados
  return Math.abs(d[o] - 80) < 24 && Math.abs(d[o + 1] - 192) < 24 && Math.abs(d[o + 2] - 80) < 24
}

function agrupar(pts: PontoPx[], raio: number): PontoPx[] {
  const grupos: { sx: number; sy: number; n: number }[] = []
  for (const p of pts) {
    const g = grupos.find((g) => Math.hypot(g.sx / g.n - p.x, g.sy / g.n - p.y) <= raio)
    if (g) { g.sx += p.x; g.sy += p.y; g.n++ } else grupos.push({ sx: p.x, sy: p.y, n: 1 })
  }
  return grupos.map((g) => ({ x: g.sx / g.n, y: g.sy / g.n }))
}

/** Cruzes da grade: pixel escuro com traço horizontal e vertical de 20 a 44 px (moldura e linhas longas ficam de fora). */
export function detectarCruzes(img: Imagem): PontoPx[] {
  const { largura: W, altura: H } = img
  const escuro = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) escuro[i] = cinza(img, i) < 150 && !verde(img, i) && !vermelho(img, i) ? 1 : 0
  const cand: PontoPx[] = []
  for (let y = 24; y < H - 24; y++) {
    for (let x = 24; x < W - 24; x++) {
      if (!escuro[y * W + x]) continue
      let l = 0, r = 0, u = 0, d = 0
      while (l < 50 && escuro[y * W + x - l - 1]) l++
      while (r < 50 && escuro[y * W + x + r + 1]) r++
      while (u < 50 && escuro[(y - u - 1) * W + x]) u++
      while (d < 50 && escuro[(y + d + 1) * W + x]) d++
      const h = l + r + 1, v = u + d + 1
      if (h >= 20 && h <= 44 && v >= 20 && v <= 44 && Math.abs(l - r) <= 3 && Math.abs(u - d) <= 3) cand.push({ x, y })
    }
  }
  return agrupar(cand, 5)
}

/** Calibra a imagem: cruzes ordenadas x/y x rótulos de longitude/latitude (mesma quantidade e mesmo passo). */
export function calibrar(cruzes: PontoPx[], lons: number[], lats: number[]): Calibracao | null {
  const uniq = (v: number[]) => {
    const s = [...v].sort((a, b) => a - b)
    const out: number[] = []
    for (const n of s) if (!out.length || n - out[out.length - 1] > 6) out.push(n)
    return out
  }
  const xs = uniq(cruzes.map((c) => c.x))
  const ys = uniq(cruzes.map((c) => c.y))
  if (xs.length < 2 || ys.length < 2 || lons.length < 2 || lats.length < 2) return null
  // Rótulos podem faltar nas bordas: só usa quando a contagem bate (grade completa).
  if (xs.length !== lons.length || ys.length !== lats.length) return null
  const reg = (px: number[], g: number[]) => {
    const n = px.length
    const mx = px.reduce((a, b) => a + b, 0) / n, my = g.reduce((a, b) => a + b, 0) / n
    let sxy = 0, sxx = 0
    for (let i = 0; i < n; i++) { sxy += (px[i] - mx) * (g[i] - my); sxx += (px[i] - mx) ** 2 }
    const k = sxy / sxx
    return { k, b: my - k * mx }
  }
  const rx = reg(xs, lons)
  const ry = reg([...ys].reverse(), lats) // y cresce para baixo; lat cresce para cima
  // Pixels quadrados em graus (plate carrée): passos devem ser iguais (±2%).
  const kx = Math.abs(rx.k), ky = Math.abs(ry.k)
  if (Math.abs(kx - ky) / Math.max(kx, ky) > 0.02) return null
  const x0 = xs[Math.floor(xs.length / 2)], y0 = ys[Math.floor(ys.length / 2)]
  return { x0, y0, lon0: rx.k * x0 + rx.b, lat0: ry.k * y0 + ry.b, grausPorPxLon: rx.k, grausPorPxLat: ry.k }
}

export function pixelParaGeo(c: Calibracao, p: PontoPx): { lon: number; lat: number } {
  return { lon: c.lon0 + (p.x - c.x0) * c.grausPorPxLon, lat: c.lat0 + (p.y - c.y0) * c.grausPorPxLat }
}

/** Marcos: ponto escuro central (3-8 px) cercado por anel branco e anel escuro (raio ~7 px). */
export function detectarMarcos(img: Imagem): PontoPx[] {
  const { largura: W, altura: H } = img
  const mask = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) mask[i] = cinza(img, i) < 70 && !verde(img, i) && !vermelho(img, i) ? 1 : 0
  const visto = new Uint8Array(W * H)
  const out: PontoPx[] = []
  const claro = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && cinza(img, y * W + x) > 200
  const escuro = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && cinza(img, y * W + x) < 110
  for (let y0 = 12; y0 < H - 12; y0++) {
    for (let x0 = 12; x0 < W - 12; x0++) {
      const s = y0 * W + x0
      if (!mask[s] || visto[s]) continue
      const pilha = [s]
      visto[s] = 1
      let n = 0, minx = x0, maxx = x0, miny = y0, maxy = y0
      while (pilha.length && n < 400) {
        const p = pilha.pop()!
        const px = p % W, py = (p - px) / W
        n++
        if (px < minx) minx = px; if (px > maxx) maxx = px; if (py < miny) miny = py; if (py > maxy) maxy = py
        for (const q of [p - 1, p + 1, p - W, p + W]) {
          if (q >= 0 && q < W * H && mask[q] && !visto[q]) { visto[q] = 1; pilha.push(q) }
        }
      }
      const w = maxx - minx + 1, h = maxy - miny + 1
      if (w < 3 || w > 9 || h < 3 || h > 9 || Math.abs(w - h) > 2) continue
      const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2
      // assinatura: em 16 direções, ~4,5 px é claro e ~7,5 px é escuro (anel)
      let ok = 0
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8
        const c = Math.cos(a), sn = Math.sin(a)
        const r1 = claro(Math.round(cx + 4.5 * c), Math.round(cy + 4.5 * sn))
        let anel = false
        for (let r = 6; r <= 9 && !anel; r += 0.5) anel = escuro(Math.round(cx + r * c), Math.round(cy + r * sn))
        if (r1 && anel) ok++
      }
      if (ok >= 12) out.push({ x: cx, y: cy })
    }
  }
  return agrupar(out, 4)
}

function areaPerimetroM(pts: { x: number; y: number }[]) {
  let s = 0, per = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length]
    s += a.x * b.y - b.x * a.y
    per += Math.hypot(a.x - b.x, a.y - b.y)
  }
  return { areaM2: Math.abs(s) / 2, perimetroM: per }
}

/** Área/perímetro do contorno verde (linha do imóvel), por linhas de varredura: robusto a rótulos e à "cauda" estreita. */
export function medirContornoVerde(img: Imagem, c: Calibracao): { areaHa: number; perimetroM: number; esquerda: PontoPx[]; direita: PontoPx[] } | null {
  const { largura: W, altura: H } = img
  const m = metrosPorGrau(c.lat0)
  const mx = Math.abs(c.grausPorPxLon) * m.lon, my = Math.abs(c.grausPorPxLat) * m.lat
  const L: number[] = [], R: number[] = [], Y: number[] = []
  for (let y = 0; y < H; y++) {
    let a = -1, b = -1
    for (let x = 0; x < W; x++) if (verde(img, y * W + x)) { if (a < 0) a = x; b = x }
    if (a >= 0) { L.push(a + 1); R.push(b - 1); Y.push(y) } // centro da linha (traço verde ~2 px)
  }
  if (Y.length < 50) return null
  // Rótulos (halo branco) e a marca d'água vermelha escondem trechos da linha: troca os extremos
  // que fogem da tendência local (mediana de ±30 linhas) por essa tendência.
  const mediana = (v: number[], i: number, j = 40) => {
    const w = v.slice(Math.max(0, i - j), Math.min(v.length, i + j + 1)).sort((a, b) => a - b)
    return w[Math.floor(w.length / 2)]
  }
  // Duas passadas: a segunda limpa o que a primeira deixou perto de trechos escondidos.
  const limpar = (v: number[]) => {
    let cur = v
    // Cantos do topo e da base que a limpeza achata são recuperados depois, a partir dos marcos.
    for (let k = 0; k < 2; k++) cur = cur.map((x, i) => (Math.abs(x - mediana(cur, i)) > 3 ? mediana(cur, i) : x))
    return cur
  }
  const L2 = limpar(L)
  const R2 = limpar(R)
  let areaPx = 0
  for (let i = 0; i < Y.length; i++) areaPx += Math.max(0, R2[i] - L2[i])
  let per = 0
  // Perímetro pelas bordas suavizadas (a cada 30 linhas, sem o ruído das hachuras).
  const passo = 30
  for (let i = passo; i < Y.length + passo - 1; i += passo) {
    const a = Math.min(i, Y.length - 1), b = Math.max(0, a - passo)
    const dy = (Y[a] - Y[b]) * my
    per += Math.hypot((L2[a] - L2[b]) * mx, dy) + Math.hypot((R2[a] - R2[b]) * mx, dy)
    if (a === Y.length - 1) break
  }
  per += (R2[0] - L2[0]) * mx + (R2[R2.length - 1] - L2[L2.length - 1]) * mx
  return {
    areaHa: (areaPx * mx * my) / 1e4,
    perimetroM: per,
    esquerda: L2.map((x, i) => ({ x, y: Y[i] })),
    direita: R2.map((x, i) => ({ x, y: Y[i] })),
  }
}


/** Douglas-Peucker em polilinha aberta (pixels). */
export function simplificar(pts: PontoPx[], eps: number): PontoPx[] {
  if (pts.length < 3) return pts
  const manter = new Uint8Array(pts.length)
  manter[0] = manter[pts.length - 1] = 1
  const pilha: [number, number][] = [[0, pts.length - 1]]
  while (pilha.length) {
    const [a, b] = pilha.pop()!
    const A = pts[a], B = pts[b]
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1
    let maxD = 0, idx = -1
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (pts[i].x - A.x) - dx * (pts[i].y - A.y)) / len
      if (d > maxD) { maxD = d; idx = i }
    }
    if (idx >= 0 && maxD > eps) { manter[idx] = 1; pilha.push([a, idx], [idx, b]) }
  }
  return pts.filter((_, i) => manter[i])
}

/** Anel do imóvel: borda esquerda (de cima para baixo) + borda direita (de baixo para cima), com os cantos presos nos marcos. */
export function poligonoDoContorno(esquerda: PontoPx[], direita: PontoPx[], marcos: PontoPx[], eps = 4, raioMarco = 10): PontoPx[] {
  const anel = [...simplificar(esquerda, eps), ...simplificar(direita, eps).reverse()]
  const naoPresos: PontoPx[] = []
  for (const m of marcos) {
    let melhor = -1, d = raioMarco
    anel.forEach((p, i) => { const dd = Math.hypot(p.x - m.x, p.y - m.y); if (dd < d) { d = dd; melhor = i } })
    if (melhor >= 0) anel[melhor] = { x: m.x, y: m.y }
    else naoPresos.push(m)
  }
  // Marco que ficou fora dos cantos: entra na aresta mais próxima (até 30 px), se houver.
  for (const m of naoPresos) {
    let melhor = -1, d = 30
    for (let i = 0; i < anel.length; i++) {
      const a = anel[i], b = anel[(i + 1) % anel.length]
      const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1
      const t = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.y - a.y) * dy) / len2))
      const dd = Math.hypot(m.x - (a.x + t * dx), m.y - (a.y + t * dy))
      if (dd < d) { d = dd; melhor = i }
    }
    if (melhor >= 0) anel.splice(melhor + 1, 0, { x: m.x, y: m.y })
  }
  const out: PontoPx[] = []
  for (const p of anel) if (!out.length || Math.hypot(p.x - out[out.length - 1].x, p.y - out[out.length - 1].y) > 1.5) out.push(p)
  while (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 1.5) out.pop()
  return out
}

/** Fluxo completo. `rotulos` vêm do OCR da imagem da grade; `rodape` da planta (área/perímetro oficiais). */
export function gerarCroqui(img: Imagem, rotulos: { lons: number[]; lats: number[] }, rodape: { areaHa?: number; perimetroM?: number } = {}): ResultadoCroqui {
  const falha = (motivo: string): ResultadoCroqui => ({ ok: false, motivo, marcos: [], vertices: [], confiavel: false, aproximado: true })
  const cruzes = detectarCruzes(img)
  if (cruzes.length < 4) return falha("Grade lat/long não encontrada na imagem.")
  const cal = calibrar(cruzes, rotulos.lons, rotulos.lats)
  if (!cal) return falha("Não foi possível calibrar a imagem pelos rótulos da grade.")
  const m = metrosPorGrau(cal.lat0)
  const mx = Math.abs(cal.grausPorPxLon) * m.lon, my = Math.abs(cal.grausPorPxLat) * m.lat
  const px = detectarMarcos(img)
  const marcos: MarcoCroqui[] = px.map((p) => ({ px: p, ...pixelParaGeo(cal, p) }))
  const contorno = medirContornoVerde(img, cal)
  // Marcos dentro do quadro do contorno, em ordem angular ao redor do centroide.
  const cx = marcos.reduce((a, b) => a + b.px.x, 0) / (marcos.length || 1)
  const cy = marcos.reduce((a, b) => a + b.px.y, 0) / (marcos.length || 1)
  const ordenados = [...marcos].sort((p, q) => Math.atan2(p.px.y - cy, p.px.x - cx) - Math.atan2(q.px.y - cy, q.px.x - cx))
  const mm = areaPerimetroM(ordenados.map((p) => ({ x: p.px.x * mx, y: p.px.y * my })))
  const r: ResultadoCroqui = {
    ok: marcos.length >= 3 && !!contorno,
    marcos: ordenados,
    vertices: contorno ? poligonoDoContorno(contorno.esquerda, contorno.direita, px).map((p) => ({ px: p, ...pixelParaGeo(cal, p) })) : [],
    confiavel: false,
    metrosPorPixel: (mx + my) / 2,
    areaMarcosHa: mm.areaM2 / 1e4,
    perimetroMarcosM: mm.perimetroM,
    areaContornoHa: contorno?.areaHa,
    perimetroContornoM: contorno?.perimetroM,
    aproximado: true,
  }
  if (!r.ok) r.motivo = marcos.length < 3 ? "Marcos não encontrados na imagem." : "Contorno do imóvel não encontrado."
  if (r.vertices.length >= 3) {
    // Conferência pelo anel final (é o que vira vértice do projeto).
    const anel = areaPerimetroM(r.vertices.map((p) => ({ x: p.px.x * mx, y: p.px.y * my })))
    r.areaAnelHa = anel.areaM2 / 1e4
    r.perimetroAnelM = anel.perimetroM
    if (rodape.areaHa) r.erroAreaPct = ((r.areaAnelHa - rodape.areaHa) / rodape.areaHa) * 100
    if (rodape.perimetroM) r.erroPerimetroPct = ((r.perimetroAnelM - rodape.perimetroM) / rodape.perimetroM) * 100
  }
  r.confiavel = r.ok && r.vertices.length >= 3 && r.erroPerimetroPct != null && r.erroAreaPct != null
    && Math.abs(r.erroPerimetroPct) <= 5 && Math.abs(r.erroAreaPct) <= 15
  return r
}
