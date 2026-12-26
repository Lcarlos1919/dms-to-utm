import { ADMIN_PERMISSIONS, requireStaffApiPermission } from "@/lib/admin-auth"
import { jsonError } from "@/lib/admin"
import { createAdminClient } from "@/lib/supabase/server"
import { resumoMarkdown, sanitizarContagens, type ErroLeituraLinha } from "@/lib/engine/erros-leitura-resumo"

export const dynamic = "force-dynamic"

/** Resumo da base de erros de leitura em Markdown (sem dados pessoais), para colar no cofre Obsidian. */
export async function GET() {
  const authorization = await requireStaffApiPermission(ADMIN_PERMISSIONS.projectsRead)
  if (!authorization.ok) return authorization.response

  const { data, error } = await createAdminClient()
    .from("erros_leitura")
    .select("criado_em,codigo,etapa,memorial_type,status,leitor_versao,contagens")
    .order("criado_em", { ascending: false })
    .limit(500)
  if (error) return jsonError("Não foi possível gerar o resumo de erros", 500)

  const linhas: ErroLeituraLinha[] = (data ?? []).map((l) => ({ ...l, contagens: sanitizarContagens(l.contagens) }))
  const hoje = new Date().toISOString().slice(0, 10)
  return new Response(resumoMarkdown(linhas, hoje), {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${hoje}.md"`,
      "cache-control": "no-store",
    },
  })
}
