import { timingSafeEqual } from "node:crypto"
import { reprocessarPendentes } from "@/lib/projects/reprocessar-pendentes"

export const runtime = "nodejs"
export const maxDuration = 60

function autorizado(request: Request): boolean {
  const segredo = process.env.CRON_SECRET
  if (!segredo) return false
  const recebido = request.headers.get("authorization") ?? ""
  const esperado = `Bearer ${segredo}`
  const a = Buffer.from(recebido), b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Cron da Vercel (vercel.json): relê, aos poucos, os memoriais que ficaram sem processar. Protegido por CRON_SECRET. */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return Response.json({ ok: false, error: "CRON_SECRET não configurado." }, { status: 503 })
  if (!autorizado(request)) return Response.json({ ok: false, error: "Não autorizado." }, { status: 401 })
  try {
    return Response.json({ ok: true, ...(await reprocessarPendentes({ limite: 6, tempoMs: 40_000 })) }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return Response.json({ ok: false, error: "Falha ao reprocessar." }, { status: 500 })
  }
}
