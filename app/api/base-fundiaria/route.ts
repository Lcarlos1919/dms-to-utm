import { z } from "zod"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { createAdminClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

const MAX_FEICOES = 250
const MAX_AREA_GRAUS = 0.5 // caixa máxima ~55 km: evita puxar a base inteira

const bboxSchema = z.object({
  minLon: z.coerce.number().min(-180).max(180),
  minLat: z.coerce.number().min(-90).max(90),
  maxLon: z.coerce.number().min(-180).max(180),
  maxLat: z.coerce.number().min(-90).max(90),
})

/** Contornos dos lotes da base fundiária (tabela fundiario_lotes) dentro da caixa visível do mapa. */
export async function GET(request: Request) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTENTICADO", "Entre na sua conta para ver a base.")

  const p = Object.fromEntries(new URL(request.url).searchParams)
  const parsed = bboxSchema.safeParse(p)
  if (!parsed.success) return erroApi(400, "BBOX_INVALIDA", "Área do mapa inválida.")
  const { minLon, minLat, maxLon, maxLat } = parsed.data
  if (maxLon <= minLon || maxLat <= minLat || maxLon - minLon > MAX_AREA_GRAUS || maxLat - minLat > MAX_AREA_GRAUS) {
    return erroApi(400, "AREA_GRANDE", "Aproxime o mapa para ver a base.")
  }

  const { data, error } = await createAdminClient()
    .from("fundiario_lotes")
    .select("source_id,nome_imovel,gleba,lote,geom")
    .lte("min_lon", maxLon).gte("max_lon", minLon)
    .lte("min_lat", maxLat).gte("max_lat", minLat)
    .limit(MAX_FEICOES + 1)
  if (error) return erroApi(502, "BASE_INDISPONIVEL", "Não foi possível consultar a base fundiária.")

  const truncado = (data?.length ?? 0) > MAX_FEICOES
  const features = (data ?? []).slice(0, MAX_FEICOES).map((r) => ({
    type: "Feature" as const,
    properties: { id: r.source_id, nome: r.nome_imovel, gleba: r.gleba, lote: r.lote },
    geometry: r.geom,
  }))
  return Response.json({ type: "FeatureCollection", features, truncado }, { headers: { "Cache-Control": "private, max-age=300" } })
}
