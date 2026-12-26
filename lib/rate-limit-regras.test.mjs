import test from "node:test"
import assert from "node:assert/strict"
import { decidirLimite, LIMITE_BASE_FUNDIARIA, LIMITE_OCR } from "./rate-limit-regras.ts"

test("abaixo do teto passa", () => {
  assert.deepEqual(decidirLimite(0, 0, LIMITE_BASE_FUNDIARIA), { ok: true })
  assert.deepEqual(decidirLimite(LIMITE_BASE_FUNDIARIA.porHora - 1, 10, LIMITE_BASE_FUNDIARIA), { ok: true })
})
test("no teto por hora recusa e manda esperar 1 h", () => {
  const r = decidirLimite(LIMITE_BASE_FUNDIARIA.porHora, 0, LIMITE_BASE_FUNDIARIA)
  assert.equal(r.ok, false)
  assert.equal(r.retryAfter, 3600)
})
test("no teto por dia recusa e manda esperar 24 h", () => {
  const r = decidirLimite(1, LIMITE_BASE_FUNDIARIA.porDia, LIMITE_BASE_FUNDIARIA)
  assert.equal(r.ok, false)
  assert.equal(r.retryAfter, 86400)
})
test("limite do OCR continua 15/h e 60/dia", () => {
  assert.deepEqual(LIMITE_OCR, { porHora: 15, porDia: 60 })
})
