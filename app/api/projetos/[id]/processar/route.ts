import { createAdminClient } from "@/lib/supabase/server"
import { processMemorial } from "@/lib/engine"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { verificarLimiteOcr } from "@/lib/rate-limit"

import { z } from "zod"

const parteSchema = z.object({ parte: z.number().int().min(1).max(50).optional() })

export const runtime = "nodejs"
export const maxDuration = 60

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")

  const limite = await verificarLimiteOcr(userId, "processar")
  if (!limite.ok) return erroApi(429, "LIMITE_PROCESSAMENTO", limite.mensagem)

  const { id } = await params
  const corpo = parteSchema.safeParse(await request.json().catch(() => ({})))
  const parte = corpo.success ? corpo.data.parte : undefined
  const processed = await processMemorial(id, userId, { parte })
  if (!processed.ok) return erroApi(processed.status, processed.error, processed.message)
  if ("azimute" in processed) {
    return Response.json({ ok: true, tipo: "azimute", etapa: processed.etapa, mensagem: processed.message })
  }

  const { data: project, error } = await createAdminClient()
    .from("projects")
    .select("id,name,status,datum,epsg,utm_zone,utm_hemisphere,area_m2,perimeter_m,is_closed,error_code,error_message")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle()

  if (error || !project) {
    return erroApi(500, "ERRO_BANCO", "O memorial foi processado, mas não foi possível carregar o projeto.")
  }

  return Response.json({
    projeto: project,
    vertices: processed.result.vertices,
    avisos: processed.result.avisos,
  })
}
