import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { BUCKET_MEMORIAIS, MARCADOR_ERRO_TABELA_AUSENTE, TABELAS_LGPD } from "./tabelas"

type Linha = Record<string, unknown>

async function selecionar(tabela: string, coluna: string, valor: string) {
  const { data, error } = await createAdminClient().from(tabela).select("*").eq(coluna, valor)
  if (error) {
    if (MARCADOR_ERRO_TABELA_AUSENTE.test(error.message)) return { linhas: [] as Linha[], ausente: true }
    throw new Error(`Falha ao ler ${tabela}`)
  }
  return { linhas: (data ?? []) as Linha[], ausente: false }
}

/** Projetos do usuário com vértices e arquivos (caminhos no Storage). */
async function lerProjetos(userId: string) {
  const supabase = createAdminClient()
  const { data: projetos, error } = await supabase.from("projects").select("*").eq("user_id", userId)
  if (error) throw new Error("Falha ao ler projects")
  const ids = (projetos ?? []).map((p: Linha) => String(p.id))
  if (ids.length === 0) return { projetos: [] as Linha[], vertices: [] as Linha[], arquivos: [] as Linha[] }
  const [v, f] = await Promise.all([
    supabase.from("project_vertices").select("*").in("project_id", ids),
    supabase.from("project_files").select("*").in("project_id", ids),
  ])
  if (v.error || f.error) throw new Error("Falha ao ler vértices/arquivos")
  return { projetos: (projetos ?? []) as Linha[], vertices: (v.data ?? []) as Linha[], arquivos: (f.data ?? []) as Linha[] }
}

/** Caminhos de Storage do usuário (project_files + source_pdf_path + planta_path). */
export function caminhosStorage(projetos: Linha[], arquivos: Linha[]) {
  const set = new Set<string>()
  for (const p of projetos) for (const k of ["source_pdf_path", "planta_path"]) if (typeof p[k] === "string" && p[k]) set.add(p[k] as string)
  for (const a of arquivos) if (typeof a.storage_path === "string" && a.storage_path) set.add(a.storage_path)
  return [...set]
}

/** Exportação (art. 18, II e V): tudo que o app guarda sobre a conta, em JSON. */
export async function exportarDadosUsuario(userId: string) {
  const { projetos, vertices, arquivos } = await lerProjetos(userId)
  const tabelas: Record<string, Linha[]> = {}
  for (const t of TABELAS_LGPD.filter((x) => x.exportar)) {
    tabelas[t.tabela] = (await selecionar(t.tabela, t.coluna, userId)).linhas
  }
  return {
    gerado_em: new Date().toISOString(),
    user_id: userId,
    projetos,
    vertices,
    arquivos: arquivos.map((a) => ({ ...a, observacao: "O arquivo original fica no Storage; peça por suporte ou baixe no projeto." })),
    ...tabelas,
  }
}

export type PlanoExclusao = {
  user_id: string
  dry_run: boolean
  contagens: Record<string, number>
  retidas: { tabela: string; linhas: number; motivo?: string }[]
  objetos_storage: number
}

/** Conta o que seria apagado/retido. Não altera nada. */
export async function planejarExclusao(userId: string): Promise<PlanoExclusao> {
  const { projetos, vertices, arquivos } = await lerProjetos(userId)
  const contagens: Record<string, number> = { projects: projetos.length, project_vertices: vertices.length, project_files: arquivos.length }
  const retidas: PlanoExclusao["retidas"] = []
  for (const t of TABELAS_LGPD) {
    const { linhas } = await selecionar(t.tabela, t.coluna, userId)
    if (t.acao === "excluir") contagens[t.tabela] = linhas.length
    else retidas.push({ tabela: t.tabela, linhas: linhas.length, motivo: t.motivo })
  }
  return { user_id: userId, dry_run: true, contagens, retidas, objetos_storage: caminhosStorage(projetos, arquivos).length }
}

export { BUCKET_MEMORIAIS }
