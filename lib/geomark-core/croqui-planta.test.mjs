// Croqui aproximado da planta Sigef. Imagem 100% sintética (sem dados reais): grade, marcos e contorno desenhados aqui.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { dmsParaGraus, lerRotulosGrade, detectarCruzes, calibrar, detectarMarcos, gerarCroqui, metrosPorGrau } = require("../../.test-build/geomark-core/croqui-planta.js")

const W = 900, H = 1000
const GRAUS_POR_PX = 5.73 / 3600 / 339 // 5,73" a cada 339 px
const LON0 = -62.6865, LAT0 = -11.7075 // centro da cruz central (px 450,500)
const geo = (px, py) => ({ lon: LON0 + (px - 450) * GRAUS_POR_PX, lat: LAT0 - (py - 500) * GRAUS_POR_PX })

function desenhar(poligono) {
  const d = new Uint8Array(W * H * 3).fill(242)
  const pix = (x, y, r, g, b) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 3; d[o] = r; d[o + 1] = g; d[o + 2] = b }
  const disco = (cx, cy, r, cor) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) pix(cx + x, cy + y, ...cor) }
  for (const gx of [111, 450, 789]) for (const gy of [161, 500, 839]) { for (let k = -15; k <= 15; k++) { pix(gx + k, gy, 0, 0, 0); pix(gx, gy + k, 0, 0, 0) } }
  // contorno: linhas verdes de 2 px
  for (let i = 0; i < poligono.length; i++) {
    const a = poligono[i], b = poligono[(i + 1) % poligono.length]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)
    for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; pix(x, y, 80, 192, 80); pix(x + 1, y, 80, 192, 80) }
  }
  // marcos: anel escuro, miolo claro, ponto escuro
  for (const [x, y] of poligono) { disco(x, y, 8, [20, 20, 20]); disco(x, y, 6, [255, 255, 255]); disco(x, y, 2, [0, 0, 0]) }
  return { largura: W, altura: H, canais: 3, dados: d }
}

const ROT = { lons: [LON0 - 339 * GRAUS_POR_PX, LON0, LON0 + 339 * GRAUS_POR_PX], lats: [LAT0 - 339 * GRAUS_POR_PX, LAT0, LAT0 + 339 * GRAUS_POR_PX] }

test("rótulos da grade: separa longitudes e latitudes e converte DMS", () => {
  assert.ok(Math.abs(dmsParaGraus("-62°41'11,257\"") - -62.686460) < 1e-6)
  const r = lerRotulosGrade("-62°41'16,987\" -62°41'11,257\" -62°41'05,527\" -11°42'21,385\" -11°42'27,115\" -11°42'32,845\" -62°41'11,257\"")
  assert.equal(r.lons.length, 3)
  assert.equal(r.lats.length, 3)
  assert.ok(r.lons[0] < r.lons[2] && r.lats[0] < r.lats[2])
})

test("detecta as 9 cruzes e calibra (px quadrado, ~0,5 m/px)", () => {
  const img = desenhar([[300, 250], [420, 230], [520, 700], [460, 720]])
  const c = detectarCruzes(img)
  assert.equal(c.length, 9)
  const cal = calibrar(c, ROT.lons, ROT.lats)
  assert.ok(cal)
  assert.ok(Math.abs(cal.lon0 - LON0) < 1e-6 && Math.abs(cal.lat0 - LAT0) < 1e-6)
  const m = metrosPorGrau(LAT0)
  assert.ok(Math.abs(Math.abs(cal.grausPorPxLat) * m.lat - 0.52) < 0.02)
})

test("não calibra quando os rótulos não batem com a grade", () => {
  const img = desenhar([[300, 250], [420, 230], [520, 700], [460, 720]])
  assert.equal(calibrar(detectarCruzes(img), ROT.lons.slice(0, 2), ROT.lats), null)
})

test("acha os marcos com erro de posição menor que 1 px", () => {
  const poli = [[300, 250], [420, 230], [520, 700], [460, 720]]
  const marcos = detectarMarcos(desenhar(poli))
  assert.equal(marcos.length, 4)
  for (const [x, y] of poli) assert.ok(marcos.some((p) => Math.hypot(p.x - x, p.y - y) < 1), `marco ${x},${y}`)
})

test("croqui: compara área e perímetro com o rodapé e vem sempre marcado como aproximado", () => {
  const poli = [[300, 250], [420, 230], [520, 700], [460, 720]]
  const m = metrosPorGrau(LAT0)
  const mx = GRAUS_POR_PX * m.lon, my = GRAUS_POR_PX * m.lat
  let s = 0, per = 0
  for (let i = 0; i < 4; i++) { const a = poli[i], b = poli[(i + 1) % 4]; s += a[0] * mx * b[1] * my - b[0] * mx * a[1] * my; per += Math.hypot((a[0] - b[0]) * mx, (a[1] - b[1]) * my) }
  const r = gerarCroqui(desenhar(poli), ROT, { areaHa: Math.abs(s) / 2 / 1e4, perimetroM: per })
  assert.equal(r.ok, true)
  assert.equal(r.aproximado, true)
  assert.equal(r.marcos.length, 4)
  assert.equal(r.confiavel, true)
  assert.ok(r.vertices.length >= 4 && r.vertices.length <= 12, `vértices ${r.vertices.length}`)
  for (const [x, y] of poli) assert.ok(r.vertices.some((v) => Math.hypot(v.px.x - x, v.px.y - y) < 1.5), `vértice ${x},${y}`)
  assert.ok(Math.abs(r.erroPerimetroPct) < 3, `perímetro ${r.erroPerimetroPct}`)
  assert.ok(Math.abs(r.erroAreaPct) < 5, `área ${r.erroAreaPct}`)
  const p0 = geo(300, 250)
  assert.ok(r.marcos.some((p) => Math.abs(p.lon - p0.lon) < 3e-6 && Math.abs(p.lat - p0.lat) < 3e-6))
})

test("rodapé muito diferente do desenho: croqui não é confiável (não vira projeto)", () => {
  const poli = [[300, 250], [420, 230], [520, 700], [460, 720]]
  const r = gerarCroqui(desenhar(poli), ROT, { areaHa: 9, perimetroM: 3000 })
  assert.equal(r.ok, true)
  assert.equal(r.confiavel, false)
  const semRodape = gerarCroqui(desenhar(poli), ROT, {})
  assert.equal(semRodape.confiavel, false)
})

test("imagem sem grade: falha com motivo, sem inventar pontos", () => {
  const r = gerarCroqui({ largura: 200, altura: 200, canais: 3, dados: new Uint8Array(200 * 200 * 3).fill(242) }, ROT)
  assert.equal(r.ok, false)
  assert.equal(r.marcos.length, 0)
  assert.match(r.motivo, /Grade/)
})

test("aviso do croqui: diz que é aproximado, mostra as diferenças e pede o memorial", () => {
  const { avisoCroqui, ehCroqui, CODIGO_CROQUI } = require("../../.test-build/geomark-core/croqui-aviso.js")
  const a = avisoCroqui(-0.04, 0.98)
  assert.match(a, /CROQUI APROXIMADO/)
  assert.match(a, /-0,0%|\+?-?0,0%/)
  assert.match(a, /\+1,0%/)
  assert.match(a, /memorial descritivo/)
  assert.equal(ehCroqui({ error_code: CODIGO_CROQUI }), true)
  assert.equal(ehCroqui({ error_code: null }), false)
})
