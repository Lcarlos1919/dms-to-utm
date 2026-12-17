// Testes do motor de memoriais com coordenadas (lib/topocad) usando as fixtures sintéticas.
// Rode com: pnpm run test:topocad
import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { processarTexto, recalcularGeometria } = require("../../.test-build/topocad/motor.js")
const { lerMemorial } = require("../../.test-build/vertix-core/memorial.js")
const fixture = (nome) => readFileSync(new URL(`./__fixtures__/${nome}`, import.meta.url), "utf8")

test("memorial SIGEF sintético: 6 vértices, fuso 20S, polígono fechado", () => {
  const r = processarTexto(fixture("memorial_sintetico_01.txt"))
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 6)
  assert.equal(r.crs.fuso, 20)
  assert.equal(r.crs.hemisferio, "S")
  assert.equal(r.crs.epsg, 31980)
  assert.equal(r.geometria.poligonoFechado, true)
  assert.ok(Math.abs(r.geometria.areaM2 - 903005.218) < 0.01)
  assert.equal(r.vertices[0].codigo, "ABCD-V-0001")
  assert.equal(r.vertices[5].vante, "ABCD-V-0001")
})

test("quebras de linha e Unicode (′ ″ º) não mudam o resultado", () => {
  const base = processarTexto(fixture("memorial_sintetico_01.txt"))
  for (const f of ["memorial_sintetico_01_quebra_linha.txt", "memorial_sintetico_01_unicode.txt"]) {
    const r = processarTexto(fixture(f))
    assert.equal(r.ok, true, f)
    assert.equal(r.vertices.length, base.vertices.length, f)
    r.vertices.forEach((v, i) => {
      assert.ok(Math.abs(v.este - base.vertices[i].este) < 1e-6, `${f} ${v.codigo} E`)
      assert.ok(Math.abs(v.norte - base.vertices[i].norte) < 1e-6, `${f} ${v.codigo} N`)
    })
  }
})

test("sem vértices: erro NENHUM_VERTICE e não vira memorial por azimute", () => {
  const texto = fixture("memorial_sintetico_02_sem_vertices.txt")
  const r = processarTexto(texto)
  assert.equal(r.ok, false)
  assert.equal(r.erro.codigo, "NENHUM_VERTICE")
  assert.ok(lerMemorial(texto).segmentos.length < 3)
})

test("PDF sem texto: PDF_SEM_TEXTO", () => {
  const r = processarTexto(fixture("memorial_sintetico_02b_vazio.txt"))
  assert.equal(r.ok, false)
  assert.equal(r.erro.codigo, "PDF_SEM_TEXTO")
})

test("poligonal aberta gera aviso POLIGONO_ABERTO", () => {
  const r = processarTexto(fixture("memorial_sintetico_03_aberto.txt"))
  assert.equal(r.ok, true)
  assert.equal(r.geometria.poligonoFechado, false)
  assert.ok(r.avisos.some((a) => a.codigo === "POLIGONO_ABERTO"))
})

test("recalcular depois de editar um vértice ignora a divergência de distâncias", () => {
  const r = processarTexto(fixture("memorial_sintetico_01.txt"))
  const editados = r.vertices.map((v, i) => (i === 2 ? { ...v, este: v.este + 1, editado: true } : v))
  const g = recalcularGeometria(editados)
  assert.equal(g.geometria.divergenciaMaxDistanciaM, null)
  assert.ok(Math.abs(g.geometria.areaM2 - r.geometria.areaM2) > 0.1)
})

test("memorial SIGEF com duas partes: processa a parte escolhida e avisa, sem juntar as tabelas", () => {
  const um = fixture("memorial_sintetico_01.txt")
  const dois = um + "\n" + um.replaceAll("ABCD-V-", "WXYZ-V-")
  const r1 = processarTexto(dois)
  assert.equal(r1.ok, true)
  assert.equal(r1.vertices.length, 6)
  assert.equal(r1.vertices[0].codigo, "ABCD-V-0001")
  assert.equal(r1.geometria.poligonoFechado, true)
  assert.ok(r1.avisos.some((a) => a.codigo === "MEMORIAL_MULTIPARTE"))
  const r2 = processarTexto(dois, { parte: 2 })
  assert.equal(r2.vertices[0].codigo, "WXYZ-V-0001")
  assert.deepEqual(r1.partes, { total: 2, escolhida: 1 })
  assert.deepEqual(r2.partes, { total: 2, escolhida: 2 })
  assert.equal(processarTexto(um).partes, undefined)
  assert.ok(!processarTexto(um).avisos.some((a) => a.codigo === "MEMORIAL_MULTIPARTE"))
})

