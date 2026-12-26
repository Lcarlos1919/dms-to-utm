// Testes do motor de memoriais com coordenadas (lib/topocad) usando as fixtures sintéticas.
// Rode com: pnpm run test:topocad
import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { processarTexto, recalcularGeometria } = require("../../.test-build/topocad/motor.js")
const { lerMemorial } = require("../../.test-build/geomark-core/memorial.js")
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
  // 219 e 571: a leitura anterior perdia marcos cujo valor era cortado por número de página (E <pág.> valor); a área declarada da parte 1 é 4,2675 ha.
  const esperado = [[219, 42674.86], [571, 58337.75]]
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

// ---- Rodada 17/12/2026: classes de memorial em prosa UTM que falhavam em produção (fixtures sintéticas, sem dados reais) ----
const ptsQuadrado = (e0, n0, lado = 400) => [[e0, n0], [e0 + lado, n0], [e0 + lado, n0 + lado], [e0, n0 + lado]]
const brm = (v, dec = 4) => { const [i, d] = v.toFixed(dec).split("."); return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${d}` }
const extenso = ["um", "dois", "três", "quatro", "cinco", "seis"]

test("classe E-primeiro: ponto “n” (extenso), de coordenadas E = x e N = y, com cabeçalho de página no meio e número com vírgula e ponto", () => {
  const p = ptsQuadrado(236000, 7489000)
  let t = "ANEXO IV\nMEMORIAL DESCRITIVO\nPerímetro fechado, em coordenadas Projeção UTM - Datum SIRGAS 2000, no Estado de São Paulo:\nTem como ponto inicial o ponto “1” (um), de coordenadas E = " + brm(p[0][0]) + " e N = " + brm(p[0][1]) + ", situado na foz do córrego;\n"
  p.slice(1).forEach(([e, n], i) => {
    const id = i + 2
    t += `deste ponto segue em reta com azimute 90º00’00”, na extensão de 400,00 metros até encontrar o ponto “${id}”\n4\nANEXO IV\n___________________________\n(${extenso[id - 1]}), de coordenadas E =\n${brm(e)} e N = ${id === 3 ? brm(n).replace(",", ",.") : brm(n)}; `
  })
  t += "\nOutros: ANEXO IV\n___________________________\n4\nANEXO IV\n___________________________\n"
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 4)
  assert.equal(r.crs.fuso, 23) // UF citada x posição: São Paulo + este vértice => fuso 23
  assert.ok(Math.abs(r.geometria.areaM2 - 160000) < 5)
})

test("classe rótulo com espaço sem a palavra vértice: até o Pt 1568, de coordenadas N ... m e E ... m (ponto decimal)", () => {
  const p = ptsQuadrado(587000, 8597000, 300)
  let t = "MEMORIAL DESCRITIVO\nSubárea Teste\nMunicípio: Camaçari-BA\nDivisa com a linha de costa do município.\nInicia-se a descrição deste perímetro no vértice Pt0, de coordenadas N " + p[0][1].toFixed(6) + " m e E\n" + p[0][0].toFixed(6) + " m, com os seguintes azimute plano e distância:90°00'0.00'' e 300.00;\n"
  p.slice(1).forEach(([e, n], i) => { t += `deste, segue confrontando até o Pt ${1560 + i}, de coordenadas N ${n.toFixed(6)} m e E\n${e.toFixed(6)} m; ` })
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 4)
  assert.deepEqual(r.vertices.map((v) => v.codigo), ["Pt0", "Pt1560", "Pt1561", "Pt1562"])
  assert.equal(r.crs.fuso, 24) // BA com litoral no texto: o fuso mais a leste que cabe no estado
})

test("classe MC-001: marco com código MC não é meridiano central; par (N=...;E=...) entre parênteses", () => {
  const p = ptsQuadrado(685000, 8170000, 500)
  let t = "Goiânia - GO\nDELIMITAÇÃO\n\"Inicia-se no vértice denominado MC-001 (N=" + brm(p[0][1], 3) + ";E=" + brm(p[0][0], 3) + "), em limites com a rodovia, daí segue\n"
  p.slice(1).forEach(([e, n], i) => { t += `com azimute e distância de 90°00'00" - 500,00m, até o vértice MC-0${String(i + 2).padStart(2, "0")} (N=${brm(n, 3)};E=${brm(e, 3)}), confrontando com X, daí segue\n` })
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.equal(r.vertices.length, 4)
  assert.equal(r.vertices[0].codigo, "MC-001")
  const { parametroZonaDetectada } = require("../../.test-build/topocad/detectar-parametros.js")
  assert.equal(parametroZonaDetectada("vértice MC-045 (N=1;E=2) e MC-025"), undefined)
  assert.equal(parametroZonaDetectada("Meridiano Central 51° WGr")?.fuso, 22)
})

