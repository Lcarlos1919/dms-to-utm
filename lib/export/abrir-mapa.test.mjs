import assert from "node:assert/strict"
import test from "node:test"
import { enquadrar, urlGeoportal, urlGoogleEarth, PREDEFINICOES_GEOPORTAL } from "./abrir-mapa.ts"

const lote = [{ lon: -62.6881, lat: -11.6888 }, { lon: -62.6857, lat: -11.7045 }, { lon: -62.6893, lat: -11.7095 }]

test("enquadra o lote: centro no meio da caixa e zoom razoável", () => {
  const e = enquadrar(lote)
  assert.ok(Math.abs(e.lat - -11.69915) < 1e-4 && Math.abs(e.lon - -62.6875) < 1e-4)
  assert.ok(e.zoom >= 13 && e.zoom <= 16, `zoom ${e.zoom}`)
})
test("sem pontos válidos não abre nada", () => {
  assert.equal(enquadrar([]), null)
  assert.equal(enquadrar([{ lon: NaN, lat: 0 }]), null)
})
test("URL do GeoPortal leva camadas, centro (lat,lon) e zoom", () => {
  const u = new URL(urlGeoportal(enquadrar(lote), PREDEFINICOES_GEOPORTAL[0].camadas))
  assert.equal(u.origin, "https://geoportal.sedam.ro.gov.br")
  assert.equal(u.searchParams.get("camadas").split(",").length, 2)
  const [lat, lon] = u.searchParams.get("centro").split(",").map(Number)
  assert.ok(lat < 0 && lon < -60)
})
test("URL do Google Earth tem câmera com distância", () => {
  assert.match(urlGoogleEarth(enquadrar(lote)), /^https:\/\/earth\.google\.com\/web\/@-11\.\d+,-62\.\d+,0a,\d+d,35y,0h,0t,0r$/)
})
test("predefinição padrão não inclui SIGEF (preenchimento cinza opaco cobre o satélite)", () => {
  const ids = PREDEFINICOES_GEOPORTAL[0].camadas
  assert.ok(!ids.includes("6ffd27a9-25ad-448c-b91d-a7847477c299") && !ids.includes("f6783369-a02a-4820-9c54-43e682915774"))
})
