import { z } from "zod"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { LIMITE_BASE_FUNDIARIA, respostaLimite, verificarLimite } from "@/lib/rate-limit"
import { createAdminClient } from "@/lib/supabase/server"
import { chaveCaixa, fonteDaCaixa, urlSigefNacional } from "@/lib/geomark-core/base-uf"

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

  // Valida a caixa antes de gastar uma "tentativa" do limite com requisição inválida.
  const p = Object.fromEntries(new URL(request.url).searchParams)
  const parsed = bboxSchema.safeParse(p)
  if (!parsed.success) return erroApi(400, "BBOX_INVALIDA", "Área do mapa inválida.")
  const { minLon, minLat, maxLon, maxLat } = parsed.data
  if (maxLon <= minLon || maxLat <= minLat || maxLon - minLon > MAX_AREA_GRAUS || maxLat - minLat > MAX_AREA_GRAUS) {
    return erroApi(400, "AREA_GRANDE", "Aproxime o mapa para ver a base.")
  }

  const limite = await verificarLimite(userId, "base_fundiaria", LIMITE_BASE_FUNDIARIA)
  if (!limite.ok) return respostaLimite(limite, "LIMITE")

  const caixa = { minLon, minLat, maxLon, maxLat }
  const fonte = fonteDaCaixa(caixa)
  if (fonte === "sigef") return sigefNacional(caixa)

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
  return Response.json({ type: "FeatureCollection", features, truncado, fonte }, { headers: { "Cache-Control": "private, max-age=300" } })
}

// SIGEF nacional (WFS do Geoportal INCRA) sob demanda por caixa, com cache em memória por instância.
const CACHE_MS = 10 * 60 * 1000
const cache = new Map<string, { em: number; corpo: unknown }>()

async function sigefNacional(caixa: z.infer<typeof bboxSchema>) {
  const chave = chaveCaixa(caixa)
  const hit = cache.get(chave)
  if (hit && Date.now() - hit.em < CACHE_MS) return Response.json(hit.corpo, { headers: { "Cache-Control": "private, max-age=300" } })
  try {
    const r = await fetch(urlSigefNacional(caixa, MAX_FEICOES), { signal: AbortSignal.timeout(10000), headers: { Accept: "application/json" } })
    if (!r.ok) return erroApi(502, "BASE_INDISPONIVEL", "O SIGEF (INCRA) não respondeu agora. Tente de novo em instantes.")
    const js = (await r.json()) as { features?: { id?: string; geometry?: unknown; properties?: Record<string, unknown> }[] }
    const todas = (js.features ?? []).filter((f) => f.geometry)
    const features = todas.slice(0, MAX_FEICOES).map((f) => ({
      type: "Feature" as const,
      properties: { id: f.id ?? String(f.properties?.parcela_codigo ?? ""), nome: f.properties?.nome_area ?? null, gleba: null, lote: null },
      geometry: f.geometry,
    }))
    const corpo = { type: "FeatureCollection", features, truncado: todas.length > MAX_FEICOES, fonte: "sigef" }
    if (cache.size > 200) cache.clear()
    cache.set(chave, { em: Date.now(), corpo })
    return Response.json(corpo, { headers: { "Cache-Control": "private, max-age=300" } })
  } catch {
    return erroApi(502, "BASE_INDISPONIVEL", "O SIGEF (INCRA) não respondeu agora. Tente de novo em instantes.")
  }
}