test("coordenada malformada (milhar com dígito perdido) não entra como vértice e a sequência acusa o marco", () => {
  const p = ptsQuadrado(236000, 7489000, 400)
  let t = "Memorial. Estado de São Paulo. Datum SIRGAS 2000.\n"
  p.concat([[236000, 7489400 + 100]]).forEach(([e, n], i) => {
    const nn = i === 2 ? "7.489.40,0000" : brm(n)
    t += `até encontrar o ponto “${i + 1}” (x), de coordenadas E = ${brm(e)} e N = ${nn}; `
  })
  const { coordenadasUtmDoTexto: lerPartes } = require("../../.test-build/topocad/prosa-utm.js")
  const ids = lerPartes(t)[0].map((v) => v.codigo)
  assert.deepEqual(ids, ["1", "2", "4", "5"])
  const r = processarTexto(t)
  assert.ok(r.avisos.some((a) => a.codigo === "SEQUENCIA_MARCOS_LACUNA"))
})

test("número de página solto entre E e o valor não vira coordenada (E 2 / 800560,57)", () => {
  const p = ptsQuadrado(800000, 7806000, 100)
  const t = "SIRGAS 2000, fuso 23\n" + p.map(([e, n], i) => `até o vértice ${i + 1} , de coordenadas N ${n.toFixed(2)} m e E\n2\n${e.toFixed(2)} m; deste segue`).join("\n")
  const { coordenadasUtmDoTexto: lerPartes } = require("../../.test-build/topocad/prosa-utm.js")
  const v = lerPartes(t)[0]
  assert.equal(v.length, 4)
  assert.equal(v[0].este, 800000)
})

test("SAD69 com UTM em texto: converte para SIRGAS 2000 (deslocamento de dezenas de metros) e avisa; tabela lon/lat em SAD69 continua recusada", () => {
  const p = ptsQuadrado(612000, 7564000, 200)
  const corpo = p.map(([e, n], i) => `até o vértice M${i + 1} de coordenadas N ${n.toFixed(2).replace(".", ",")}m e E ${e.toFixed(2).replace(".", ",")}m;`).join(" ")
  const sad = processarTexto("Estado de São Paulo. Inicia no vértice M0 de coordenadas N 7564000,00m e E 612000,00m; " + corpo + " Coordenadas no Sistema UTM SAD 69. Fuso 22.")
  assert.equal(sad.ok, true)
  assert.ok(sad.avisos.some((a) => a.codigo === "DATUM_CONVERTIDO"))
  const sirgas = processarTexto("Estado de São Paulo. Inicia no vértice M0 de coordenadas N 7564000,00m e E 612000,00m; " + corpo + " Datum SIRGAS 2000. Fuso 22.")
  const d = Math.hypot(sad.vertices[1].este - sirgas.vertices[1].este, sad.vertices[1].norte - sirgas.vertices[1].norte)
  assert.ok(d > 20 && d < 120, `deslocamento ${d.toFixed(1)} m`)
  assert.ok(Math.abs(sad.geometria.areaM2 - sirgas.geometria.areaM2) / sirgas.geometria.areaM2 < 0.001) // a forma não muda
  const tabela = processarTexto(fixture("memorial_sintetico_01.txt") + "\nDatum SAD69")
  assert.equal(tabela.ok, false)
})

