"use server"

import { revalidatePath } from "next/cache"
import { requireUser } from "@/lib/auth"
import { createAdminClient } from "@/lib/supabase/server"
import { getUsageStatus } from "@/lib/usage"
import { registrarUso, verificarCota } from "@/lib/plano"
import { processMemorial } from "@/lib/engine"
import { recalcularGeometria, type Vertice } from "@/lib/topocad"
import { verticeParaLinha } from "@/lib/topocad-db/mapeamento"
import { limparProjetoAposFalhaDeCriacao } from "@/lib/projects/delete-project"
import { z } from "zod"
import { MAX_PDF_SIZE, sanitizePdfFileName, validatePdfBlob, validatePdfFile } from "@/lib/pdf-validation"

const projectInput = z.object({ name: z.string().trim().min(1).max(120) })

type CreateProjectResult =
  | { ok: true; projectId: string; storagePath: string }
  | { ok: false; error: string; limitReached?: boolean }

type CreateProjectInput = FormData | { name: string; fileName: string }

export async function createProject(input: CreateProjectInput): Promise<CreateProjectResult> {
  const userId = await requireUser()
  const isFormData = input instanceof FormData
  const rawMemorialType = isFormData ? input.get("memorial_type") : null
  const parsedMemorialType = z.enum(["coordenadas", "azimute"]).safeParse(rawMemorialType ?? "coordenadas")
  if (!parsedMemorialType.success) return { ok: false, error: "Tipo de memorial inválido." }
  if (parsedMemorialType.data !== "coordenadas") {
    return { ok: false, error: "Use o envio específico para memoriais por azimute." }
  }

  const parsed = projectInput.safeParse({ name: isFormData ? input.get("name") : input.name })
  if (!parsed.success) return { ok: false, error: "Informe um nome para o projeto." }

  let file: File | null = null
  let fileName: string
  if (isFormData) {
    const validation = await validatePdfFile(input.get("file"))
    if (!validation.ok) return { ok: false, error: validation.error }
    file = validation.file
    fileName = validation.sanitizedFileName
  } else {
    const sanitizedFileName = sanitizePdfFileName((input as { name: string; fileName: string }).fileName)
    if (!sanitizedFileName) return { ok: false, error: "O arquivo precisa ser um PDF válido." }
    fileName = sanitizedFileName
  }

  const usage = await getUsageStatus(userId)
  if (!usage.canCreateMemorials) return { ok: false, error: "A criação de memoriais está bloqueada para esta conta." }
  if (!usage.canCreate) return { ok: false, error: usage.plano === "pro" ? `Você chegou ao limite de ${usage.limiteMes} memoriais deste mês. Ele renova no dia 1º.` : "Você atingiu o limite do plano Grátis.", limitReached: true }
  const supabase = createAdminClient()
  const projectId = crypto.randomUUID()
  const storagePath = `${userId}/${projectId}/arquivo.pdf`
  if (file) {
    const { error } = await supabase.storage.from("memoriais").upload(storagePath, file, { contentType: "application/pdf", upsert: false })
    if (error) {
      console.error("[novo] falha no upload", JSON.stringify({ projectId, erro: error.message }))
      return { ok: false, error: /size|payload|too large|exceed/i.test(error.message) ? "O PDF é grande demais para o armazenamento. Reduza o arquivo (máx. 4 MB) e tente de novo." : "Não foi possível enviar o PDF para o armazenamento. Tente novamente em instantes; se repetir, avise o suporte." }
    }
  }
  const { error: insertError } = await supabase.from("projects").insert({ id: projectId, user_id: userId, name: parsed.data.name, status: "draft", source_pdf_path: storagePath, original_filename: fileName })
  if (insertError) {
    if (file) {
      const { error: storageCleanupError } = await supabase.storage.from("memoriais").remove([storagePath])
      if (storageCleanupError) return { ok: false, error: "Não foi possível criar o projeto nem limpar o arquivo enviado." }
    }
    console.error("[novo] falha ao criar projeto", JSON.stringify({ projectId, codigo: insertError.code, erro: insertError.message }))
    return { ok: false, error: `O PDF foi enviado, mas o banco recusou o cadastro do projeto${insertError.code ? ` (código ${insertError.code})` : ""}. Tente novamente; se repetir, avise o suporte.` }
  }
  const { error: fileRecordError } = await supabase.from("project_files").insert({ project_id: projectId, kind: "memorial_pdf", storage_path: storagePath, original_filename: fileName, mime_type: "application/pdf", size_bytes: file?.size ?? null })
  if (fileRecordError) {
    try {
      const cleanup = await limparProjetoAposFalhaDeCriacao(projectId, userId)
      if (!cleanup.ok) return { ok: false, error: "Não foi possível registrar o memorial nem limpar o projeto." }
    } catch {
      return { ok: false, error: "Não foi possível registrar o memorial nem limpar o projeto." }
    }
    return { ok: false, error: "Não foi possível registrar o memorial. Tente novamente." }
  }
  await processMemorial(projectId, userId)
  revalidatePath("/dashboard", "layout")
  return { ok: true, projectId, storagePath }
}

