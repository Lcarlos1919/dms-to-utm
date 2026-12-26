import { z } from "zod"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { FORMATOS_EXPORT, TEMAS, getUserSettings, saveUserSettings } from "@/lib/user-settings"

export const runtime = "nodejs"

export async function GET() {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  return Response.json(await getUserSettings(userId))
}

const schema = z.object({ theme: z.enum(TEMAS).optional(), formato_export: z.enum(FORMATOS_EXPORT).optional() }).strict()

export async function PUT(request: Request) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const body = schema.safeParse(await request.json().catch(() => null))
  if (!body.success) return erroApi(400, "ENTRADA_INVALIDA", "Preferência inválida.")
  if (!(await saveUserSettings(userId, body.data))) return erroApi(500, "SALVAR", "Não foi possível salvar agora. Tente de novo.")
  return Response.json(await getUserSettings(userId))
}
