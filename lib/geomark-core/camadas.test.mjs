// Leitor por camadas: classificação, coordenadas com letras/sinais variados, área em m², reparo por coordenadas e confiança.
// Textos sintéticos (sem dados de proprietário) no formato dos memoriais reais de lote urbano e imóvel rural.
import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const dir = "../../.test-build/geomark-core/"
const { lerMemorial } = require(dir + "memorial.js")
const { classificarDocumento } = require(dir + "camadas.js")
const { extrairCoordenadasTexto, distanciaAzimute } = require(dir + "coordenadas-texto.js")

// Sinal da latitude perdido no vértice M-05 (OCR) e área em m² no cabeçalho.
const lote22 = `MEMORIAL DESCRITIVO
Imóvel: LOTE 22 QUADRA 22 SETOR 005
Proprietário: EXEMPLO LTDA
Município: SÃO MIGUEL DO GUAPORÉ U.F: RO - BR
Área (M²): 244,21m²
Perímetro (m): 76,26m
LIMITES E CONFRONTANTES
AO NORTE: RUA PROJETADA E
DESCRIÇÃO DO PERÍMETRO: Inicia-se a descrição deste lote 22 de perímetro de 76,26m, na Rua Projetada E, no vértice M - 01, de coordenadas de Lat: -
11º40'49.337'' e Long: -62º42'37.211'' altitude 217,17m, segue confrontando com a Rua Projetada E com azimute de 104º50'24" por uma distância de 8,12 m de frente, até o
vértice M - 05, de coordenada de 11º40'49.404'' e Long: -62º42'36.952'' altitude 217,33m, segue confrontando o Lote 23 com azimute de 195º07'37" por uma distância de 30,00m
ao Lado direito, até o vértice M – 12, de coordenada de Lat: -11º40'50.347', Long: -
62º42'37.210'' e altitude 217,67m, segue confrontando o Lotes 14 com azimute de 285º04'37" por uma distância de 8,17m ao fundo, até o vértice M - 04 de coordenada de
Lat: -11º40'50.278'', Long: -62º42'37.471'' de altitude de 217,30m, segue confrontando o Lote 21 com azimute de 15º14'12" por uma distância de 29,97 ao Lado Esquerdo, até o
vértice M – 01, onde teve início essa descrição.
Datum SIRGAS2000.`

// Primeiro lado com um dígito a mais (80,03 em vez de 8,03): as coordenadas escritas e o perímetro declarado desmentem o texto.
const lote25u = `MEMORIAL DESCRITIVO
Imóvel: LOTE 25U QUADRA 22 SETOR 005
Proprietário: EXEMPLO LTDA
Município: SÃO MIGUEL DO GUAPORÉ U.F: RO - BR
Área (M²): 241,76m²
Perímetro (m): 76,29 m
LIMITES E CONFRONTANTES
AO NORTE: RUA PROJETADA E
DESCRIÇÃO DO PERÍMETRO: Inicia-se a descrição deste lote 25U de perímetro de 76,29m, na Rua Projetada E, no vértice M - 08, de coordenadas de Lat: -
11º40'49.604'' e Long: -62º42'36.185'' altitude 217,55m, segue confrontando com a Rua Projetada E com azimute de 104º50'24" por uma distância de 80,03 m de frente, até o
vértice M - 02, de coordenada de Lat: -11º40'49.670'', Long: -62º42'35.928'' e altitude 217,49m, segue confrontando o Lote 26 com azimute de 195º09'40" por uma distância de
30,13m ao Lado direito, até o vértice M – 03, de coordenada de Lat: -11º40'50.617'', Long: -62º42'36.188'' e altitude de 217,55m, segue confrontando os Lotes 11 com azimute
de 285º04'48" por uma distância de 8,03m ao fundo, até o vértice M - 09, de coordenada de Lat: -11º40'50.550'', Long: -62º42'36.444'' de altitude de 217,79m, segue confrontando
o Lote 25 com azimute de 15º10'02" por uma distância de 30,10 ao Lado Esquerdo, até o vértice M – 08, onde teve início essa descrição.`

// Hemisfério por letra, vírgula decimal, "Latitude ... S / Longitude ... O", área e perímetro com unidade.
const lote235 = `M E M O R I A L   D E S C R I T I V O
IMÓVEL URBANO: LOTE 235
Sistema geodésico de referência: Sirgas2000
Área: 1.781,38 m² Perímetro: 180,00 m Matrícula: 12.251
Limites e confrontações: Norte: BR 429
DESCRIÇÃO
Inicia-se no vértice P-08 com coordenadas geográficas Latitude 11°42'11,965" S /
Longitude 62°42'56,305"O; altitude (m): 198,01 deste ponto segue com azimute de
105°01'40,44" e distância de 30,00m, até o vértice P-05 com coordenadas geográficas Latitude
11°42'12,217"S / Longitude 62°42'55,348"O, altitude (m): 198,18 confronta nesta linha com BR-429; deste ponto segue com azimute de 186°46'45,07" e distância de
60,00m, até o vértice P-06 com coordenadas geográficas Latitude 11°42'14,157"S / Longitude 62°42'55,580"O, altitude (m): 198,00 confronta nesta linha com LOTE 225; deste ponto segue
com azimute de 285°01'40,44" e distância de 30,00m, até o vértice P-07 com coordenadas
geográficas Latitude 11°42'13,905"S / Longitude 62°42'56,537"O, altitude (m): 197,77 confronta nesta linha com LOTE 16; deste ponto segue com azimute de 6°46'45,07"
e distância de 60,00m, até o vértice P-08 que confronta nesta linha com LOTE 250. Fechando assim o polígono acima descrito.`

