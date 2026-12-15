import assert from "node:assert/strict"
import test from "node:test"
import { azimuteDadosSchema } from "./tipos.ts"

// Dados sintéticos (lote fictício): o aviso de datum tem ~450 caracteres e invalidava o projeto inteiro (tela vazia).
const base = {
  versao: 1,
  cabecalho: { lote: "10", gleba: "01", areaHa: 10.5 },
  planta: {},
  fuso: 20,
  hemisferio: "S",
  datum: "SIRGAS 2000",
  segmentos: [
    { de: "A", para: "B", tipo: "azimute", azimute: 90, distancia: 100, azimuteTexto: "90°" },
    { de: "B", para: "C", tipo: "azimute", azimute: 180, distancia: 100, azimuteTexto: "180°" },
    { de: "C", para: "A", tipo: "azimute", azimute: 315, distancia: 141.42, azimuteTexto: "315°" },
  ],
  lidoEm: null,
  revisadoEm: null,
}

test("aviso de leitura longo (~450 caracteres) não invalida os dados do azimute", () => {
  const r = azimuteDadosSchema.safeParse({ ...base, avisosLeitura: ["curto", "x".repeat(452)] })
  assert.equal(r.success, true)
})

test("aviso absurdamente grande ainda é recusado", () => {
  const r = azimuteDadosSchema.safeParse({ ...base, avisosLeitura: ["x".repeat(900)] })
  assert.equal(r.success, false)
})
