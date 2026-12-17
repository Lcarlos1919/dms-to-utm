import assert from "node:assert/strict"
import test from "node:test"
import { deflateRawSync } from "node:zlib"
import { lerEntrada, converterParaUtm, limparNome, verificarArquivo } from "./entrada.ts"
import { criarZip } from "../topocad/zip.ts"

const enc = (s) => new TextEncoder().encode(s)
const anel = "-56.0000,-15.0000,0 -55.9990,-15.0000,0 -55.9990,-14.9990,0 -56.0000,-14.9990,0 -56.0000,-15.0000,0"
const kml = `<?xml version="1.0"?><kml><Document><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>${anel}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`

test("KML polígono: 4 vértices, fuso 21 S, área plausível", () => {
  const r = converterParaUtm(lerEntrada("a.kml", enc(kml)))
  assert.equal(r.vertices.length, 4)
  assert.equal(r.fuso, 21); assert.equal(r.hemisferio, "S")
  assert.ok(r.areaM2 > 10000 && r.areaM2 < 13000, String(r.areaM2))
})

test("KML com DOCTYPE/ENTITY é recusado", () => {
  assert.throws(() => lerEntrada("a.kml", enc(`<!DOCTYPE x [<!ENTITY a "b">]>${kml}`)), /DOCTYPE/)
})

test("KMZ lê o doc.kml e respeita extensão", () => {
  const z = criarZip([{ nome: "doc.kml", conteudo: kml }])
  assert.equal(converterParaUtm(lerEntrada("a.kmz", z)).vertices.length, 4)
  assert.throws(() => verificarArquivo("a.kml", z), /extensão/)
  assert.throws(() => lerEntrada("a.kmz", enc("texto")), /KMZ/)
})

test("KMZ com bomba de descompressão é recusado", () => {
  const grande = deflateRawSync(Buffer.alloc(30 * 1024 * 1024, 0x61))
  const nome = Buffer.from("doc.kml")
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(grande.length, 18); loc.writeUInt32LE(1000, 22); loc.writeUInt16LE(nome.length, 26)
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(grande.length, 20); cen.writeUInt32LE(1000, 24); cen.writeUInt16LE(nome.length, 28); cen.writeUInt32LE(0, 42)
  const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 10); fim.writeUInt32LE(46 + nome.length, 12); fim.writeUInt32LE(30 + nome.length + grande.length, 16)
  const zip = Buffer.concat([loc, nome, grande, cen, nome, fim])
  assert.throws(() => lerEntrada("a.kmz", zip), /KMZ|seguran/)
})

test("GeoJSON Polygon e MultiPolygon", () => {
  const ring = [[-56, -15], [-55.999, -15], [-55.999, -14.999], [-56, -14.999], [-56, -15]]
  const g = JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "MultiPolygon", coordinates: [[ring]] } }] })
  assert.equal(converterParaUtm(lerEntrada("a.geojson", enc(g))).vertices.length, 4)
  assert.throws(() => lerEntrada("a.geojson", enc("{oops")), /GeoJSON/)
})

test("CSV UTM com vírgula decimal exige fuso; com fuso converte", () => {
  const csv = "ponto;este;norte\nP1;500000,50;8340000\nP2;500100;8340000\nP3;500100;8340100\nP4;500000;8340100\n"
  const l = lerEntrada("a.csv", enc(csv))
  assert.equal(l.origem, "utm")
  assert.throws(() => converterParaUtm(l), (e) => e.codigo === "CRS_NAO_INFORMADO")
  const r = converterParaUtm(l, { fuso: 21, hemisferio: "S" })
  assert.equal(r.vertices[0].nome, "P1")
  assert.ok(Math.abs(r.areaM2 - 10000) < 60)
})

test("CSV geográfico sem cabeçalho", () => {
  const csv = "-56.0;-15.0\n-55.999;-15.0\n-55.999;-14.999\n-56.0;-14.999\n"
  assert.equal(converterParaUtm(lerEntrada("a.csv", enc(csv))).vertices.length, 4)
})

test("DXF com LWPOLYLINE em UTM", () => {
  const pares = [0, "SECTION", 2, "ENTITIES", 0, "LWPOLYLINE", 90, 4, 70, 1, 10, 500000, 20, 8340000, 10, 500100, 20, 8340000, 10, 500100, 20, 8340100, 10, 500000, 20, 8340100, 0, "ENDSEC", 0, "EOF"]
  const r = converterParaUtm(lerEntrada("a.dxf", enc(pares.join("\n"))), { fuso: 21, hemisferio: "S" })
  assert.equal(r.vertices.length, 4); assert.ok(Math.abs(r.areaM2 - 10000) < 1)
  assert.ok(r.vertices[0].azimuteDms.startsWith("90°"))
})

test("DXF com POINTs e sem SECTION é recusado", () => {
  assert.throws(() => lerEntrada("a.dxf", enc("lixo\nlixo")), /DXF/)
})

test("validações: fora do Brasil, poucos vértices, binário, extensão", () => {
  const fora = kml.replaceAll("-56.", "10.").replaceAll("-55.", "11.")
  assert.throws(() => converterParaUtm(lerEntrada("a.kml", enc(fora))), (e) => e.codigo === "FORA_DO_BRASIL")
  assert.throws(() => converterParaUtm(lerEntrada("a.csv", enc("x;y\n1;2\n3;4\n"))), (e) => e.codigo === "VERTICES_INSUFICIENTES")
  assert.throws(() => lerEntrada("a.kml", new Uint8Array([60, 0, 1, 2])), /texto/)
  assert.throws(() => lerEntrada("a.exe", enc("MZ")), /não suportado/)
})

test("nome perigoso vira texto inofensivo e contorno cruzado gera aviso", () => {
  assert.equal(limparNome("=HYPERLINK(1)", "P"), "_=HYPERLINK(1)")
  const x = "-56,-15\n-55.999,-14.999\n-55.999,-15\n-56,-14.999\n"
  assert.ok(converterParaUtm(lerEntrada("a.csv", enc(x))).avisos.some((a) => /cruza/.test(a)))
})
