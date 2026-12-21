// Memoriais escaneados do INCRA/CEER (1982-1984). Os textos em fixtures-incra.mjs foram transcritos das imagens dos PDFs;
// aqui conferimos o cabeçalho, a tabela, o fechamento e as variações de OCR que costumam quebrar a leitura.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
import { memoriais, plantas, textoDe } from "./fixtures-incra.mjs"

const require = createRequire(import.meta.url)
const dir = "../../.test-build/geomark-core/"
const { lerMemorial } = require(dir + "memorial.js")
const { lerTabelaPerimetro, sugerirCorrecaoDigito } = require(dir + "tabela.js")
const { normalizarOcr } = require(dir + "ocr-normalizar.js")
const { lerRodapePlanta } = require(dir + "planta.js")
const { conferirLoteComMemorial, glebaIgual, descreverCanto } = require(dir + "fundiario.js")

const chaves = Object.keys(memoriais)

for (const k of chaves) {
  test(`${k}: cabeçalho e tabela (${memoriais[k].arquivo})`, () => {
    const e = memoriais[k].esperado
    const m = lerMemorial(textoDe(k))
    assert.equal(m.lote, e.lote)
    assert.equal(m.gleba, e.gleba)
    assert.equal(m.nomeGleba, e.nomeGleba)
    assert.equal(m.municipio, e.municipio)
    assert.equal(m.uf, e.uf)
    assert.equal(m.areaHa, e.areaHa)
    assert.equal(m.perimetroM, e.perimetroM)
    assert.equal(m.segmentos.length, e.segmentos)
    if (k === "lote56") return // fecha só com a correção de um dígito (teste próprio abaixo)
    assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
  })
}