test("classifica o formato do documento", () => {
  assert.equal(classificarDocumento(lote22).formato, "prosa_azimute")
  assert.equal(classificarDocumento("DADOS DO PERÍMETRO\nLADOS AZIMUTES COMPRIMENTOS\nM-1 M-2 90°00'00\" 10,00").formato, "tabela_lados")
  const sigef = "DESCRIÇÃO DA PARCELA Código Longitude Latitude LTRC-M-00523 -62°42'12,249\" -11°43'27,888\" LTRC-M-00525 -62°42'10,598\" -11°43'27,903\" LTRC-P-00245 -62°42'09,656\" -11°44'10,271\""
  assert.equal(classificarDocumento(sigef).formato, "sigef_tabela")
  assert.equal(classificarDocumento("Declaração de posse de terra, sem medidas.").formato, "sem_geometria")
})

test("coordenadas: sinal perdido herda o dos outros vértices, com aviso", () => {
  const { coords, avisos } = extrairCoordenadasTexto(lote22)
  assert.deepEqual(Object.keys(coords).sort(), ["M-01", "M-04", "M-05", "M-12"])
  assert.ok(coords["M-05"].lat < 0 && coords["M-05"].sinalDeduzido)
  assert.ok(avisos.length === 1)
})

test("coordenadas: letras S/O, vírgula decimal e rótulos Latitude/Longitude", () => {
  const { coords } = extrairCoordenadasTexto(lote235)
  assert.deepEqual(Object.keys(coords), ["P-08", "P-05", "P-06", "P-07"])
  assert.ok(Math.abs(coords["P-08"].lat - -(11 + 42 / 60 + 11.965 / 3600)) < 1e-9)
  assert.ok(coords["P-08"].lon < 0)
})

test("distância e azimute pelas coordenadas batem com o texto (lote 235)", () => {
  const { coords } = extrairCoordenadasTexto(lote235)
  const r = distanciaAzimute(coords["P-08"], coords["P-05"])
  assert.ok(Math.abs(r.dist - 30) < 0.1, String(r.dist))
  assert.ok(Math.abs(r.az - (105 + 1 / 60 + 40.44 / 3600)) < 0.1, String(r.az))
})

test("lote 22: área em m² vira ha e a leitura fecha com confiança alta", () => {
  const m = lerMemorial(lote22)
  assert.equal(m.segmentos.length, 4)
  assert.ok(Math.abs(m.areaHa - 0.024421) < 1e-9)
  assert.equal(m.conferencia.valido, true)
  assert.equal(m.leitura.formato, "prosa_azimute")
  assert.equal(m.leitura.confianca, "alta")
  assert.equal(Object.keys(m.coordenadas).length, 4)
})

test("lote 235: perímetro sem (m), área em m² e coordenadas com letras", () => {
  const m = lerMemorial(lote235)
  assert.equal(m.segmentos.length, 4)
  assert.equal(m.perimetroM, 180)
  assert.ok(Math.abs(m.areaHa - 0.178138) < 1e-9)
  assert.equal(Object.keys(m.coordenadas).length, 4)
  assert.equal(m.leitura.confianca, "alta")
})

test("dígito a mais na distância: a leitura continua fiel, o reparo vem nas camadas e a confiança é média", () => {
  const m = lerMemorial(lote25u)
  assert.equal(m.segmentos[0].distancia, 80.03)        // fiel ao documento
  assert.equal(m.conferencia.valido, false)
  assert.equal(m.leitura.reparos.length, 1)
  assert.match(m.leitura.reparos[0], /80,03 m.*8,03 m/)
  assert.equal(m.leitura.confianca, "media")
  assert.ok(m.leitura.camadas.some((c) => c.camada === "C4"))
})

test("documento sem geometria: recusa com mensagem clara e confiança baixa", () => {
  const m = lerMemorial("Declaração de posse de terra, sem medidas nem coordenadas.")
  assert.equal(m.segmentos.length, 0)
  assert.equal(m.leitura.formato, "sem_geometria")
  assert.equal(m.leitura.confianca, "baixa")
  assert.ok(m.avisos.some((a) => /não há geometria/.test(a)))
})

test("C0 reconhece prosa com coordenadas UTM por vértice", async () => {
  const t = "vértice Pt0, de coordenadas N 7979122.96 m e E 572408.20 m; vértice Pt1, de coordenadas N 7979122.34 m e E 572413.32 m; vértice Pt2, de coordenadas N 7979120.95 m e E 572418.28 m azimute plano e distância"
  assert.equal(classificarDocumento(t).formato, "prosa_coordenadas_utm")
})
