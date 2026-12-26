import { clerkClient } from "@clerk/nextjs/server"
import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { createAdminClient } from "@/lib/supabase/server"
import { getUserSettings } from "@/lib/user-settings"

export const runtime = "nodejs"

/** Baixa um JSON com os dados da própria conta (perfil, preferências e lista de projetos). Só leitura. */
export async function GET() {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const db = createAdminClient()
  const [{ data: perfil }, { data: projetos }, preferencias, usuario] = await Promise.all([
    db.from("profiles").select("email,full_name,plan,created_at").eq("user_id", userId).maybeSingle(),
    db.from("projects").select("id,name,status,datum,utm_zone,utm_hemisphere,area_m2,created_at,updated_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(2000),
    getUserSettings(userId),
    clerkClient().then((c) => c.users.getUser(userId)).catch(() => null),
  ])
  const corpo = JSON.stringify(
    { geradoEm: new Date().toISOString(), conta: { id: userId, email: perfil?.email ?? usuario?.primaryEmailAddress?.emailAddress ?? null, nome: perfil?.full_name ?? null, plano: perfil?.plan ?? null, criadaEm: perfil?.created_at ?? null }, preferencias, projetos: projetos ?? [] },
    null,
    2,
  )
  return new Response(corpo, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="geomark-meus-dados.json"', "Cache-Control": "no-store" } })
}