test("lote 56: marcos D-225 e M-66 são lidos e o fechamento aponta o dígito 86° -> 88°", () => {
  const m = lerMemorial(textoDe("lote56"))
  assert.deepEqual(m.segmentos.slice(8, 11).map((s) => [s.de, s.para]), [["M-2204", "M-66"], ["M-66", "D-225"], ["D-225", "D-224"]])
  assert.equal(m.segmentos[27].para, "M-2212")
  assert.equal(m.conferencia.valido, false)
  const aviso = m.avisos.find((a) => a.startsWith("Sugestão"))
  assert.ok(aviso, m.avisos.join(" | "))
  assert.match(aviso, /lado 23 \(D-213→D-212\)/)
  assert.match(aviso, /88°49'54"/)
  // a sugestão não altera a tabela: quem decide é o usuário
  assert.equal(Math.round(m.segmentos[22].azimute * 3600), 86 * 3600 + 49 * 60 + 54)
  // aplicando a troca a poligonal fecha com folga
  const corrigida = m.segmentos.map((s, i) => (i === 22 ? { ...s, azimute: 88 + 49 / 60 + 54 / 3600 } : s))
  assert.equal(sugerirCorrecaoDigito(corrigida), undefined)
})

test("lote 251: 'M-478/NF-377' seguido de 'NF-373/NF-374' é erro do documento; usa NF-373 e avisa", () => {
  const m = lerMemorial(textoDe("lote251"))
  assert.equal(m.segmentos.length, 16)
  assert.deepEqual([m.segmentos[1].de, m.segmentos[1].para, m.segmentos[2].de], ["M-478", "NF-373", "NF-373"])
  assert.ok(m.avisos.some((a) => a.includes("NF-377") && a.includes("NF-373")), m.avisos.join(" | "))
  assert.equal(m.conferencia.valido, true)
})

test("lote 147: 'SETOR: LOTE 01' é o setor; o lote é 147 e o milhar com espaço (1 520,02) é lido", () => {
  const m = lerMemorial(textoDe("lote147"))
  assert.equal(m.lote, "147")
  assert.deepEqual(m.segmentos.map((s) => s.distancia), [308.93, 1520.02, 312.15, 1521.23])
})

test("lote 123: carimbo de mudança de município vira aviso e o município do cabeçalho é mantido", () => {
  const m = lerMemorial(textoDe("lote123"))
  assert.equal(m.municipio, "COSTA MARQUES")
  assert.equal(m.municipioCarimbo, "SERINGUEIRAS")
  assert.ok(m.avisos.some((a) => a.includes("SERINGUEIRAS") && a.includes("COSTA MARQUES")))
})

// Variações que o OCR faz com a tabela. Em todas, a poligonal tem de continuar fechando com o PER e a área.
const variantes = {
  "º lido como 9": (t) => t.replace(/[°º]/g, "9"),
  "º lido como 0": (t) => t.replace(/[°º]/g, "0"),
  "º lido como o": (t) => t.replace(/[°º]/g, "o"),
  "º lido como ?": (t) => t.replace(/[°º]/g, "? "),
  "sem o símbolo de grau": (t) => t.replace(/[°º]/g, " "),
  "milhar com espaço": (t) => t.replace(/(\d)\.(\d{3},)/g, "$1 $2"),
  "ponto decimal": (t) => t.replace(/(\d),(\d{2})(?!\d)/g, "$1.$2"),
  "marco quebrado no fim da linha": (t) => t.replace(/M-(\d)/g, "M-\n$1"),
}
for (const [nome, f] of Object.entries(variantes)) {
  test(`OCR com ${nome}: as tabelas continuam fechando`, () => {
    for (const k of ["lote15", "lote251", "lote123", "lote505", "lote180", "lote147"]) {
      const m = lerMemorial(f(textoDe(k)))
      assert.equal(m.segmentos.length, memoriais[k].esperado.segmentos, `${k}: ${m.avisos.slice(0, 3).join(" | ")}`)
      assert.equal(m.conferencia.valido, true, `${k}: ${m.conferencia.problemas.join("; ")}`)
    }
  })
}

test("grau lido como dígito só é aceito se a poligonal fechar (senão fica a leitura normal)", () => {
  const colado = textoDe("lote15").replace(/121º30'47"/, "121930'47\"").replace(/02º08'26"/, "02908'26\"")
  const m = lerMemorial(colado)
  assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
  assert.ok(m.avisos.some((a) => a.includes("lido como dígito")))
  assert.equal(Math.round(m.segmentos[2].azimute * 3600), 2 * 3600 + 8 * 60 + 26)
})

test("códigos da coluna OBSERVAÇÕES (L-76, BR-429) não viram marcos", () => {
  const tab = lerTabelaPerimetro(textoDe("lote20"))
  assert.deepEqual(tab.segmentos.map((s) => s.de), ["M-1459", "M-2381", "M-2385"])
  const t56 = lerTabelaPerimetro(textoDe("lote56"))
  assert.equal(t56.segmentos.length, 28)
})

test("normalizarOcr: aspas de repetição, hifenização, zero cortado, milhar e vírgula da área", () => {
  assert.equal(normalizarOcr('Igarapé 17 " " Estrada').replace(/\s+/g, " "), "Igarapé 17 Estrada")
  assert.equal(normalizarOcr("Estrada vi-\ncinal da linha"), "Estrada vicinal da linha")
  assert.equal(normalizarOcr("M-\n1343"), "M-\n1343") // marco quebrado não é hifenização de palavra
  assert.equal(normalizarOcr("D-2Ø8 / 1Ø5,2Ø"), "D-208 / 105,20")
  assert.equal(normalizarOcr("1 520,02 m"), "1520,02 m")
  assert.equal(normalizarOcr("ÁREA 209, 3554 ha. PER: 6.953, 942 m"), "ÁREA 209,3554 ha. PER: 6.953,942 m")
  assert.equal(normalizarOcr("M–2212 — M—2211"), "M-2212 — M-2211")
})

test("normalizarOcr: não funde os segundos do azimute com a distância e preserva os segundos com aspas", () => {
  assert.equal(normalizarOcr("90°29'58\" 398,61 m"), "90°29'58\" 398,61 m")
  assert.equal(normalizarOcr("90°29'58 398,61 m"), "90°29'58 398,61 m")
  assert.equal(normalizarOcr("179o54'50\" 304,77"), "179°54'50\" 304,77")
})

test("plantas: gleba e lote do rodapé (GL-14, Gleba: 5, Gleba Nº 01), área com ponto decimal", () => {
  assert.deepEqual(lerRodapePlanta(plantas.lote56).gleba, "14")
  assert.equal(lerRodapePlanta(plantas.lote56).lote, "56")
  assert.equal(lerRodapePlanta(plantas.lote56).areaHa, 209.3554)
  assert.equal(lerRodapePlanta(plantas.lote15).gleba, "5")
  assert.equal(lerRodapePlanta(plantas.lote15).areaHa, 77.3977)
  const p147 = lerRodapePlanta(plantas.lote147)
  assert.equal(p147.lote, "147") // "S LOTE - 01" no carimbo é o setor
  assert.equal(p147.gleba, "01")
})

test("sugerirCorrecaoDigito: não sugere nada se a poligonal já fecha ou se há mais de uma troca possível", () => {
  const ok = lerMemorial(textoDe("lote15")).segmentos
  assert.equal(sugerirCorrecaoDigito(ok), undefined)
})

// ---------- base fundiária ----------
const massaco = { fonte: "geoportal", nomeGleba: "GLEBA MASSACO", gleba: "12", lote: "07", areaOficialHa: 50.093, aneis: [], confere: {} }

test("base: lote 07 só na gleba 12 MASSACO, memorial diz gleba 05 Rio Branco -> não posiciona sozinho", () => {
  const c = conferirLoteComMemorial({ lote: "07", gleba: "05", nomeGleba: "Gleba Rio Branco São Miguel" }, massaco, 51.5297)
  assert.equal(c.bloqueia, true)
  assert.match(c.motivo, /gleba 05/)
  assert.match(c.motivo, /gleba 12 \(GLEBA MASSACO\)/)
})

test("base: memorial sem gleba nem nome não pode escolher entre lotes de mesmo número", () => {
  const c = conferirLoteComMemorial({ lote: "07" }, massaco, 51.5297)
  assert.equal(c.bloqueia, true)
  assert.match(c.motivo, /não informa a gleba/)
})

test("base: gleba confere ('05' = '5'), área 2,8% diferente só avisa", () => {
  const rio = { ...massaco, nomeGleba: "GLEBA RIO BRANCO SÃO MIGUEL", gleba: "5" }
  const c = conferirLoteComMemorial({ lote: "07", gleba: "05", nomeGleba: "Gleba Rio Branco São Miguel" }, rio, 51.5297)
  assert.equal(c.bloqueia, false)
  assert.ok(c.avisos.some((a) => a.includes("diferença 2,8%")), c.avisos.join(" | "))
  assert.equal(glebaIgual("05", "5"), true)
  assert.equal(glebaIgual("02A", "2a"), true)
  assert.equal(glebaIgual("05", "12"), false)
})

test("base: área muito diferente (>10%) bloqueia", () => {
  const rio = { ...massaco, nomeGleba: "GLEBA RIO BRANCO", gleba: "05", areaOficialHa: 30 }
  assert.equal(conferirLoteComMemorial({ lote: "07", gleba: "05" }, rio, 51.5297).bloqueia, true)
})

test("posições empatadas: cada uma ganha o canto do lote em que cai", () => {
  const anel = [[0, 0], [100, 0], [100, 200], [0, 200]]
  assert.equal(descreverCanto([0, 0], anel), "canto sudoeste do lote")
  assert.equal(descreverCanto([100, 200], anel), "canto nordeste do lote")
  assert.equal(descreverCanto([100, 0], anel), "canto sudeste do lote")
  assert.equal(descreverCanto([0, 200], anel), "canto noroeste do lote")
})

// ---- OCR real (arquivos enviados em 2026-12-05): hífen perdido, ' lido como 1, grau perdido, espaço depois da vírgula ----
import { ocrLote07, ocrLote56, ocrPlantas } from "./fixtures-ocr-real.mjs"

test("OCR real, lote 07 (Costa Marques): 4 lados lidos e fechando mesmo sem hífen no marco e com o minuto lido como 1", () => {
  const m = lerMemorial(ocrLote07)
  assert.equal(m.lote, "07")
  assert.equal(m.gleba, "05")
  assert.equal(m.areaHa, 51.5297)
  assert.equal(m.perimetroM, 4623.04)
  assert.equal(m.segmentos.length, 4)
  assert.deepEqual(m.segmentos.map((s) => s.distancia), [250.16, 2062.35, 249.76, 2060.77])
  assert.equal(Math.round(m.segmentos[0].azimute * 3600), 90 * 3600 + 29 * 60 + 42)
  assert.equal(m.segmentos[0].de, "M-1343")
  assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
})

test("OCR real, lote 56: 28 lados; o grau perdido de D-211→D-210 é deduzido pelo fechamento e o D-213→D-212 é 88°49'54\"", () => {
  const m = lerMemorial(ocrLote56)
  assert.equal(m.segmentos.length, 28)
  assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
  const i = m.segmentos.findIndex((s) => s.de === "D-211")
  assert.equal(Math.round(m.segmentos[i].azimute * 3600), 69 * 3600 + 40 * 60 + 41)
  assert.ok(m.avisos.some((a) => a.includes("D-211") && a.includes("69°")), m.avisos.join(" | "))
  const j = m.segmentos.findIndex((s) => s.de === "D-213")
  assert.equal(Math.round(m.segmentos[j].azimute * 3600), 88 * 3600 + 49 * 60 + 54)
})

test("leitura tolerante não inventa: tabela que não fecha continua sem fechar", () => {
  const ruim = ocrLote07.replace("2. 060, 77", "2. 160, 77")
  const m = lerMemorial(ruim)
  assert.notEqual(m.conferencia?.valido, true)
})

test("plantas reais (OCR com 'ha' lido como 'ho' e ponto decimal): lote, área e perímetro", () => {
  assert.deepEqual(lerRodapePlanta(ocrPlantas[0]), { lote: "56", areaHa: 209.3554, perimetroM: 6953.942 })
  assert.deepEqual(lerRodapePlanta(ocrPlantas[1]), { lote: "07", areaHa: 51.5297, perimetroM: 4623.04 })
})

test("coordenadas com hemisfério por letra (S/O) e vírgula decimal", async () => {
  const { createRequire } = await import("node:module")
  const m = createRequire(import.meta.url)("../../.test-build/geomark-core/memorial.js")
  const txt = "Inicia-se a descrição no vértice M-01, de coordenadas Lat: 12°30'15,500\" S e Long: 55°10'20,250\" O; segue confrontando com X, com azimute de 90°00'00\" por uma distância de 100,00 m, até o vértice M-02; segue com azimute de 180°00'00\" por 100,00 m, até o vértice M-03; segue com azimute de 270°00'00\" por 100,00 m até o vértice M-04; segue com azimute de 0°00'00\" por 100,00 m, até o vértice M-01, onde teve início."
  const r = m.lerMemorial(txt)
  assert.equal(r.segmentos.length, 4)
  const c = r.coordenadas?.["M-01"]
  assert.ok(c && c.lat < -12.5 && c.lat > -12.51 && c.lon < -55.17 && c.lon > -55.18, JSON.stringify(c))
})

test("gleba vazia no cabeçalho (OCR separou rótulo e valor): deduz das confrontações do próprio lote", () => {
  const texto = ocrLote56.replace("GLEBA: 14 LOTE: 56", "GLEBA: LOTE: 56")
  const m = lerMemorial(texto)
  assert.equal(m.lote, "56")
  assert.equal(m.gleba, "14")
  assert.ok(m.avisos.some((a) => /deduzida das confrontações/.test(a)))
})

test("confrontações com citações empatadas ou únicas não deduzem a gleba", () => {
  const texto = ocrLote07.replace("GLEBA: 05 LOTE: 07", "GLEBA: LOTE: 07")
  // lote 07: Gleba 05 aparece 3 vezes e Gleba 11 uma vez, então deduz 05
  assert.equal(lerMemorial(texto).gleba, "05")
  const unica = texto.replace(/da Gleba 05/g, "da Gleba 11")
  assert.equal(lerMemorial(unica).gleba, "11")
  const unico = ocrLote56.replace("GLEBA: 14 LOTE: 56", "GLEBA: LOTE: 56").replace("Gleba 14.", "Gleba 15.")
  assert.equal(lerMemorial(unico).gleba, undefined) // 14 e 15 empatados: não decide
})
