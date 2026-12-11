// Exportações extras do plano Max: GeoJSON, CSV de vértices e Shapefile (ZIP com polígono e pontos).
import proj4 from "proj4"

export interface VerticeExport {
  nome: string
  este: number
  norte: number
  azimuteDms?: string
  distanciaM?: number
  confrontacao?: string
}

export interface MetaExport {
  projeto: string
  municipio: string
  areaM2: number
  perimetroM: number
  datum: string
  zona: number
  hemisferio: "S" | "N"
}

const utmDef = (zona: number, h: "S" | "N") => `+proj=utm +zone=${zona}${h === "S" ? " +south" : ""} +ellps=GRS80 +units=m +no_defs`

function paraGeografico(v: VerticeExport, m: MetaExport): [number, number] {
  const [lon, lat] = proj4(utmDef(m.zona, m.hemisferio), "EPSG:4326", [v.este, v.norte])
  return [Number(lon.toFixed(9)), Number(lat.toFixed(9))]
}

/** Anel fechado, no sentido anti-horário (regra da RFC 7946 para o anel externo). */
function anel<T extends { x: number; y: number }>(pts: T[], horario = false): T[] {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length
    s += pts[i].x * pts[j].y - pts[j].x * pts[i].y
  }
  const ordenado = (s > 0) === !horario ? pts : [...pts].reverse()
  return [...ordenado, ordenado[0]]
}

export function gerarGeoJson(vs: VerticeExport[], m: MetaExport): string {
  const geo = vs.map((v) => ({ nome: v.nome, c: paraGeografico(v, m) }))
  const poligono = anel(geo.map((g) => ({ x: g.c[0], y: g.c[1], nome: g.nome }))).map((p) => [p.x, p.y])
  return JSON.stringify({
    type: "FeatureCollection",
    name: m.projeto,
    features: [
      {
        type: "Feature",
        properties: { tipo: "poligono", projeto: m.projeto, municipio: m.municipio, area_m2: Number(m.areaM2.toFixed(2)), area_ha: Number((m.areaM2 / 1e4).toFixed(4)), perimetro_m: Number(m.perimetroM.toFixed(2)), datum_origem: m.datum },
        geometry: { type: "Polygon", coordinates: [poligono] },
      },
      ...geo.map((g, i) => ({
        type: "Feature",
        properties: { tipo: "vertice", nome: g.nome, este: vs[i].este, norte: vs[i].norte },
        geometry: { type: "Point", coordinates: g.c },
      })),
    ],
  })
}

