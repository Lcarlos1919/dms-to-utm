import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import type { ResultadoConferencia } from "./conferencia"
import type { Selo } from "./selo"

export interface DadosLaudo {
  projeto: string
  municipio: string
  datum: string
  fuso: string
  emitidoEm: Date
  resultado: ResultadoConferencia
  selo?: Selo
  areaDeclaradaHa?: number | null
  /** Pro: uma página só, com os lados divergentes. Max: todos os lados. */
  resumido?: boolean
}

const fmt = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })

function dms(graus: number) {
  const t = Math.round(graus * 3600)
  return `${Math.floor(t / 3600)}°${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}'${String(t % 60).padStart(2, "0")}"`
}

// Fontes padrão do PDF cobrem o português (WinAnsi); troca o que ficar de fora.
const seguro = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "?")

export async function gerarLaudoPdf(d: DadosLaudo): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const fonte = await doc.embedFont(StandardFonts.Helvetica)
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold)
  const W = 595, H = 842, M = 40
  let page: PDFPage = doc.addPage([W, H])
  let y = H - M

  const texto = (t: string, x: number, size = 9, f: PDFFont = fonte, cor = rgb(0.1, 0.1, 0.1)) =>
    page.drawText(seguro(t), { x, y, size, font: f, color: cor })
  const nova = () => { page = doc.addPage([W, H]); y = H - M }
  const linha = (h = 14) => { y -= h; if (y < M + 30) nova() }

  const r = d.resultado
  texto("Laudo de conferência geométrica", M, 16, negrito)
  linha(18)
  texto(`${d.projeto}${d.municipio ? ` · ${d.municipio}` : ""}`, M, 10)
  linha()
  texto(`${d.datum} · ${d.fuso} · emitido em ${d.emitidoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`, M, 8, fonte, rgb(0.4, 0.4, 0.4))
  linha(22)

  const ok = r.veredito === "conferido"
  texto(ok ? "Resultado: conferido, sem divergências acima das tolerâncias." : `Resultado: requer atenção (${r.divergencias} lado(s) divergente(s)${r.editados ? `, ${r.editados} vértice(s) editado(s)` : ""}).`, M, 10, negrito, ok ? rgb(0.1, 0.45, 0.2) : rgb(0.7, 0.35, 0))
  linha(20)

  if (d.selo) {
    const cor = d.selo.nivel === "alta" ? rgb(0.1, 0.45, 0.2) : d.selo.nivel === "media" ? rgb(0.7, 0.45, 0) : rgb(0.75, 0.2, 0.1)
    texto(`Selo GeoMark: ${d.selo.rotulo}`, M, 12, negrito, cor)
    linha(14)
    for (const m of d.selo.motivos.slice(0, 5)) { texto(`- ${m}`, M + 6, 8.5); linha(11) }
    linha(8)
  }

  const resumo: [string, string][] = [
    ["Área calculada pelas coordenadas", `${fmt(r.areaM2)} m² (${fmt(r.areaHa, 4)} ha)`],
    ["Perímetro do memorial / das coordenadas", `${fmt(r.perimetroMemorial)} m / ${fmt(r.perimetroCalculado)} m`],
    ["Erro de fechamento linear", `${fmt(r.erroFechamento, 3)} m${r.precisao ? ` (1:${Math.round(r.precisao).toLocaleString("pt-BR")})` : ""}`],
    ...(d.areaDeclaradaHa ? [["Área declarada no memorial", `${fmt(d.areaDeclaradaHa * 10000)} m² (${fmt(d.areaDeclaradaHa, 4)} ha)${d.selo?.difAreaPct != null ? ` · diferença ${fmt(d.selo.difAreaPct)}%` : ""}`] as [string, string]] : []),
    ["Lados / divergentes", `${r.lados.length} / ${r.divergencias}`],
  ]
  for (const [k, v] of resumo) { texto(k, M, 9, fonte, rgb(0.4, 0.4, 0.4)); texto(v, M + 250, 9, negrito); linha() }
  linha(6)

  const cols = [M, M + 70, M + 140, M + 215, M + 285, M + 365, M + 450]
  const cab = ["De", "Para", "Dist. memorial", "Dist. calculada", "Azim. memorial", "Azim. calculado", "Situação"]
  cab.forEach((c, i) => texto(c, cols[i], 8, negrito))
  linha(12)
  const lista = d.resumido ? r.lados.filter((l) => l.divergente).slice(0, 14) : r.lados
  if (d.resumido && lista.length === 0) { texto("Nenhum lado divergente. Laudo completo, lado a lado, no plano Max.", M, 8.5, fonte, rgb(0.4, 0.4, 0.4)); linha(12) }
  for (const l of lista) {
    const cor = l.divergente ? rgb(0.75, 0.25, 0) : rgb(0.1, 0.1, 0.1)
    const cel = [
      l.de, l.para, fmt(l.distanciaMemorial), fmt(l.distanciaCalculada),
      l.azimuteMemorial !== null ? dms(l.azimuteMemorial) : "-", dms(l.azimuteCalculado),
      l.divergente ? "Divergente" : "OK",
    ]
    cel.forEach((c, i) => texto(c, cols[i], 8, fonte, cor))
    linha(12)
  }
  linha(10)
  const aviso = [
    "Tolerâncias: distância 0,05 m; azimute 60\"; fechamento 0,10 m. Compara o que o memorial informa com o que as",
    "coordenadas UTM resultam. Conferência automática: não substitui a análise do responsável técnico nem a certificação.",
  ]
  for (const a of aviso) { texto(a, M, 7.5, fonte, rgb(0.4, 0.4, 0.4)); linha(10) }
  texto("Gerado com GeoMark · geomarkbr.vercel.app", M, 7.5, fonte, rgb(0.55, 0.55, 0.55))
  return doc.save()
}