type EnvioDiretoResult =
  | { ok: true; projectId: string; path: string; token: string; fileName: string }
  | { ok: false; error: string; limitReached?: boolean }

/** Etapa 1 do envio direto ao storage (sem o teto de 4 MB do Server Action): confere conta/cota e emite a URL assinada. */
export async function prepararEnvioCoordenadas(input: { name: string; fileName: string; size: number }): Promise<EnvioDiretoResult> {
  const userId = await requireUser()
  const parsed = projectInput.safeParse({ name: input.name })
  if (!parsed.success) return { ok: false, error: "Informe um nome para o projeto." }
  const fileName = sanitizePdfFileName(String(input.fileName ?? ""))
  if (!fileName) return { ok: false, error: "O arquivo precisa ser um PDF válido." }
  if (!Number.isFinite(input.size) || input.size <= 0 || input.size > MAX_PDF_SIZE) return { ok: false, error: "O arquivo precisa ser um PDF válido de até 50 MB." }

  const usage = await getUsageStatus(userId)
  if (!usage.canCreateMemorials) return { ok: false, error: "A criação de memoriais está bloqueada para esta conta." }
  if (!usage.canCreate) return { ok: false, error: usage.plano === "pro" ? `Você chegou ao limite de ${usage.limiteMes} memoriais deste mês. Ele renova no dia 1º.` : "Você atingiu o limite do plano Grátis.", limitReached: true }

  const projectId = crypto.randomUUID()
  const path = `${userId}/${projectId}/arquivo.pdf`
  const { data, error } = await createAdminClient().storage.from("memoriais").createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: "Não foi possível preparar o envio do arquivo. Tente novamente." }
  return { ok: true, projectId, path, token: data.token, fileName }
}

/** Etapa 2: revalida o PDF já no storage (assinatura e segurança), cria o projeto e processa. */
export async function finalizarEnvioCoordenadas(input: { projectId: string; name: string; fileName: string }): Promise<CreateProjectResult> {
  const userId = await requireUser()
  const parsed = projectInput.safeParse({ name: input.name })
  if (!parsed.success || !z.string().uuid().safeParse(input.projectId).success) return { ok: false, error: "Dados do envio inválidos." }
  const supabase = createAdminClient()
  const storagePath = `${userId}/${input.projectId}/arquivo.pdf`
  const descartar = () => supabase.storage.from("memoriais").remove([storagePath])

  const { data: existente } = await supabase.from("projects").select("id").eq("id", input.projectId).eq("user_id", userId).maybeSingle()
  if (existente) return { ok: true, projectId: input.projectId, storagePath }

  const usage = await getUsageStatus(userId)
  if (!usage.canCreateMemorials || !usage.canCreate) {
    await descartar()
    return { ok: false, error: !usage.canCreateMemorials ? "A criação de memoriais está bloqueada para esta conta." : "Você atingiu o limite do seu plano.", limitReached: usage.canCreateMemorials }
  }

  const download = await supabase.storage.from("memoriais").download(storagePath)
  if (download.error || !download.data) return { ok: false, error: "O arquivo não chegou ao armazenamento. Envie de novo." }
  const validation = await validatePdfBlob(download.data, input.fileName)
  if (!validation.ok) {
    await descartar()
    return { ok: false, error: validation.error }
  }

  const { error: insertError } = await supabase.from("projects").insert({ id: input.projectId, user_id: userId, name: parsed.data.name, status: "draft", source_pdf_path: storagePath, original_filename: validation.sanitizedFileName })
  if (insertError) {
    await descartar()
    console.error("[novo] falha ao criar projeto (envio direto)", JSON.stringify({ projectId: input.projectId, codigo: insertError.code, erro: insertError.message }))
    return { ok: false, error: "Não foi possível criar o projeto. Tente novamente; se repetir, avise o suporte." }
  }
  const { error: fileRecordError } = await supabase.from("project_files").insert({ project_id: input.projectId, kind: "memorial_pdf", storage_path: storagePath, original_filename: validation.sanitizedFileName, mime_type: "application/pdf", size_bytes: validation.size })
  if (fileRecordError) {
    try {
      const cleanup = await limparProjetoAposFalhaDeCriacao(input.projectId, userId)
      if (!cleanup.ok) return { ok: false, error: "Não foi possível registrar o memorial nem limpar o projeto." }
    } catch {
      return { ok: false, error: "Não foi possível registrar o memorial nem limpar o projeto." }
    }
    return { ok: false, error: "Não foi possível registrar o memorial. Tente novamente." }
  }
  await processMemorial(input.projectId, userId)
  revalidatePath("/dashboard", "layout")
  return { ok: true, projectId: input.projectId, storagePath }
}