test("prosa com coordenadas UTM e datum SIRGAS 2000 + WGS 84: lê com aviso e fuso do meridiano central", () => {
  const r = processarTexto(fixture("memorial_prosa_utm_wgs_sirgas.txt"))
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 4)
  assert.equal(r.crs.fuso, 23)
  assert.ok(Math.abs(r.geometria.areaM2 - 10000) < 1)
  const codigos = r.avisos.map((a) => a.codigo)
  assert.ok(codigos.includes("DATUM_MISTO"))
  assert.ok(codigos.includes("COORDENADAS_UTM_LIDAS"))
})

test("prosa UTM multiparte (vértice/marco, formato BR) separa os perímetros", () => {
  const texto = fixture("memorial_prosa_utm_br_multiparte.txt")
  const p1 = processarTexto(texto)
  assert.equal(p1.ok, true)
  assert.equal(p1.partes.total, 2)
  assert.ok(Math.abs(p1.geometria.areaM2 - 10000) < 1)
  const p2 = processarTexto(texto, { parte: 2 })
  assert.equal(p2.ok, true)
  assert.equal(p2.vertices.length, 4)
  assert.ok(Math.abs(p2.geometria.areaM2 - 10000) < 1)
})

test("datums realmente conflitantes (SIRGAS 2000 + SAD69) continuam bloqueados", () => {
  const r = processarTexto("Datum SIRGAS 2000. Datum SAD69.\nvértice A, de coordenadas N 7806637.91 m e E 800783.23 m")
  assert.equal(r.ok, false)
  assert.equal(r.erro.codigo, "PARAMETROS_INCOMPATIVEIS")
})

test("regressão real: Curvelo-MG 2019 (SIRGAS 2000 + WGS 84, MC -45, N/E em prosa)", () => {
  const r = processarTexto(fixture("real_mg_curvelo_2019_utm_datum_misto.txt"))
  assert.equal(r.ok, true)
  assert.equal(r.crs.fuso, 23)
  assert.equal(r.vertices.length, 632)
  assert.equal(r.geometria.poligonoFechado, true)
})

test("regressão real: Caratinga-MG 2024 (APPs, 4 perímetros, zone 23S, N/E em prosa)", () => {
  const texto = fixture("real_mg_caratinga_2024_app_multiparte.txt")
  const esperado = [[217, 42674.86], [566, 58337.75]]
  esperado.forEach(([n, area], i) => {
    const r = processarTexto(texto, { parte: i + 1 })
    assert.equal(r.ok, true)
    assert.equal(r.vertices.length, n)
    assert.ok(Math.abs(r.geometria.areaM2 - area) / area < 0.001, `parte ${i + 1}`)
  })
})

// ---- Camada de colunas (Diário Oficial, 2 colunas intercaladas) ----
const { processarPaginas } = require("../../.test-build/topocad/motor.js")
const { reconstruirLinhas } = require("../../.test-build/topocad/texto.js")
const { reconstruirLinhasColunas } = require("../../.test-build/topocad/colunas.js")

const br = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ".").replace(/\.(\d\d)$/, ",$1")
/** Texto corrido no estilo do Diário Oficial (marcos M-nnn, N/E UTM sem fuso), sintético. */
function memorialDiario(inicio, qtd) {
  const partes = []
  for (let i = 0; i < qtd; i++) {
    const n = 9732400 + Math.round(Math.sin(i / 5) * 120) + i * 3
    const e = 822800 - i * 11
    partes.push(`até o marco M-${inicio + i}, de coordenada N = ${br(n).replace(/,(\d\d)$/, ",$1")}m e E = ${br(e)}m; ${(20 + i).toFixed(2).replace(".", ",")} m e azimute plano ${250 + (i % 30)}°10’${10 + (i % 40)}” `)
  }
  return partes.join("")
}
/** Posiciona as palavras em duas colunas (mesma altura de linha nas duas), como o PDF do Diário. */
function paginaDuasColunas(texto, largura = 62) {
  const palavras = texto.split(/\s+/)
  const linhas = []
  let atual = ""
  for (const w of palavras) {
    if ((atual + " " + w).trim().length > largura) { linhas.push(atual); atual = w } else atual = (atual + " " + w).trim()
  }
  if (atual) linhas.push(atual)
  const porColuna = Math.ceil(linhas.length / 2)
  const itens = []
  linhas.forEach((l, i) => {
    const col = i < porColuna ? 0 : 1
    const y = 800 - (col === 0 ? i : i - porColuna) * 11
    // cada linha vira alguns trechos (como o pdf.js entrega)
    const ws = l.split(" ")
    for (let k = 0; k < ws.length; k += 4) itens.push({ texto: ws.slice(k, k + 4).join(" "), x: (col === 0 ? 40 : 320) + ws.slice(0, k).join(" ").length * 4.5 + (k ? 4 : 0), y })
  })
  return itens
}