test("memorial cortado: o último marco lido longe do primeiro vira LEITURA_PARCIAL", () => {
  let t = "Goiânia - GO\nInicia-se no vértice MC-001 (N=8.170.000,000;E=685.000,000), ";
  for (let i = 2; i <= 40; i++) t += `daí segue até o vértice MC-${String(i).padStart(3, "0")} (N=${brm(8170000 + i * 100, 3)};E=${brm(685000 + (i % 2) * 50, 3)}), `
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.ok(r.avisos.some((a) => a.codigo === "LEITURA_PARCIAL"))
})

// ---- Município (IBGE) → UF → fuso, sem rede ----
const { ufsCitadas } = require("../../.test-build/geomark-core/municipios.js")

test("município sem estado no texto: UF e fuso vêm da tabela do IBGE (Piracicaba → SP → fuso 23)", () => {
  const p = ptsQuadrado(221926, 7486434, 400)
  const t = "O perímetro da ZUOR do Município de Piracicaba está delimitado em coordenadas Projeção UTM - Datum SIRGAS 2000:\n" + p.map(([e, n], i) => `deste ponto segue para o ponto de coordenadas E = ${brm(e)} e N = ${brm(n)};`).join("\n")
  assert.equal(ufsCitadas(t)[0].uf, "SP")
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.equal(r.crs.fuso, 23)
})

test("a palavra 'para' não é o estado do Pará; município ambíguo só vale com UF já conhecida", () => {
  assert.equal(ufsCitadas("segue para o norte e depois para o sul, até a divisa").length, 0)
  assert.equal(ufsCitadas("Estado do Pará, município de Belém")[0].uf, "PA")
  const amb = ufsCitadas("Município de Bom Jesus")
  assert.equal(amb.length, 0) // existe em várias UFs e nada mais indica qual
  assert.equal(ufsCitadas("Município de Bom Jesus, Estado do Piauí")[0].uf, "PI")
})

test("fuso declarado que põe o memorial fora da UF citada gera aviso FUSO_FORA_DA_UF", () => {
  const p = ptsQuadrado(221926, 7486434, 400)
  const t = "Município de Piracicaba, Estado de São Paulo. Fuso 22. Datum SIRGAS 2000.\n" + p.map(([e, n], i) => `até o vértice V${i + 1}, de coordenadas N ${brm(n)} m e E ${brm(e)} m;`).join("\n")
  const r = processarTexto(t)
  assert.equal(r.ok, true)
  assert.equal(r.crs.fuso, 22)
  assert.ok(r.avisos.some((a) => a.codigo === "FUSO_FORA_DA_UF"))
})

// ---- T7 (26/12/2026): classes achadas ao medir a base de memoriais (texto sintético, sem dados reais) ----
const memorialSinteticoLei = (marco) => `MEMORIAL DESCRITIVO
Datum SIRGAS 2000, meridiano central 51° WGr.
Inicia-se a descrição deste perímetro no vértice V1, de coordenadas ${marco}, situado no limite com a RUA A; deste, segue
até o vértice V2, de coordenadas N 9.812.110,600 m. e E 786.485,200 m.; deste, segue
até o vértice V3, de coordenadas N 9.812.010,600 m. e E 786.485,200 m.; deste, segue
até o vértice V4, de coordenadas N 9.812.010,600 m. e E 786.385,200 m.; deste, segue até o vértice inicial.`

test("coordenada 'UTM 9.812.110,601m Norte' não vira fuso 9 (PARAMETROS_INCOMPATIVEIS com o meridiano 51°)", () => {
  const texto = memorialSinteticoLei("N 9.812.110,600 m. e E 786.385,200 m.") + "\nCoordenada plana UTM 9.812.110,601m Norte e 786.385,200m Leste, referida ao meridiano central 51° WGr."
  const r = processarTexto(texto)
  assert.equal(r.ok, true, JSON.stringify(r.erro ?? {}))
  assert.equal(r.crs.fuso, 22)
  assert.equal(r.vertices.length, 4)
})

test("par 'N ... m. e E ... m.' (ponto depois da unidade) é lido como coordenada", () => {
  const partes = coordenadasUtmDoTexto(memorialSinteticoLei("N 9.812.110,600 m. e E 786.385,200 m."))
  assert.equal(partes.length, 1)
  assert.equal(partes[0].length, 4)
  assert.deepEqual(partes[0].map((v) => v.codigo), ["V1", "V2", "V3", "V4"])
})
