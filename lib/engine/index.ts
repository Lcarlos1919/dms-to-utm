import "server-only"

import { isStaleProcessing } from "@/lib/project-status"
import { createAdminClient } from "@/lib/supabase/server"
import { registrarUso, verificarCota } from "@/lib/plano"
import { type CategoriaMemorial } from "@/lib/geomark-core/plano"
import { mensagemParaUsuario } from "@/lib/geomark-core/mensagens"
import { ErroApp, extrairItensComOcr } from "@/lib/pdf/extrair-itens"
import { processarPaginas, processarVertices, reconstruirLinhas, textoEmColunas, type ResultadoMotor } from "@/lib/topocad"
import { processarAzimute, type EtapaAzimute } from "@/lib/azimute/processar"
import { lerMemorial } from "@/lib/geomark-core/memorial"
import { ehPlantaSigef, lerRodapePlanta } from "@/lib/geomark-core/planta"
import { lerCroquiDaPlanta } from "@/lib/pdf/croqui"
import { avisoCroqui, CODIGO_CROQUI, type ResultadoCroquiServidor } from "@/lib/geomark-core/croqui-aviso"
import { projetoDoResultado, verticeParaLinha } from "@/lib/topocad-db/mapeamento"
import { registrarErroLeitura } from "@/lib/engine/erros-leitura"
import { anexarEventos, contarPistas, criarDiagnostico, gravarDiagnostico, registrar, resumirPilha } from "@/lib/engine/diagnostico"

export type ProcessResult =
  | { ok: true; result: Extract<ResultadoMotor, { ok: true }> }
  | { ok: true; azimute: true; etapa: EtapaAzimute; message: string }
  | { ok: false; error: string; message: string; status: number }

class MemorialProcessingError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 422,
  ) {
    super(message)
    this.name = "MemorialProcessingError"
  }
}

/** Preenche Cliente e Matrícula com o rodapé da planta, só onde estão vazios. Sem CPF. Ignora erro (colunas do SQL 016). */
async function preencherPastaDaPlanta(db: ReturnType<typeof createAdminClient>, projectId: string, userId: string, rodape: { proprietario?: string; matricula?: string }) {
  try {
    const { data } = await db.from("projects").select("client_name,registration").eq("id", projectId).eq("user_id", userId).maybeSingle()
    if (!data) return
    const patch: Record<string, string> = {}
    if (!data.client_name && rodape.proprietario) patch.client_name = rodape.proprietario.slice(0, 120)
    if (!data.registration && rodape.matricula) patch.registration = rodape.matricula.slice(0, 60)
    if (Object.keys(patch).length) await db.from("projects").update(patch).eq("id", projectId).eq("user_id", userId)
  } catch {
    // opcional
  }
}