test("Diário Oficial em 2 colunas: lido pela camada de colunas, com avisos de fuso e leitura parcial", () => {
  const itens = paginaDuasColunas(memorialDiario(247, 60))
  // sem a camada, as colunas se misturam: não pode sair o mesmo resultado
  const comum = processarTexto(reconstruirLinhas(itens).join("\n"))
  assert.ok(!comum.ok || comum.vertices.length !== 60 || comum.vertices.some((v, i) => Math.abs(v.este - 0) < 0 || v.codigo !== `M-${247 + i}`))
  const r = processarPaginas([itens])
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 60)
  assert.equal(r.vertices[0].codigo, "M-247")
  assert.equal(r.vertices[59].codigo, "M-306")
  const codigos = r.avisos.map((a) => a.codigo)
  for (const c of ["COLUNAS_REORDENADAS", "FUSO_ASSUMIDO", "LEITURA_PARCIAL"]) assert.ok(codigos.includes(c), c)
  assert.ok(r.crs.fuso >= 21 && r.crs.fuso <= 23)
})

test("página de uma coluna não é tratada como colunas", () => {
  const linhas = fixture("memorial_sintetico_01.txt").split("\n")
  // trechos soltos com x pelo comprimento acumulado do texto (como num texto corrido real)
  const itens = linhas.flatMap((l, i) => {
    let x = 40
    return l.split(/(?<=[,;.])\s+/).map((t) => { const it = { texto: t, x, y: 800 - i * 11 }; x += t.length * 5 + 3; return it })
  })
  assert.equal(reconstruirLinhasColunas(itens).colunas, 1)
})

// ---- Camada de correlação (lados escritos x coordenadas, sequência, totais) ----
const { correlacionarUtm, conferirTotais, totaisDeclarados } = require("../../.test-build/topocad/correlacao.js")
const { coordenadasUtmDoTexto } = require("../../.test-build/topocad/prosa-utm.js")

const dms = (g) => { const d = Math.floor(g), m = Math.floor((g - d) * 60), s = Math.round(((g - d) * 60 - m) * 60); return `${d}°${String(m).padStart(2, "0")}’${String(s).padStart(2, "0")}”` }
/** Memorial sintético com lados consistentes (distância e azimute plano entre marcos). */
function memorialComLados(qtd, { pular = [], corromper = null } = {}) {
  let e = 822800, n = 9732400
  let t = "SIRGAS 2000 "
  for (let i = 0; i < qtd; i++) {
    const cod = 300 + i
    const ee = corromper === cod ? e + 100 : e // dígito mal lido em UM marco
    if (!pular.includes(cod)) t += `até o marco M-${cod}, de coordenada N = ${br(n)}m e E = ${br(ee)}m; `
    const dist = 40 + (i % 7) * 3, az = 250 + (i % 20) * 3.1
    e += dist * Math.sin(az * Math.PI / 180); n += dist * Math.cos(az * Math.PI / 180)
    t += `${dist.toFixed(2).replace(".", ",")} m e azimute plano ${dms(az)} `
  }
  return t
}

test("correlação: coordenada com dígito mal lido é corrigida pelos lados vizinhos", () => {
  const t = memorialComLados(12, { corromper: 305 })
  const { partes, relatorio } = correlacionarUtm(t, coordenadasUtmDoTexto(t))
  assert.equal(relatorio.reparos.length, 1)
  assert.equal(relatorio.reparos[0].codigo, "M-305")
  const limpo = memorialComLados(12)
  const ref = coordenadasUtmDoTexto(limpo)[0].find((v) => v.codigo === "M-305")
  const got = partes[0].find((v) => v.codigo === "M-305")
  assert.ok(Math.abs(got.este - ref.este) < 0.1 && Math.abs(got.norte - ref.norte) < 0.1)
})

test("correlação: lados conferem sem reparo e lacuna na sequência é apontada", () => {
  const t = memorialComLados(10, { pular: [304] })
  const { relatorio } = correlacionarUtm(t, coordenadasUtmDoTexto(t))
  assert.deepEqual(relatorio.lacunas, ["M-304"])
  assert.equal(relatorio.reparos.length, 0)
  const ok = correlacionarUtm(memorialComLados(10), coordenadasUtmDoTexto(memorialComLados(10))).relatorio
  assert.equal(ok.divergentes.length, 0)
  assert.ok(ok.conferem >= 8)
})

test("correlação: totais declarados x calculados", () => {
  assert.deepEqual(totaisDeclarados("Área (ha): 39,6069 Perímetro (m): 2.310,50 m"), { areaHa: 39.6069, perimetroM: 2310.5 })
  assert.equal(conferirTotais("Área de 10,0000 ha", { areaHa: 10.001, perimetroM: 1, fechado: true }).length, 0)
  assert.equal(conferirTotais("Área de 10,0000 ha", { areaHa: 12, perimetroM: 1, fechado: true }).length, 1)
  assert.equal(conferirTotais("Área de 10,0000 ha", { areaHa: 12, perimetroM: 1, fechado: false }).length, 0)
})
