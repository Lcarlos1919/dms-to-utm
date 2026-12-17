import test from "node:test"
import assert from "node:assert/strict"
import { PDFDocument, PDFName, PDFString } from "pdf-lib"
import { verificarPdf } from "./seguranca.ts"

async function pdfLimpo() {
  const d = await PDFDocument.create()
  d.addPage([200, 200]).drawText("Memorial")
  return d
}

test("PDF limpo passa", async () => {
  assert.deepEqual(await verificarPdf(await (await pdfLimpo()).save()), { ok: true })
})
test("não-PDF é rejeitado", async () => {
  const r = await verificarPdf(new TextEncoder().encode("MZ qualquer coisa não pdf"))
  assert.equal(r.ok, false)
})
test("JavaScript em OpenAction é rejeitado (mesmo em object stream)", async () => {
  const d = await pdfLimpo()
  const js = d.context.obj({ S: "JavaScript", JS: PDFString.of("app.alert(1)") })
  d.catalog.set(PDFName.of("OpenAction"), d.context.register(js))
  for (const useObjectStreams of [false, true]) {
    const r = await verificarPdf(await d.save({ useObjectStreams }))
    assert.equal(r.ok, false)
    assert.ok(r.motivos.some((m) => /JavaScript|ação/.test(m)))
  }
})
test("arquivo embutido é rejeitado", async () => {
  const d = await pdfLimpo()
  await d.attach(new TextEncoder().encode("x"), "a.exe", { mimeType: "application/octet-stream" })
  assert.equal((await verificarPdf(await d.save())).ok, false)
})
test("executável colado ao PDF é rejeitado", async () => {
  const b = await (await pdfLimpo()).save()
  const extra = new TextEncoder().encode("This program cannot be run in DOS mode")
  const t = new Uint8Array(b.length + extra.length); t.set(b); t.set(extra, b.length)
  assert.equal((await verificarPdf(t)).ok, false)
})
