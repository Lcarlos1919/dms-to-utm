// Formatos de texto corrido fora do padrão "azimute de A por D até o vértice".
// Os lotes são sintéticos (100 × 50 m), no molde de documentos públicos; sem dado pessoal.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { lerMemorial } = require("../../.test-build/geomark-core/memorial.js")
const { lerLadosLivres } = require("../../.test-build/geomark-core/memorial-livre.js")

const seq = (m) => m.segmentos.map((s) => `${s.de}>${s.para}`).join(" ")

const confereRumos = (texto) => {
  const m = lerMemorial(texto)
  assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
  return m.segmentos
}

function confereLote(texto, sequencia) {
  const m = lerMemorial(texto)
  assert.equal(seq(m), sequencia)
  assert.equal(m.conferencia.valido, true, m.conferencia.problemas.join("; "))
  assert.ok(Math.abs(m.conferencia.areaCalcHa - 0.5) < 1e-6)
  assert.ok(m.avisos.some((a) => /formato alternativo/.test(a)), "leitura alternativa sempre pede conferência")
  return m
}

test("rótulo antes dos valores: 'azimute plano e distância:A e D; até o vértice'", () => {
  confereLote(
    `Inicia-se a descrição deste perímetro no vértice Pt 0; deste, segue confrontando com RUA A, com os seguintes azimute plano e distância:0°00'0.00'' e 100.00; até o vértice Pt 1; deste, segue confrontando com os seguintes azimute plano e distância: 90°00'0,00'' e 50,00 m; até o vértice Pt 2; deste, segue com os seguintes azimute plano e distância:180°00'0.00'' e 100.00; até o vértice Pt 3; deste, segue com os seguintes azimute plano e distância:270°00'0.00'' e 50.00; até o vértice Pt 0, ponto inicial da descrição deste perímetro.`,
    "PT0>PT1 PT1>PT2 PT2>PT3 PT3>PT0",
  )
})

test("distância antes do azimute, com aspas ‟ e ‘ do PDF", () => {
  confereLote(
    `Inicia-se no marco M-01; deste, seguindo com uma distância de 100,00 metros e com o azimute plano de 0°00‟00‟‟, chega-se no marco M-02; deste, seguindo com uma distância de 50,00 metros e com o azimute plano de 90°00‘00‘‘até o marco M-03; deste, 100,00 m e azimute plano 180°00’00” até o marco M-04; segue com distância (m) 50,00 e azimute 270°00’00”; e chega no marco M-01.`,
    "M-01>M-02 M-02>M-03 M-03>M-04 M-04>M-01",
  )
})

test("lista de pares sob um cabeçalho só", () => {
  confereLote(
    `inicia no vértice M35; deste, segue com os seguintes azimutes e distâncias: 0°00’00” e 100,00m até o vértice M36 de coordenadas N 7564726,48m e E 612723,45m; 90°00’00” e 50,00m até o vértice M37; 180°00’00” e 100,00m até o vértice M38; 270°00’00” e 50,00m até o vértice M35.`,
    "M35>M36 M36>M37 M37>M38 M38>M35",
  )
})

test("vértice só com número e número de linha do PDF no meio da frase", () => {
  const m = confereLote(
    `Inicia-se no vértice 1; Do vértice 1, segue com azimute de 0°00'00" e 6 distância de 100,00 m até o vértice 2; Do vértice 2, segue com azimute 5 de 90°00'00" e distância de 6 50,00 m até o vértice 3; segue pelo azimute 180° 0’ 0” e distância de 100 m até o vértice 4; deste segue com azimute 270º00'00" e distância de 50,00 m até o vértice 1.`,
    "1>2 2>3 3>4 4>1",
  )
  assert.deepEqual(m.segmentos.map((s) => s.distancia), [100, 50, 100, 50])
})

test("confrontante entre a distância e o vértice; MC-01 e MC01 são o mesmo marco", () => {
  const m = lerLadosLivres(
    `Inicia-se no vértice denominado MC-01; deste, segue com azimute de 0°00’00” e distância de 100,00 m., confrontando neste trecho com RESIDÊNCIAS, até o vértice MC-02; deste, segue com azimute de 90°00’00” e distância de 50,00 m., confrontando neste trecho com RUA B, até o vértice MC-03; deste, segue com azimute de 180°00’00” e distância de 100,00 m., confrontando neste trecho com RUA C, até o vértice MC-04; deste, segue com azimute de 270°00’00” e distância de 50,00 m., confrontando neste trecho com RUA D, até o vértice MC01.`,
    5000,
  )
  assert.equal(seq(m), "MC-01>MC-02 MC-02>MC-03 MC-03>MC-04 MC-04>MC-01")
  assert.deepEqual(m.avisos, [])
  assert.deepEqual(m.segmentos.map((s) => s.confrontante), ["RESIDÊNCIAS", "RUA B", "RUA C", "RUA D"])
})

test("rumo chamado de azimute (45° SW) é convertido, não lido como 45°", () => {
  const m = confereRumos(`Inicia-se no ponto 1; segue com azimute 45°00'00" NE e distância de 100,00 m até o ponto 2; segue com azimute de 45°00'00"SE e distância de 50,00 m até o ponto 3; segue com azimute de 45º00'00" SW e distância de 100,00 m até o ponto 4; daí segue na distância de 50,00 m e azimute de 45°00'00"NW até o ponto 1.`)
  assert.deepEqual(m.map((s) => [s.azimute, s.tipo]), [[45, "rumo"], [135, "rumo"], [225, "rumo"], [315, "rumo"]])
})

