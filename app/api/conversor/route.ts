import { buildKml } from "@/lib/export/kml"
import { erroApi, identidadeApi, nomeArquivo } from "@/lib/api/projetos"
import { canUseFeature } from "@/lib/features"
import { situacaoDoPlano } from "@/lib/plano"
import { verificarLimiteOcr } from "@/lib/rate-limit"
import { gerarDxf, gerarXlsx } from "@/lib/topocad"
import { criarZip } from "@/lib/topocad/zip"
import { arquivosShapefile, gerarCsv, gerarGeoJson, type MetaExport } from "@/lib/export/formatos"
import { arquivosDocx } from "@/lib/export/memorial-docx"
import { converterParaUtm, ErroEntrada, LIMITES, lerEntrada } from "@/lib/conversor/entrada"
import type { Vertice } from "@/lib/topocad/tipos"

export const runtime = "nodejs"

const SAIDAS = ["xlsx", "dxf", "kml", "shp", "geojson", "csv", "docx"] as const
type Saida = (typeof SAIDAS)[number]

/** Conversor de arquivos de entrada (Beta): recebe KML, KMZ, GeoJSON, CSV ou DXF e devolve XLSX, DXF, KML, SHP, GeoJSON, CSV ou DOCX. */
export async function POST(request: Request): Promise<Response> {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")

  const declarado = Number(request.headers.get("content-length") ?? 0)
  if (declarado > LIMITES.bytes + 65536) return erroApi(413, "ARQUIVO_GRANDE", "O arquivo passa de 10 MB.")

  let form: FormData
  try { form = await request.formData() } catch { return erroApi(400, "REQUISICAO_INVALIDA", "Envie o arquivo em um formulário.") }
  const arquivo = form.get("arquivo")
  const saida = String(form.get("saida") ?? "") as Saida
  if (!(arquivo instanceof File)) return erroApi(400, "SEM_ARQUIVO", "Escolha um arquivo para converter.")
  if (!SAIDAS.includes(saida)) return erroApi(400, "SAIDA_INVALIDA", "Escolha um formato de saída: xlsx, dxf, kml, shp, geojson, csv ou docx.")

  if (saida === "kml" && !(await canUseFeature(userId, "export_kml"))) return erroApi(403, "RECURSO_INDISPONIVEL", "A exportação KML não está disponível para o seu plano.")
  if (["shp", "geojson", "csv", "docx"].includes(saida) && (await situacaoDoPlano(userId)).nivel !== "max") return erroApi(403, "RECURSO_INDISPONIVEL", "Este formato faz parte do plano Max.")

  const limite = await verificarLimiteOcr(userId, "conversor")
  if (!limite.ok) return erroApi(429, "LIMITE", limite.mensagem)

  const fusoTxt = String(form.get("fuso") ?? "").trim()
  const hemTxt = String(form.get("hemisferio") ?? "").trim().toUpperCase()
  const fuso = fusoTxt ? Number(fusoTxt) : undefined
  if (fuso !== undefined && (!Number.isInteger(fuso) || fuso < 1 || fuso > 60)) return erroApi(400, "CRS_INVALIDO", "Fuso UTM inválido (1 a 60).")
  if (hemTxt && hemTxt !== "S" && hemTxt !== "N") return erroApi(400, "CRS_INVALIDO", "Hemisfério deve ser S ou N.")

  try {
    const dados = new Uint8Array(await arquivo.arrayBuffer())
    const r = converterParaUtm(lerEntrada(arquivo.name, dados), { fuso, hemisferio: (hemTxt || undefined) as "S" | "N" | undefined })
    const projeto = arquivo.name.replace(/\.[^.]+$/, "").slice(0, 60) || "conversao"
    const base = { headers: { "X-GeoMarkBR-Avisos": encodeURIComponent(r.avisos.join(" | ")) } }
    const baixar = (corpo: BodyInit, tipo: string, ext: string, sufixo = "") =>
      new Response(corpo, { headers: { ...base.headers, "Content-Type": tipo, "Content-Disposition": `attachment; filename="${nomeArquivo(projeto + sufixo, ext)}"` } })

    const vs = r.vertices.map((v) => ({ nome: v.nome, este: v.este, norte: v.norte, azimuteDms: v.azimuteDms, distanciaM: v.distanciaM }))
    const meta: MetaExport = { projeto, municipio: "", areaM2: r.areaM2, perimetroM: r.perimetroM, datum: "SIRGAS 2000", zona: r.fuso, hemisferio: r.hemisferio }

    if (saida === "csv") return baixar(gerarCsv(vs, meta), "text/csv; charset=utf-8", "csv")
    if (saida === "geojson") return baixar(gerarGeoJson(vs, meta), "application/geo+json", "geojson")
    if (saida === "shp") return baixar(new Uint8Array(criarZip(arquivosShapefile(vs, meta))), "application/zip", "zip", "-shapefile")
    if (saida === "docx") {
      const docx = criarZip(arquivosDocx(vs.map((v) => ({ ...v, confrontacao: "" })), { projeto, municipio: "", datum: "SIRGAS 2000", fuso: `Fuso ${r.fuso}${r.hemisferio}`, areaM2: r.areaM2, perimetroM: r.perimetroM, emitidoEm: new Date() }))
      return baixar(new Uint8Array(docx), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx", "-memorial")
    }
    if (saida === "kml") {
      const kml = buildKml({ vertices: r.vertices.map((v) => ({ name: v.nome, easting: v.este, northing: v.norte })), datum: "SIRGAS 2000", zone: r.fuso, hemisphere: r.hemisferio, metadata: { propertyName: projeto, owner: "", municipality: "", areaHa: r.areaM2 / 10000, perimeterM: r.perimetroM } })
      return baixar(kml, "application/vnd.google-earth.kml+xml", "kml")
    }

    const vertices: Vertice[] = r.vertices.map((v, i) => ({
      seq: i + 1, codigo: v.nome, lonDms: "", latDms: "", lon: v.lon, lat: v.lat, altitude: null,
      vante: r.vertices[(i + 1) % r.vertices.length].nome, azimuteDms: v.azimuteDms, distancia: v.distanciaM, confrontacao: "",
      este: v.este, norte: v.norte, editado: false,
    }))
    if (saida === "dxf") return baixar(gerarDxf(vertices), "application/dxf", "dxf")
    const crs = { datum: "SIRGAS 2000" as const, fuso: r.fuso, hemisferio: r.hemisferio, epsg: (r.hemisferio === "S" ? 31960 : 31954) + r.fuso, nome: `SIRGAS 2000 / UTM zone ${r.fuso}${r.hemisferio}` }
    const xlsx = gerarXlsx(vertices, crs, [["Projeto", projeto], ["Origem", `Convertido de ${r.formato.toUpperCase()} (Beta)`], ["Área (m²)", r.areaM2], ["Perímetro (m)", r.perimetroM]])
    return baixar(new Uint8Array(xlsx), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx")
  } catch (e) {
    if (e instanceof ErroEntrada) return erroApi(422, e.codigo, e.message)
    return erroApi(500, "ERRO_CONVERSAO", "Não foi possível converter este arquivo.")
  }
}
