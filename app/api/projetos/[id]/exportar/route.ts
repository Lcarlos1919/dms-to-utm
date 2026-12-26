import { acessoAoProjeto } from "@/lib/escritorio/servidor"
import { createAdminClient } from "@/lib/supabase/server"
import { buildKml } from "@/lib/export/kml"
import { resolveKmlCrs } from "@/lib/export/kml-availability"
import { erroApi, identidadeApi, nomeArquivo } from "@/lib/api/projetos"
import { canUseFeature } from "@/lib/features"
import { gerarDxf, gerarXlsx } from "@/lib/topocad"
import { crsDoProjeto, linhaParaVertice } from "@/lib/topocad-db/mapeamento"
import { situacaoDoPlano } from "@/lib/plano"
import { conferir } from "@/lib/laudo/conferencia"
import { arquivosShapefile, gerarCsv, gerarGeoJson, type MetaExport } from "@/lib/export/formatos"
import { arquivosDocx } from "@/lib/export/memorial-docx"
import { criarZip } from "@/lib/topocad/zip"
import { gerarLaudoPdf } from "@/lib/laudo/pdf"
import { calcularSelo, dmsParaGraus } from "@/lib/laudo/selo"
import { azimuteDadosSchema } from "@/lib/azimute/tipos"
import type { Vertice } from "@/lib/topocad/tipos"
import { CODIGO_CROQUI } from "@/lib/geomark-core/croqui-aviso"

