import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const { utmParaSirgas, lonLatParaSirgas, deslocamentoDatum } = require("../../.test-build/geomark-core/datum.js")
const { lonLatParaUtm, utmParaLonLat } = require("../../.test-build/geomark-core/utm.js")

test("UTM <-> lon/lat continua exato no GRS80 (ida e volta)", () => {
  const u = lonLatParaUtm(-62.5, -10.5, 20)
  const g = utmParaLonLat(u.E, u.N, 20, "S")
  assert.ok(Math.abs(g.lon + 62.5) < 1e-9 && Math.abs(g.lat + 10.5) < 1e-9)
})

test("SAD69 -> SIRGAS 2000 em Rondônia desloca dezenas de metros", () => {
  const d = deslocamentoDatum(500000, 8838000, 20, "S", "SAD69")
  assert.ok(d > 30 && d < 90, `deslocamento ${d}`)
})

test("Córrego Alegre -> SIRGAS 2000 desloca mais que SAD69 em Rondônia", () => {
  const sad = deslocamentoDatum(500000, 8838000, 20, "S", "SAD69")
  const ca = deslocamentoDatum(500000, 8838000, 20, "S", "Córrego Alegre")
  assert.ok(ca > 100 && ca < 400 && ca > sad, `ca ${ca} sad ${sad}`)
})

test("lon/lat e UTM do mesmo ponto SAD69 dão o mesmo resultado SIRGAS", () => {
  const E = 480000, N = 8800000
  const g = utmParaLonLat(E, N, 20, "S", { a: 6378160, f: 1 / 298.25 })
  const a = lonLatParaSirgas(g.lon, g.lat, "SAD69")
  const b = utmParaSirgas(E, N, 20, "S", "SAD69")
  assert.ok(Math.abs(a.lon - b.lon) < 1e-9 && Math.abs(a.lat - b.lat) < 1e-9)
})