const celulaCsv = (v: string | number) => {
  const t = typeof v === "number" ? v.toFixed(3).replace(".", ",") : v
  return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

/** CSV para Excel brasileiro: separador ponto e vírgula, decimal com vírgula, UTF-8 com BOM. */
export function gerarCsv(vs: VerticeExport[], m: MetaExport): string {
  const linhas = [["vertice", "este_m", "norte_m", "azimute", "distancia_m", "confrontacao"]]
  for (const v of vs) linhas.push([v.nome, v.este, v.norte, v.azimuteDms ?? "", v.distanciaM ?? "", v.confrontacao ?? ""] as never)
  return "﻿" + linhas.map((l) => l.map((c) => celulaCsv(c as string | number)).join(";")).join("\r\n") + `\r\n`
}

export function prjSirgasUtm(zona: number, h: "S" | "N"): string {
  const cm = zona * 6 - 183
  return `PROJCS["SIRGAS 2000 / UTM zone ${zona}${h}",GEOGCS["SIRGAS 2000",DATUM["Sistema_de_Referencia_Geocentrico_para_las_AmericaS_2000",SPHEROID["GRS 1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${cm}],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",${h === "S" ? 10000000 : 0}],UNIT["metre",1]]`
}

interface CampoDbf { nome: string; tipo: "C" | "N"; tam: number; dec?: number }

function dbf(campos: CampoDbf[], registros: (string | number)[][]): Uint8Array {
  const tamReg = 1 + campos.reduce((a, c) => a + c.tam, 0)
  const tamCab = 32 + campos.length * 32 + 1
  const buf = new Uint8Array(tamCab + registros.length * tamReg + 1)
  const dv = new DataView(buf.buffer)
  buf[0] = 3
  buf[1] = 126; buf[2] = 12; buf[3] = 10
  dv.setUint32(4, registros.length, true)
  dv.setUint16(8, tamCab, true)
  dv.setUint16(10, tamReg, true)
  campos.forEach((c, i) => {
    const o = 32 + i * 32
    buf.set(Buffer.from(c.nome.slice(0, 10), "latin1"), o)
    buf[o + 11] = c.tipo.charCodeAt(0)
    buf[o + 16] = c.tam
    buf[o + 17] = c.dec ?? 0
  })
  buf[32 + campos.length * 32] = 0x0d
  registros.forEach((r, ri) => {
    let o = tamCab + ri * tamReg
    buf[o++] = 0x20
    campos.forEach((c, ci) => {
      const valor = r[ci]
      const txt = c.tipo === "N" ? Number(valor).toFixed(c.dec ?? 0).padStart(c.tam, " ") : String(valor)
      const bytes = Buffer.from(txt, "utf8").subarray(0, c.tam)
      buf.fill(0x20, o, o + c.tam)
      if (c.tipo === "N") buf.set(bytes.subarray(Math.max(0, bytes.length - c.tam)), o)
      else buf.set(bytes, o)
      o += c.tam
    })
  })
  buf[buf.length - 1] = 0x1a
  return buf
}

function shp(tipo: 1 | 5, geometrias: { x: number; y: number }[][]): { shp: Uint8Array; shx: Uint8Array } {
  const todos = geometrias.flat()
  const xs = todos.map((p) => p.x), ys = todos.map((p) => p.y)
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const conteudos = geometrias.map((g) => {
    if (tipo === 1) {
      const b = new Uint8Array(20); const d = new DataView(b.buffer)
      d.setInt32(0, 1, true); d.setFloat64(4, g[0].x, true); d.setFloat64(12, g[0].y, true)
      return b
    }
    const bx = g.map((p) => p.x), by = g.map((p) => p.y)
    const b = new Uint8Array(44 + 4 + g.length * 16); const d = new DataView(b.buffer)
    d.setInt32(0, 5, true)
    ;[Math.min(...bx), Math.min(...by), Math.max(...bx), Math.max(...by)].forEach((v, i) => d.setFloat64(4 + i * 8, v, true))
    d.setInt32(36, 1, true); d.setInt32(40, g.length, true); d.setInt32(44, 0, true)
    g.forEach((p, i) => { d.setFloat64(48 + i * 16, p.x, true); d.setFloat64(56 + i * 16, p.y, true) })
    return b
  })
  const tamShp = 100 + conteudos.reduce((a, c) => a + 8 + c.length, 0)
  const tamShx = 100 + conteudos.length * 8
  const cab = (tam: number) => {
    const b = new Uint8Array(100); const d = new DataView(b.buffer)
    d.setInt32(0, 9994, false); d.setInt32(24, tam / 2, false); d.setInt32(28, 1000, true); d.setInt32(32, tipo, true)
    bbox.forEach((v, i) => d.setFloat64(36 + i * 8, v, true))
    return b
  }
  const a = new Uint8Array(tamShp), x = new Uint8Array(tamShx)
  a.set(cab(tamShp), 0); x.set(cab(tamShx), 0)
  const da = new DataView(a.buffer), dx = new DataView(x.buffer)
  let off = 100
  conteudos.forEach((c, i) => {
    da.setInt32(off, i + 1, false); da.setInt32(off + 4, c.length / 2, false); a.set(c, off + 8)
    dx.setInt32(100 + i * 8, off / 2, false); dx.setInt32(104 + i * 8, c.length / 2, false)
    off += 8 + c.length
  })
  return { shp: a, shx: x }
}

/** Arquivos de dois shapefiles em UTM (poligono e vertices), cada um com .prj e .cpg; o chamador monta o ZIP. */
export function arquivosShapefile(vs: VerticeExport[], m: MetaExport): { nome: string; conteudo: string | Uint8Array }[] {
  const prj = prjSirgasUtm(m.zona, m.hemisferio)
  const ring = anel(vs.map((v) => ({ x: v.este, y: v.norte })), true)
  const pol = shp(5, [ring])
  const pts = shp(1, vs.map((v) => [{ x: v.este, y: v.norte }]))
  const dbfPol = dbf(
    [{ nome: "PROJETO", tipo: "C", tam: 80 }, { nome: "MUNICIPIO", tipo: "C", tam: 60 }, { nome: "AREA_M2", tipo: "N", tam: 18, dec: 2 }, { nome: "AREA_HA", tipo: "N", tam: 18, dec: 4 }, { nome: "PERIM_M", tipo: "N", tam: 18, dec: 2 }],
    [[m.projeto, m.municipio, m.areaM2, m.areaM2 / 1e4, m.perimetroM]],
  )
  const dbfPts = dbf(
    [{ nome: "VERTICE", tipo: "C", tam: 20 }, { nome: "ESTE", tipo: "N", tam: 18, dec: 3 }, { nome: "NORTE", tipo: "N", tam: 18, dec: 3 }],
    vs.map((v) => [v.nome, v.este, v.norte]),
  )
  return [
    { nome: "poligono.shp", conteudo: pol.shp }, { nome: "poligono.shx", conteudo: pol.shx }, { nome: "poligono.dbf", conteudo: dbfPol }, { nome: "poligono.prj", conteudo: prj }, { nome: "poligono.cpg", conteudo: "UTF-8" },
    { nome: "vertices.shp", conteudo: pts.shp }, { nome: "vertices.shx", conteudo: pts.shx }, { nome: "vertices.dbf", conteudo: dbfPts }, { nome: "vertices.prj", conteudo: prj }, { nome: "vertices.cpg", conteudo: "UTF-8" },
  ]
}