export const runtime = "nodejs"

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")

  const { id } = await params
  const formato = new URL(request.url).searchParams.get("formato")
  if (formato !== "xlsx" && formato !== "dxf" && formato !== "kml" && formato !== "laudo" && formato !== "geojson" && formato !== "csv" && formato !== "shp" && formato !== "docx") {
    return erroApi(400, "FORMATO_INVALIDO", "Use formato=xlsx, dxf, kml, laudo, geojson, csv, shp ou docx.")
  }

  if (formato === "kml" && !(await canUseFeature(userId, "export_kml"))) {
    return erroApi(403, "RECURSO_INDISPONIVEL", "A exportação KML não está disponível para o seu plano.")
  }

  if (formato === "laudo" && (await situacaoDoPlano(userId)).nivel === "gratis") {
    return erroApi(403, "RECURSO_INDISPONIVEL", "O laudo em PDF faz parte dos planos Pro e Max.")
  }

  if ((formato === "geojson" || formato === "csv" || formato === "shp" || formato === "docx") && (await situacaoDoPlano(userId)).nivel !== "max") {
    return erroApi(403, "RECURSO_INDISPONIVEL", "Este formato faz parte do plano Max.")
  }

  const db = createAdminClient()
  const acesso = await acessoAoProjeto(userId, id, formato === "laudo" ? "laudo" : "export")
  if (!acesso.ok) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  const { data: projeto } = await db
    .from("projects")
    .select("id,user_id,name,status,datum,utm_zone,utm_hemisphere,epsg,area_m2,perimeter_m,error_code")
    .eq("id", id)
    .eq("user_id", acesso.ownerId!)
    .maybeSingle()

  if (!projeto) return erroApi(404, "NAO_ENCONTRADO", "Projeto não encontrado.")
  if (projeto.status !== "ready") {
    return erroApi(409, "PROJETO_NAO_PRONTO", "Processe o memorial antes de exportar.")
  }

  // Memorial com várias partes: ?parte=N exporta a parte N; ?parte=todas devolve um ZIP com todas.
  type ParteGuardada = { vertices: Vertice[]; areaM2: number; perimetroM: number }
  const parteParam = new URL(request.url).searchParams.get("parte")
  let parteSnapshot: ParteGuardada | null = null
  let sufixoParte = ""
  if (parteParam) {
    const { data: diag } = await db.from("projects").select("diagnostico").eq("id", id).eq("user_id", acesso.ownerId!).maybeSingle()
    const eventos = (diag?.diagnostico as { eventos?: Array<{ etapa: string; dados?: { total?: number; escolhida?: number; todas?: ParteGuardada[] } }> } | null)?.eventos ?? []
    const dadosPartes = [...eventos].reverse().find((e) => e.etapa === "partes")?.dados
    const total = dadosPartes?.total ?? 1
    const escolhida = dadosPartes?.escolhida ?? 1
    const todas = dadosPartes?.todas
    if (parteParam === "todas") {
      if (total < 2) return erroApi(409, "SEM_PARTES", "Este projeto não tem várias partes.")
      if (!todas || todas.length !== total) return erroApi(409, "PARTES_INDISPONIVEIS", "Reprocesse o memorial (escolha uma parte) para liberar o download de todas as partes.")
      const arquivos: { nome: string; conteudo: Uint8Array }[] = []
      for (let n = 1; n <= total; n++) {
        const u = new URL(request.url)
        u.searchParams.set("parte", String(n))
        const r = await GET(new Request(u, { headers: request.headers }), { params })
        if (!r.ok) return r
        const nome = r.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? `parte-${n}.${formato}`
        arquivos.push({ nome, conteudo: new Uint8Array(await r.arrayBuffer()) })
      }
      return new Response(new Uint8Array(criarZip(arquivos)), {
        headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${nomeArquivo(`${projeto.name}-todas-as-partes-${formato}`, "zip")}"` },
      })
    }
    const n = Number(parteParam)
    if (!Number.isInteger(n) || n < 1 || n > total) return erroApi(400, "PARTE_INVALIDA", "Parte inexistente neste memorial.")
    if (total > 1) sufixoParte = ` parte ${n}`
    if (n !== escolhida) {
      parteSnapshot = todas?.[n - 1] ?? null
      if (!parteSnapshot) return erroApi(409, "PARTES_INDISPONIVEIS", "Reprocesse o memorial (escolha uma parte) para liberar o download desta parte.")
    }
  }
  if (sufixoParte) projeto.name = `${projeto.name}${sufixoParte}`
  if (parteSnapshot) {
    projeto.area_m2 = parteSnapshot.areaM2
    projeto.perimeter_m = parteSnapshot.perimetroM
  }

  // Croqui aproximado (planta do Sigef): o aviso vai no nome do projeto, que entra no arquivo e nos metadados de todos os formatos.
  if (projeto.error_code === CODIGO_CROQUI) projeto.name = `${projeto.name} (croqui aproximado)`

  // Memorial por azimute: o cabeçalho lido do memorial traz município, lote e gleba.
  // Consulta separada para não quebrar a exportação em bancos sem a coluna (SQL 008 pendente).
  const { data: extra } = await db.from("projects").select("azimute_dados").eq("id", id).eq("user_id", acesso.ownerId!).maybeSingle()
  const cab = azimuteDadosSchema.safeParse(extra?.azimute_dados).data?.cabecalho
  // Proprietário e município informados pelo usuário (migração 020); consulta separada para não quebrar sem a coluna.
  const { data: imovel } = await db.from("projects").select("owner_name,municipality").eq("id", id).eq("user_id", acesso.ownerId!).maybeSingle()
  const municipio = imovel?.municipality || (cab?.municipio ? `${cab.municipio}${cab.uf ? `/${cab.uf}` : ""}` : "")
  const proprietario = imovel?.owner_name ?? ""

  const { data: rows, error: verticesError } = await db
    .from("project_vertices")
    .select("project_id,seq,code,lon_dms,lat_dms,lon_dec,lat_dec,altitude_m,vante_code,azimuth_dms,distance_m,confrontacao,easting,northing,edited")
    .eq("project_id", id)
    .order("seq")
  const vertices = parteSnapshot ? parteSnapshot.vertices : (rows ?? []).map(linhaParaVertice)

  if (formato === "laudo") {
    if (verticesError || vertices.length < 3) return erroApi(409, "VERTICES_INSUFICIENTES", "O projeto precisa de pelo menos três vértices para o laudo.")
    const resultado = conferir(
      vertices.map((v) => ({
        codigo: v.codigo, vante: v.vante, este: v.este, norte: v.norte,
        azimuteMemorial: dmsParaGraus(v.azimuteDms ?? ""), distanciaMemorial: Number(v.distancia ?? 0), editado: Boolean(v.editado),
      })),
    )
    const areaDeclaradaHa = cab?.areaHa ?? null
    const avisos = azimuteDadosSchema.safeParse(extra?.azimute_dados).data?.avisosLeitura ?? []
    const selo = calcularSelo({ resultado, areaDeclaradaHa, avisos })
    const pdf = await gerarLaudoPdf({
      selo, areaDeclaradaHa, resumido: (await situacaoDoPlano(userId)).nivel !== "max",
      projeto: projeto.name, municipio, datum: projeto.datum ?? "Datum não informado",
      fuso: projeto.utm_zone ? `Fuso ${projeto.utm_zone}${projeto.utm_hemisphere ?? ""}` : "Fuso não informado",
      emitidoEm: new Date(), resultado,
    })
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${nomeArquivo(`laudo-${projeto.name}`, "pdf")}"` },
    })
  }

  if (formato === "docx") {
    if (verticesError || vertices.length < 3) return erroApi(409, "VERTICES_INSUFICIENTES", "O projeto precisa de pelo menos três vértices para o memorial.")
    // Cliente e matrícula (migração 016): consulta separada, ignora erro se as colunas não existem.
    const { data: pasta } = await db.from("projects").select("client_name,registration").eq("id", id).eq("user_id", acesso.ownerId!).maybeSingle()
    const docx = criarZip(
      arquivosDocx(
        vertices.map((v) => ({ nome: v.codigo, este: v.este, norte: v.norte, azimuteDms: v.azimuteDms ?? "", distanciaM: Number(v.distancia ?? 0), confrontacao: v.confrontacao ?? "" })),
        {
          projeto: projeto.name, municipio, cliente: pasta?.client_name ?? undefined, matricula: pasta?.registration ?? undefined,
          datum: projeto.datum ?? "Datum não informado", fuso: projeto.utm_zone ? `Fuso ${projeto.utm_zone}${projeto.utm_hemisphere ?? ""}` : "Fuso não informado",
          areaM2: Number(projeto.area_m2 ?? 0), perimetroM: Number(projeto.perimeter_m ?? 0), emitidoEm: new Date(),
        },
      ),
    )
    return new Response(new Uint8Array(docx), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${nomeArquivo(`memorial-${projeto.name}`, "docx")}"` },
    })
  }

  if (formato === "geojson" || formato === "csv" || formato === "shp") {
    if (verticesError || vertices.length < 3) return erroApi(409, "VERTICES_INSUFICIENTES", "O projeto precisa de pelo menos três vértices para exportar.")
    const vs = vertices.map((v) => ({ nome: v.codigo, este: v.este, norte: v.norte, azimuteDms: v.azimuteDms ?? "", distanciaM: Number(v.distancia ?? 0), confrontacao: v.confrontacao ?? "" }))
    const base = { projeto: projeto.name, municipio, areaM2: Number(projeto.area_m2 ?? 0), perimetroM: Number(projeto.perimeter_m ?? 0), datum: projeto.datum ?? "" }
    if (formato === "csv") {
      return new Response(gerarCsv(vs, { ...base, zona: 0, hemisferio: "S" }), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nomeArquivo(projeto.name, "csv")}"` },
      })
    }
    const resolucao = resolveKmlCrs(projeto.datum, projeto.utm_zone, projeto.utm_hemisphere)
    if (!resolucao.ok) return erroApi(422, "CRS_INDISPONIVEL", resolucao.message.replace("KML indisponível", "Exportação indisponível"))
    const meta: MetaExport = { ...base, zona: resolucao.crs.zone, hemisferio: resolucao.crs.hemisphere }
    if (formato === "geojson") {
      return new Response(gerarGeoJson(vs, meta), {
        headers: { "Content-Type": "application/geo+json", "Content-Disposition": `attachment; filename="${nomeArquivo(projeto.name, "geojson")}"` },
      })
    }
    return new Response(new Uint8Array(criarZip(arquivosShapefile(vs, meta))), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${nomeArquivo(`${projeto.name}-shapefile`, "zip")}"` },
    })
  }

  if (formato === "kml") {
    if (verticesError) return erroApi(500, "ERRO_BANCO", "Não foi possível carregar os vértices do projeto.")
    const resolution = resolveKmlCrs(projeto.datum, projeto.utm_zone, projeto.utm_hemisphere)
    if (!resolution.ok) return erroApi(422, "KML_INDISPONIVEL", resolution.message)
    if (vertices.length < 3) {
      return erroApi(409, "VERTICES_INSUFICIENTES", "O projeto precisa de pelo menos três vértices para exportar KML.")
    }

    try {
      const kml = buildKml({
        vertices: vertices.map((vertex) => ({
          name: vertex.codigo,
          easting: vertex.este,
          northing: vertex.norte,
        })),
        datum: resolution.crs.datum,
        zone: resolution.crs.zone,
        hemisphere: resolution.crs.hemisphere,
        metadata: {
          propertyName: projeto.name,
          owner: proprietario,
          municipality: municipio,
          areaHa: Number(projeto.area_m2 ?? 0) / 10000,
          perimeterM: Number(projeto.perimeter_m ?? 0),
        },
      })

      return new Response(kml, {
        headers: {
          "Content-Type": "application/vnd.google-earth.kml+xml",
          "Content-Disposition": `attachment; filename="${nomeArquivo(projeto.name, "kml")}"`,
        },
      })
    } catch (error) {
      return erroApi(
        422,
        "KML_INVALIDO",
        error instanceof Error ? error.message : "Não foi possível gerar o KML.",
      )
    }
  }

  const crs = crsDoProjeto(projeto as any)
  if (formato === "dxf") {
    return new Response(gerarDxf(vertices), {
      headers: {
        "Content-Type": "application/dxf",
        "Content-Disposition": `attachment; filename="${nomeArquivo(projeto.name, "dxf")}"`,
      },
    })
  }

  const bytes = gerarXlsx(vertices, crs, [
    ["Projeto", projeto.name],
    ...(projeto.error_code === CODIGO_CROQUI ? [["Observação", "CROQUI APROXIMADO da planta do Sigef (erro de alguns metros). Não é dado oficial."] as [string, string]] : []),
    ["Área (m²)", Number(projeto.area_m2 ?? 0)],
    ["Perímetro (m)", Number(projeto.perimeter_m ?? 0)],
    ...(municipio ? [["Município", municipio] as [string, string]] : []),
    ...(cab?.lote ? [["Lote", cab.lote] as [string, string]] : []),
    ...(cab?.gleba ? [["Gleba", cab.gleba] as [string, string]] : []),
  ])
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeArquivo(projeto.name, "xlsx")}"`,
    },
  })
}