export async function processMemorial(projectId: string, userId: string, opcoes: { parte?: number } = {}): Promise<ProcessResult> {
  const db = createAdminClient()
  let { data: project, error: projectError } = await db
    .from("projects")
    .select("id,source_pdf_path,status,updated_at,memorial_type")
    .eq("id", projectId)
    .eq("user_id", userId)
    .maybeSingle()

  // Banco sem a coluna memorial_type (SQL 005b ainda não aplicado): segue como coordenadas.
  if (projectError?.message.toLowerCase().includes("memorial_type")) {
    const legado = await db
      .from("projects")
      .select("id,source_pdf_path,status,updated_at")
      .eq("id", projectId)
      .eq("user_id", userId)
      .maybeSingle()
    project = legado.data ? { ...legado.data, memorial_type: "coordenadas" } : null
    projectError = legado.error
  }

  if (projectError) {
    return { ok: false, error: "ERRO_BANCO", message: "Não foi possível carregar o projeto.", status: 500 }
  }

  if (!project) {
    return { ok: false, error: "PROJETO_NAO_ENCONTRADO", message: "Projeto não encontrado.", status: 404 }
  }

  // Memorial por azimute tem pipeline próprio (leitura, validação e posicionamento).
  if (project.memorial_type === "azimute") {
    const cotaAzimute = await verificarCota(userId, "azimute", projectId)
    if (!cotaAzimute.ok) {
      return { ok: false, error: "LIMITE_PLANO", message: cotaAzimute.mensagem, status: 403 }
    }
    const r = await processarAzimute(projectId, userId, { reler: true })
    return r.ok
      ? { ok: true, azimute: true, etapa: r.etapa, message: r.mensagem }
      : { ok: false, error: r.codigo, message: r.mensagem, status: r.status }
  }

  const isStale = isStaleProcessing(project.status, project.updated_at)
  // Trocar a parte de um memorial com várias partes reprocessa um projeto já pronto (o uso do plano não conta de novo).
  const estadosPermitidos = opcoes.parte ? ["draft", "error", "ready"] : ["draft", "error"]
  if (!isStale && !estadosPermitidos.includes(project.status)) {
    return {
      ok: false,
      error: "PROJETO_EM_PROCESSAMENTO",
      message: "O memorial não pode ser processado neste estado.",
      status: 409,
    }
  }

  if (!project.source_pdf_path) {
    return {
      ok: false,
      error: "PDF_NAO_ENCONTRADO",
      message: "O arquivo PDF deste memorial não foi encontrado.",
      status: 400,
    }
  }

  // Pré-checagem: se o total do Grátis já acabou, nem começa. A categoria é conferida depois da leitura.
  const cotaGeral = await verificarCota(userId, "comum", projectId)
  if (!cotaGeral.ok) {
    return { ok: false, error: "LIMITE_PLANO", message: cotaGeral.mensagem, status: 403 }
  }

  const { data: claimedProject, error: processingError } = await db
    .from("projects")
    .update({ status: "processing", error_code: null, error_message: null })
    .eq("id", projectId)
    .eq("user_id", userId)
    .eq("status", project.status)
    .eq("updated_at", project.updated_at)
    .select("id,updated_at")
    .maybeSingle()

  if (processingError || !claimedProject) {
    return {
      ok: false,
      error: "PROJETO_EM_PROCESSAMENTO",
      message: "O memorial já está sendo processado. Atualize a página e tente novamente.",
      status: processingError ? 500 : 409,
    }
  }

  let terminalUpdatedAt = claimedProject.updated_at
  const diagnostico = criarDiagnostico(projectId)
  registrar(diagnostico, "inicio", "info", "Processamento iniciado.", {
    statusAnterior: project.status,
    memorialType: project.memorial_type ?? null,
  })

  try {
    const { data: file, error: downloadError } = await db.storage
      .from("memoriais")
      .download(project.source_pdf_path)

    if (downloadError || !file) {
      registrar(diagnostico, "download", "erro", "Não foi possível baixar o PDF do armazenamento.", {
        caminho: project.source_pdf_path,
        erroStorage: downloadError?.message ?? "arquivo vazio",
      })
      throw new MemorialProcessingError("PDF_INVALIDO", "Não foi possível abrir o PDF enviado.")
    }
    registrar(diagnostico, "download", "info", "PDF baixado.", { bytes: file.size })

    const bytes = new Uint8Array(await file.arrayBuffer())
    const { paginas: pages, avisos: avisosOcr, paginasOcr } = await extrairItensComOcr(bytes)
    // Categoria da cota: com OCR (digitalizado) ou comum. Memorial por azimute é contado à parte.
    const categoria: CategoriaMemorial = paginasOcr.length > 0 ? "ocr" : "comum"
    registrar(diagnostico, "ocr", "info", "Texto extraído (nativo e OCR).", {
      paginas: pages.length,
      paginasComTexto: pages.filter((p) => p.length > 0).length,
      itensPorPagina: pages.map((p) => p.length),
      avisosOcr,
      // Texto como o motor recebeu (para diagnosticar o que o OCR leu). Limitado em tamanho.
      textoPorPagina: pages.map((p) => reconstruirLinhas(p).slice(0, 120).map((linha) => linha.slice(0, 240))),
    })
    const result = processarPaginas(pages, opcoes.parte ? { parte: opcoes.parte } : {}, 2, avisosOcr.map((mensagem) => ({ codigo: "OCR_APLICADO" as const, mensagem })))
    registrar(
      diagnostico,
      "motor",
      result.ok ? "info" : "erro",
      result.ok ? "Vértices calculados." : result.erro.mensagem,
      result.ok
        ? { vertices: result.vertices.length, avisos: result.avisos }
        : {
            codigo: result.erro.codigo,
            avisos: result.avisos,
            contagens: contarPistas(pages.map((p) => reconstruirLinhas(p).join("\n")).join("\n")),
          },
    )

    if (result.ok && result.partes) {
      registrar(diagnostico, "partes", "info", `Memorial com ${result.partes.total} partes; processada a ${result.partes.escolhida}.`, { ...result.partes, ...(result.todasPartes ? { todas: result.todasPartes } : {}) })
    }

    // Sem coordenadas, mas com azimutes e distâncias: é um memorial por azimute.
    if (!result.ok && result.erro.codigo === "NENHUM_VERTICE") {
      // documento em colunas (Diário Oficial): lê coluna por coluna, senão as frases se misturam
      const emColunas = textoEmColunas(pages)
      const texto = emColunas.colunas > 1 ? emColunas.texto : pages.map((p) => reconstruirLinhas(p).join("\n")).join("\n")
      const leituraAzimute = lerMemorial(texto)
      const segmentosLidos = leituraAzimute.segmentos.length
      const cotaAzimuteDeteccao = segmentosLidos >= 3 ? await verificarCota(userId, "azimute", projectId) : null
      const permitidoPeloPlano = cotaAzimuteDeteccao?.ok === true
      registrar(
        diagnostico,
        "azimute_deteccao",
        segmentosLidos >= 3 && permitidoPeloPlano ? "info" : "aviso",
        segmentosLidos < 3
          ? "Sem coordenadas e menos de 3 segmentos de azimute: não é convertido."
          : permitidoPeloPlano
            ? "Sem coordenadas e com azimutes: convertendo para o fluxo por azimute."
            : "Sem coordenadas e com azimutes, mas o plano não permite mais memoriais por azimute.",
        { segmentosLidos, minimoSegmentos: 3, permitidoPeloPlano, conferencia: leituraAzimute.conferencia ?? null },
      )
      if (segmentosLidos >= 3 && permitidoPeloPlano) {
        const { data: convertido } = await db
          .from("projects")
          .update({ memorial_type: "azimute", status: "draft", error_code: null, error_message: null })
          .eq("id", projectId)
          .eq("user_id", userId)
          .eq("status", "processing")
          .select("id")
          .maybeSingle()
        if (convertido) {
          const r = await processarAzimute(projectId, userId, { reler: true })
          registrar(diagnostico, "azimute", r.ok ? "info" : "erro", r.mensagem, r.ok ? { etapa: r.etapa } : { codigo: r.codigo, status: r.status })
          // processarAzimute já gravou os próprios eventos: acrescenta os desta etapa em vez de sobrescrever.
          await anexarEventos(projectId, userId, diagnostico.eventos)
          return r.ok
            ? { ok: true, azimute: true, etapa: r.etapa, message: r.mensagem }
            : { ok: false, error: r.codigo, message: r.mensagem, status: r.status }
        }
      }
    }

    if (!result.ok && result.erro.codigo === "NENHUM_VERTICE") {
      const textoPlanta = pages.map((p) => reconstruirLinhas(p).join("\n")).join("\n")
      if (ehPlantaSigef(textoPlanta)) {
        const rodape = lerRodapePlanta(textoPlanta)
        registrar(diagnostico, "planta_detectada", "aviso", "Documento é uma planta do Sigef (sem tabela de vértices): peça o memorial.", { rodape })
        // Croqui aproximado: vértices lidos da imagem da planta (grade lat/long). Sempre rotulado como aproximado.
        const croqui = await lerCroquiDaPlanta(bytes, rodape)
        if (croqui) {
          const c = croqui as ResultadoCroquiServidor
          registrar(diagnostico, "croqui_aproximado", c.ok ? "info" : "aviso", c.ok ? "Croqui aproximado calculado pela grade da planta (não oficial)." : `Croqui aproximado não gerado: ${c.motivo ?? "?"}`, {
            marcos: c.marcos?.map((m) => [Number(m.lon.toFixed(7)), Number(m.lat.toFixed(7))]),
            vertices: c.vertices?.length ?? 0,
            confiavel: c.confiavel ?? false,
            erroAreaPct: c.erroAreaPct != null ? Number(c.erroAreaPct.toFixed(2)) : null,
            erroPerimetroPct: c.erroPerimetroPct != null ? Number(c.erroPerimetroPct.toFixed(2)) : null,
            metrosPorPixel: c.metrosPorPixel != null ? Number(c.metrosPorPixel.toFixed(3)) : null,
          })
          if (c.ok && c.confiavel && c.vertices && c.vertices.length >= 3) {
            const entrada = c.vertices.map((v, i) => ({ codigo: `CQ-${String(i + 1).padStart(2, "0")}`, lon: v.lon, lat: v.lat }))
            const croquiResultado = processarVertices(entrada, {})
            if (croquiResultado.ok) {
              const aviso = avisoCroqui(c.erroAreaPct, c.erroPerimetroPct)
              const { error: delErr } = await db.from("project_vertices").delete().eq("project_id", projectId)
              const { error: insErr } = delErr ? { error: delErr } : await db.from("project_vertices").insert(croquiResultado.vertices.map((v) => verticeParaLinha(projectId, v)))
              if (insErr) throw new MemorialProcessingError("VERTEX_PERSISTENCE_FAILED", "Não foi possível salvar os vértices do croqui.", 500)
              const { data: gravado, error: updErr } = await db
                .from("projects")
                .update({
                  ...projetoDoResultado(croquiResultado),
                  error_code: CODIGO_CROQUI,
                  error_message: aviso,
                  vertices: croquiResultado.vertices.map((v) => ({ id: String(v.seq), code: v.codigo, e: v.este, n: v.norte, azimuth: v.azimuteDms, distance: v.distancia })),
                })
                .eq("id", projectId)
                .eq("user_id", userId)
                .eq("status", "processing")
                .eq("updated_at", claimedProject.updated_at)
                .select("id")
                .maybeSingle()
              if (updErr || !gravado) throw new MemorialProcessingError("PROJECT_UPDATE_FAILED", "Não foi possível atualizar o projeto processado.", 500)
              await preencherPastaDaPlanta(db, projectId, userId, rodape)
              registrar(diagnostico, "concluido", "aviso", "Croqui aproximado gravado como projeto (não oficial). Memorial continua sendo pedido.", { vertices: croquiResultado.vertices.length })
              await gravarDiagnostico(projectId, userId, diagnostico)
              return { ok: true, result: croquiResultado }
            }
          }
        }
        throw new MemorialProcessingError("PLANTA_SEM_VERTICES", "Planta do Sigef sem vértices em texto.")
      }
    }

    if (!result.ok) {
      throw new MemorialProcessingError(result.erro.codigo, result.erro.mensagem)
    }

    const cotaCategoria = await verificarCota(userId, categoria, projectId)
    if (!cotaCategoria.ok) {
      throw new MemorialProcessingError("LIMITE_PLANO", cotaCategoria.mensagem, 403)
    }

    const vertexRows = result.vertices.map((vertex) => verticeParaLinha(projectId, vertex))
    const { error: deleteError } = await db
      .from("project_vertices")
      .delete()
      .eq("project_id", projectId)

    if (deleteError) {
      throw new MemorialProcessingError("VERTEX_PERSISTENCE_FAILED", "Não foi possível salvar os vértices do memorial.", 500)
    }

    const { error: insertError } = await db.from("project_vertices").insert(vertexRows)
    if (insertError) {
      throw new MemorialProcessingError("VERTEX_PERSISTENCE_FAILED", "Não foi possível salvar os vértices do memorial.", 500)
    }

    const { data: completedProject, error: updateError } = await db
      .from("projects")
      .update({
        ...projetoDoResultado(result),
        vertices: result.vertices.map((vertex) => ({
          id: String(vertex.seq),
          code: vertex.codigo,
          e: vertex.este,
          n: vertex.norte,
          azimuth: vertex.azimuteDms,
          distance: vertex.distancia,
        })),
      })
      .eq("id", projectId)
      .eq("user_id", userId)
      .eq("status", "processing")
      .eq("updated_at", claimedProject.updated_at)
      .select("id,updated_at")
      .maybeSingle()

    if (updateError || !completedProject) {
      throw new MemorialProcessingError("PROJECT_UPDATE_FAILED", "Não foi possível atualizar o projeto processado.", 500)
    }

    terminalUpdatedAt = completedProject.updated_at
    try {
      await registrarUso(projectId, userId, categoria)
    } catch {
      throw new MemorialProcessingError("USAGE_UPDATE_FAILED", "Não foi possível registrar o uso do memorial.", 500)
    }

    registrar(diagnostico, "concluido", "info", "Memorial processado com sucesso.", { vertices: result.vertices.length })
    await gravarDiagnostico(projectId, userId, diagnostico)
    return { ok: true, result }
  } catch (error) {
    const code = error instanceof MemorialProcessingError
      ? error.code
      : error instanceof ErroApp
        ? error.codigo
        : "PROCESSAMENTO_FALHOU"
    // Para o usuário: mensagem limpa, derivada do código. O texto técnico vai só para o diagnóstico (admin).
    const mensagemTecnica = error instanceof Error ? error.message : String(error)
    const message = code === "LIMITE_PLANO" && error instanceof MemorialProcessingError
      ? error.message
      : mensagemParaUsuario(code)
    const status = error instanceof MemorialProcessingError ? error.status : error instanceof ErroApp ? 422 : 500

    await db
      .from("projects")
      .update({ status: "error", error_code: code, error_message: message })
      .eq("id", projectId)
      .eq("user_id", userId)
      .eq("updated_at", terminalUpdatedAt)

    const pilha = resumirPilha(error)
    registrar(diagnostico, "erro", "erro", mensagemTecnica, {
      codigo: code,
      status,
      tipo: error instanceof Error ? error.name : typeof error,
      pilha,
    })
    // Log do servidor (Vercel): uma linha JSON por falha, com o mesmo conteúdo do diagnóstico.
    console.error("[memorial] falha no processamento", JSON.stringify({ projectId, codigo: code, status, mensagem: message, pilha }))
    // Separado do update de status: se a coluna diagnostico faltar, o erro ainda fica registrado.
    await gravarDiagnostico(projectId, userId, diagnostico)
    await registrarErroLeitura(projectId, project.memorial_type ?? null, code, diagnostico)

    return { ok: false, error: code, message, status }
  }
}

export async function processMemorialForUser(projectId: string, userId: string) {
  return processMemorial(projectId, userId)
}

export const memorialEngineMessage = "O memorial será processado após o upload."
