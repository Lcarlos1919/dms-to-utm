import { erroApi, identidadeApi } from "@/lib/api/projetos"
import { exportarDadosUsuario } from "@/lib/lgpd/dados-usuario"

export const dynamic = "force-dynamic"

/** GET /api/lgpd/exportar: baixa os dados da própria conta em JSON (LGPD art. 18). */
export async function GET() {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "nao_autenticado", "Entre na sua conta.")
  try {
    const dados = await exportarDadosUsuario(userId)
    return new Response(JSON.stringify(dados, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="geomark-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`,
        "cache-control": "no-store",
      },
    })
  } catch {
    return erroApi(500, "exportacao_falhou", "Não foi possível exportar agora.")
  }
}