test("decreto municipal: distância depois do confrontante, vértice com letra", () => {
  const m = confereLote(
    `a medição se inicia no vértice A (coordenadas N: 7.465.449,1835 e E: 400.900,2071). Deste segue com azimute de 0°00'00" e 100,00m (cem metros) de extensão confrontando com a Estrada X até o vértice B; neste deflete à direita e segue em linha reta azimute 90°00'00", confrontando com a área remanescente, numa distância de 50, 00 metros, até chegar ao vértice C; deste segue com azimute de 180°00'00" confrontando com Matrícula n. 99.027 e distância de 100,00 m até encontrar vértice D, este segue com azimute de 270°00'00" confrontando com Avenida dos Estados e distância de 50,00 m até o vértice inicial A, fechando assim o perímetro.`,
    "A>B B>C C>D D>A",
  )
  assert.equal(m.segmentos[2].confrontante, "Matrícula n. 99.027")
})

test("resumo do trecho ('até o vértice 9, através dos seguintes azimutes') não vira lado", () => {
  confereLote(
    `o perímetro inicia-se no vértice 11, deste segue confrontando com a referida área até encontrar o vértice 9, através dos seguintes azimutes e distâncias: do vértice 11 segue com azimute 0°00' 00" e distância de 100,00 metros até encontrar o vértice 10, deste segue com azimute 90°00'00" e distância de 50,00 metros até encontrar o vértice 9, deste segue confrontando com a referida área até encontrar o vértice inicial 11 através dos seguintes azimutes e distâncias: do vértice 9 segue com azimute 180°00'00" e distância de 100,00 metros até encontrar o vértice 8, deste segue com azimute 270°00'00" e distância de 50,00 metros até encontrar o vértice inicial 11; fechando.`,
    "11>10 10>9 9>8 8>11",
  )
})

test("códigos de marco com letra no número", () => {
  confereLote(
    `inicia no vértice D3D-M0163; deste, segue com os seguintes azimutes e distâncias: 0°00’00” e 100,00m até o vértice BGH-P-490S; 90°00’00” e 50,00m até o vértice BGH-M-CU36; 180°00’00” e 100,00m até o vértice DEATM-6000; 270°00’00” e 50,00m até o vértice D3D-M0163.`,
    "D3D-M0163>BGH-P-490S BGH-P-490S>BGH-M-CU36 BGH-M-CU36>DEATM-6000 DEATM-6000>D3D-M0163",
  )
})

// Nada pode ser lido errado em silêncio.
const lado = (az, d, para) => `segue com os seguintes azimute plano e distância:${az} e ${d}; até o vértice Pt ${para}; deste, `
const inicio = "Inicia-se no vértice Pt 0; deste, "

test("ângulo truncado pelo OCR (154°1256’) é recusado e avisado, não vira 154°", () => {
  const m = lerMemorial(inicio + lado("0°00'00''", "10,00", 1) + lado("154°1256’", "6,09", 2) + lado("90°00'00''", "7,00", 3) + lado("180°00'00''", "8,00", 4))
  assert.equal(m.segmentos.length, 3)
  assert.ok(m.avisos.some((a) => /4 azimutes.*3 lados/.test(a)), m.avisos.join(" | "))
})

test("coordenada UTM de coluna vizinha não vira distância", () => {
  const m = lerMemorial(`Inicia-se no marco M-1; 100,00 m e azimute plano 0°00’00” até o marco M-2; 35,97 m e azimute plano 251°26’55” 9.733.884,26m e E = 821.938,22m; até o marco M-3; 50,00 m e azimute plano 90°00’00” até o marco M-4; 60,00 m e azimute plano 180°00’00” até o marco M-5.`)
  assert.ok(m.segmentos.length >= 3 && m.segmentos.every((s) => s.distancia <= 100), JSON.stringify(m.segmentos.map((s) => s.distancia)))
})

test("trecho por rio, sem medidas, avisa que o polígono fica incompleto", () => {
  const m = lerMemorial(inicio + lado("0°00'00''", "10,00", 1) + "segue a montante do córrego até o vértice Pt 2; deste, " + lado("90°00'00''", "10,00", 3) + lado("180°00'00''", "10,00", 4))
  assert.equal(seq(m), "PT0>PT1 PT2>PT3 PT3>PT4")
  assert.ok(m.avisos.some((a) => /sem azimute e distância/.test(a)))
})

test("dois perímetros: lê só o primeiro e avisa", () => {
  const quadrado = (p) => `Inicia-se no vértice ${p}1; ` + [[0, 2], [90, 3], [180, 4], [270, 1]].map(([a, v]) => `segue com os seguintes azimute plano e distância:${a}°00'00'' e 10,00 m; até o vértice ${p}${v}; `).join("")
  const m = lerMemorial(quadrado("A") + quadrado("B"))
  assert.equal(seq(m), "A1>A2 A2>A3 A3>A4 A4>A1")
  assert.ok(m.avisos.some((a) => /mais de um perímetro/.test(a)))
})

test("texto hostil de 500 mil caracteres termina rápido", () => {
  for (const p of [`azimute 10°00'00" `, "10,00 m e azimute ", `azimute 1°00'00" e 1,0 m confrontando com `, "Inicia-se vértice "]) {
    const t0 = performance.now()
    lerLadosLivres(p.repeat(Math.floor(500_000 / p.length)), 5000)
    assert.ok(performance.now() - t0 < 3000, p)
  }
})