export async function attachSourcePdf(projectId: string, storagePath: string) {
  const userId = await requireUser()
  const expectedStoragePath = `${userId}/${projectId}/arquivo.pdf`
  if (storagePath !== expectedStoragePath) return { ok: false as const, error: "Caminho de arquivo inválido." }

  const { data, error } = await createAdminClient()
    .from("projects")
    .update({ source_pdf_path: storagePath })
    .eq("id", projectId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle()

  if (error || !data) return { ok: false as const, error: "Não foi possível anexar o PDF." }
  return { ok: true as const }
}

export async function retryProject(projectId: string) {
  const userId = await requireUser()
  const supabase = createAdminClient()
  const { data } = await supabase.from("projects").select("id").eq("id", projectId).eq("user_id", userId).maybeSingle()
  if (!data) return { ok: false as const, error: "Projeto não encontrado." }
  const resultado = await processMemorial(projectId, userId)
  revalidatePath("/dashboard", "layout")
  return resultado
}

const vertexSchema = z.object({
  seq: z.number().int().positive(),
  codigo: z.string().trim().min(1).max(80),
  lonDms: z.string().max(80),
  latDms: z.string().max(80),
  lon: z.number().finite(),
  lat: z.number().finite(),
  altitude: z.number().finite().nullable(),
  vante: z.string().trim().min(1).max(80),
  azimuteDms: z.string().max(80),
  distancia: z.number().finite().nonnegative(),
  confrontacao: z.string().max(1000),
  este: z.number().finite(),
  norte: z.number().finite(),
  editado: z.boolean(),
})

const saveVerticesSchema = z.object({
  projectId: z.string().uuid(),
  vertices: z.array(vertexSchema).max(500),
})

export async function saveProjectVertices(input: unknown) {
  const userId = await requireUser()
  const parsed = saveVerticesSchema.safeParse(input)
  if (!parsed.success) return { ok: false as const, error: "Confira os dados dos vértices e tente novamente." }

  const supabase = createAdminClient()
  const { data: project } = await supabase
    .from("projects")
    .select("id,status,updated_at")
    .eq("id", parsed.data.projectId)
    .eq("user_id", userId)
    .maybeSingle()

  if (!project) return { ok: false as const, error: "Projeto não encontrado." }
  if (!["draft", "error", "ready"].includes(project.status)) {
    return { ok: false as const, error: "O projeto está sendo processado. Atualize a página e tente novamente." }
  }

  const vertices: Vertice[] = parsed.data.vertices.map((vertex, index) => ({ ...vertex, seq: index + 1 }))
  const rows = vertices.map((vertex) => verticeParaLinha(parsed.data.projectId, vertex))
  const { geometria } = recalcularGeometria(vertices)
  const shouldCountUsage = vertices.length >= 3 && project.status !== "ready"

  if (shouldCountUsage) {
    const cota = await verificarCota(userId, "comum", parsed.data.projectId)
    if (!cota.ok) return { ok: false as const, error: cota.mensagem }
  }

  const { error: deleteError } = await supabase
    .from("project_vertices")
    .delete()
    .eq("project_id", parsed.data.projectId)

  if (deleteError) return { ok: false as const, error: "Não foi possível atualizar os vértices." }

  if (rows.length > 0) {
    const { error: insertError } = await supabase.from("project_vertices").insert(rows)
    if (insertError) return { ok: false as const, error: "Não foi possível atualizar os vértices." }
  }

  const { data: updatedProject, error: updateError } = await supabase
    .from("projects")
    .update({
      vertices: vertices.map((vertex) => ({
        id: String(vertex.seq),
        code: vertex.codigo,
        e: vertex.este,
        n: vertex.norte,
        azimuth: vertex.azimuteDms,
        distance: vertex.distancia,
      })),
      area_m2: geometria.areaM2,
      perimeter_m: geometria.perimetroGradeM,
      closure_error_m: geometria.divergenciaMaxDistanciaM,
      is_closed: geometria.poligonoFechado,
      status: vertices.length >= 3 ? "ready" : "draft",
      error_code: null,
      error_message: null,
    })
    .eq("id", parsed.data.projectId)
    .eq("user_id", userId)
    .eq("status", project.status)
    .eq("updated_at", project.updated_at)
    .select("id,updated_at")
    .maybeSingle()

  if (updateError || !updatedProject) {
    return { ok: false as const, error: "Não foi possível salvar as alterações do projeto." }
  }

  if (shouldCountUsage) {
    try {
      await registrarUso(parsed.data.projectId, userId, "comum")
    } catch {
      await supabase
        .from("projects")
        .update({ status: "error", error_code: "USAGE_UPDATE_FAILED", error_message: "Não foi possível registrar o uso do plano." })
        .eq("id", parsed.data.projectId)
        .eq("user_id", userId)
        .eq("status", "ready")
        .eq("updated_at", updatedProject.updated_at)
      return { ok: false as const, error: "Não foi possível registrar o uso do plano. Tente novamente." }
    }
  }

  return { ok: true as const }
}
