// Conversor de arquivos de entrada (Beta): KML, KMZ, GeoJSON, CSV e DXF viram uma lista de vértices em UTM.
// Leitura só de texto: nada do arquivo é executado, nenhuma entidade XML externa é resolvida e o KMZ é
// descompactado em memória com limite de tamanho. Implementação própria, sem dependências além de proj4.
import { inflateRawSync } from "node:zlib"
import proj4 from "proj4"

export type FormatoEntrada = "kml" | "kmz" | "geojson" | "csv" | "dxf"

export const LIMITES = { bytes: 10 * 1024 * 1024, descompactado: 20 * 1024 * 1024, pontos: 50_000, entradasZip: 200 } as const

export class ErroEntrada extends Error {
  codigo: string
  constructor(codigo: string, mensagem: string) {
    super(mensagem)
    this.codigo = codigo
  }
}

export interface PontoEntrada { nome: string; x: number; y: number }
export interface LeituraEntrada { formato: FormatoEntrada; pontos: PontoEntrada[]; origem: "geografica" | "utm" | "indefinida"; avisos: string[] }

export interface VerticeConvertido {
  nome: string; este: number; norte: number; lon: number; lat: number
  azimuteDms: string; distanciaM: number
}
export interface ResultadoConversao {
  formato: FormatoEntrada; fuso: number; hemisferio: "S" | "N"; vertices: VerticeConvertido[]
  areaM2: number; perimetroM: number; avisos: string[]
}

const EXT: Record<string, FormatoEntrada> = { kml: "kml", kmz: "kmz", geojson: "geojson", json: "geojson", csv: "csv", txt: "csv", dxf: "dxf" }

/** Verificação de segurança do arquivo: extensão, tamanho e conteúdo compatível. Não executa nada. */
export function verificarArquivo(nome: string, dados: Uint8Array): FormatoEntrada {
  const ext = nome.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ""
  const formato = EXT[ext]
  if (!formato) throw new ErroEntrada("FORMATO_NAO_SUPORTADO", "Formato não suportado. Envie KML, KMZ, GeoJSON, CSV ou DXF.")
  if (dados.length === 0) throw new ErroEntrada("ARQUIVO_VAZIO", "O arquivo está vazio.")
  if (dados.length > LIMITES.bytes) throw new ErroEntrada("ARQUIVO_GRANDE", "O arquivo passa de 10 MB.")
  const zip = dados[0] === 0x50 && dados[1] === 0x4b && dados[2] === 0x03 && dados[3] === 0x04
  if (formato === "kmz") {
    if (!zip) throw new ErroEntrada("ARQUIVO_INVALIDO", "O arquivo não é um KMZ válido.")
    return formato
  }
  if (zip) throw new ErroEntrada("ARQUIVO_INVALIDO", "O conteúdo do arquivo não corresponde à extensão.")
  if (dados.subarray(0, 65536).includes(0)) throw new ErroEntrada("ARQUIVO_INVALIDO", "O arquivo não é de texto. Envie o formato original (não binário).")
  return formato
}

function texto(dados: Uint8Array): string {
  let t = new TextDecoder("utf-8").decode(dados)
  if (t.includes("�")) t = new TextDecoder("latin1").decode(dados)
  return t.replace(/^﻿/, "")
}

/** Nome seguro para planilha e CAD: sem controles, curto e sem início de fórmula (= + - @). */
export function limparNome(bruto: string, padrao: string): string {
  let n = bruto.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40)
  if (/^[=+\-@]/.test(n)) n = `_${n}`
  return n || padrao
}

// ───────── KMZ (zip lido à mão, só a entrada KML, com limite de descompressão) ─────────
function lerKmz(dados: Uint8Array): string {
  const buf = Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength)
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new ErroEntrada("ARQUIVO_INVALIDO", "KMZ corrompido.")
  const total = buf.readUInt16LE(eocd + 10)
  if (total > LIMITES.entradasZip) throw new ErroEntrada("ARQUIVO_SUSPEITO", "KMZ com arquivos demais.")
  let pos = buf.readUInt32LE(eocd + 16)
  const kmls: { nome: string; metodo: number; tam: number; desc: number; local: number }[] = []
  for (let n = 0; n < total; n++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) throw new ErroEntrada("ARQUIVO_INVALIDO", "KMZ corrompido.")
    const metodo = buf.readUInt16LE(pos + 10), tam = buf.readUInt32LE(pos + 20), desc = buf.readUInt32LE(pos + 24)
    const ln = buf.readUInt16LE(pos + 28), le = buf.readUInt16LE(pos + 30), lc = buf.readUInt16LE(pos + 32)
    const nome = buf.subarray(pos + 46, pos + 46 + ln).toString("utf8")
    if (/\.kml$/i.test(nome) && !nome.includes("..")) kmls.push({ nome, metodo, tam, desc, local: buf.readUInt32LE(pos + 42) })
    pos += 46 + ln + le + lc
  }
  const e = kmls.find((k) => /(^|\/)doc\.kml$/i.test(k.nome)) ?? kmls[0]
  if (!e) throw new ErroEntrada("KMZ_SEM_KML", "O KMZ não contém um arquivo KML.")
  if (e.desc > LIMITES.descompactado) throw new ErroEntrada("ARQUIVO_SUSPEITO", "O KML dentro do KMZ é grande demais.")
  if (buf.readUInt32LE(e.local) !== 0x04034b50) throw new ErroEntrada("ARQUIVO_INVALIDO", "KMZ corrompido.")
  const ini = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28)
  const bruto = buf.subarray(ini, ini + e.tam)
  try {
    const saida = e.metodo === 0 ? bruto : e.metodo === 8 ? inflateRawSync(bruto, { maxOutputLength: LIMITES.descompactado }) : null
    if (!saida) throw new ErroEntrada("ARQUIVO_INVALIDO", "Compressão de KMZ não suportada.")
    return texto(saida)
  } catch (err) {
    if (err instanceof ErroEntrada) throw err
    throw new ErroEntrada("ARQUIVO_SUSPEITO", "Não foi possível abrir o KMZ com segurança.")
  }
}

// ───────── KML ─────────
function xmlSeguro(t: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(t)) throw new ErroEntrada("ARQUIVO_SUSPEITO", "XML com DOCTYPE/ENTITY foi recusado por segurança.")
}
const semTags = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").trim()

function coordsKml(bloco: string): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (const t of bloco.trim().split(/\s+/)) {
    const [x, y] = t.split(",").map(Number)
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y })
  }
  return out
}
/** Remove o último ponto quando repete o primeiro (anel fechado). */
function abrirAnel<T extends { x: number; y: number }>(p: T[]): T[] {
  return p.length > 3 && p[0].x === p[p.length - 1].x && p[0].y === p[p.length - 1].y ? p.slice(0, -1) : p
}
const areaAbs = (p: { x: number; y: number }[]) => {
  let s = 0
  for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length; s += p[i].x * p[j].y - p[j].x * p[i].y }
  return Math.abs(s / 2)
}

function lerKml(t: string): PontoEntrada[] {
  xmlSeguro(t)
  const aneis: { x: number; y: number }[][] = []
  for (const m of t.matchAll(/<Polygon[\s>][\s\S]*?<\/Polygon>/gi)) {
    const ext = m[0].match(/<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i)
    if (ext) aneis.push(abrirAnel(coordsKml(ext[1])))
  }
  if (aneis.length) {
    const maior = aneis.sort((a, b) => areaAbs(b) - areaAbs(a))[0]
    return maior.map((p, i) => ({ nome: `P-${String(i + 1).padStart(2, "0")}`, ...p }))
  }
  const pts: PontoEntrada[] = []
  for (const m of t.matchAll(/<Placemark[\s>][\s\S]*?<\/Placemark>/gi)) {
    const nome = semTags(m[0].match(/<name>([\s\S]*?)<\/name>/i)?.[1] ?? "")
    const pt = m[0].match(/<Point[\s>][\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i)
    if (pt) { const c = coordsKml(pt[1])[0]; if (c) pts.push({ nome: nome || `P-${String(pts.length + 1).padStart(2, "0")}`, ...c }) }
  }
  if (pts.length) return pts
  const linha = t.match(/<LineString[\s>][\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i)
  if (linha) return abrirAnel(coordsKml(linha[1])).map((p, i) => ({ nome: `P-${String(i + 1).padStart(2, "0")}`, ...p }))
  return []
}

// ───────── GeoJSON ─────────
function lerGeoJson(t: string): PontoEntrada[] {
  let j: unknown
  try { j = JSON.parse(t) } catch { throw new ErroEntrada("ARQUIVO_INVALIDO", "GeoJSON inválido (não é um JSON legível).") }
  const aneis: { x: number; y: number }[][] = []
  const pts: PontoEntrada[] = []
  const par = (c: unknown) => (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number" ? { x: c[0] as number, y: c[1] as number } : null)
  const anelDe = (c: unknown) => (Array.isArray(c) ? c.map(par).filter((p): p is { x: number; y: number } => !!p) : [])
  const visitar = (g: any, props: any, prof = 0): void => {
    if (!g || typeof g !== "object" || prof > 8) return
    switch (g.type) {
      case "FeatureCollection": return void (Array.isArray(g.features) ? g.features : []).forEach((f: any) => visitar(f, null, prof + 1))
      case "Feature": return visitar(g.geometry, g.properties, prof + 1)
      case "GeometryCollection": return void (Array.isArray(g.geometries) ? g.geometries : []).forEach((x: any) => visitar(x, props, prof + 1))
      case "Polygon": return void (Array.isArray(g.coordinates) && aneis.push(abrirAnel(anelDe(g.coordinates[0]))))
      case "MultiPolygon": return void (Array.isArray(g.coordinates) ? g.coordinates : []).forEach((pl: unknown) => Array.isArray(pl) && aneis.push(abrirAnel(anelDe(pl[0]))))
      case "Point": { const p = par(g.coordinates); if (p) pts.push({ nome: String(props?.nome ?? props?.name ?? props?.vertice ?? `P-${String(pts.length + 1).padStart(2, "0")}`), ...p }); return }
      case "LineString": { const a = abrirAnel(anelDe(g.coordinates)); if (a.length >= 3 && !aneis.length) aneis.push(a) }
    }
  }
  visitar(j, null)
  const maior = aneis.sort((a, b) => areaAbs(b) - areaAbs(a))[0]
  if (maior) return maior.map((p, i) => ({ nome: `P-${String(i + 1).padStart(2, "0")}`, ...p }))
  return pts
}

// ───────── CSV ─────────
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "")
const numero = (s: string): number => {
  const t = s.trim().replace(/\s/g, "")
  if (!t) return NaN
  const v = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t
  return /^[-+]?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN
}
function celulasCsv(linha: string, sep: string): string[] {
  const out: string[] = []; let atual = "", asp = false
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]
    if (asp) { if (c === '"') { if (linha[i + 1] === '"') { atual += '"'; i++ } else asp = false } else atual += c }
    else if (c === '"') asp = true
    else if (c === sep) { out.push(atual); atual = "" }
    else atual += c
  }
  return [...out, atual]
}
function lerCsv(t: string): PontoEntrada[] {
  const linhas = t.split(/\r?\n/).filter((l) => l.trim())
  if (linhas.length < 2) return []
  const sep = [";", "\t", ","].map((s) => [s, linhas[0].split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const cel = linhas.map((l) => celulasCsv(l, sep))
  const cab = cel[0].map(norm)
  const idx = (nomes: string[]) => cab.findIndex((c) => nomes.includes(c))
  const temCab = cel[0].every((c) => Number.isNaN(numero(c)))
  let ix = idx(["este", "estem", "x", "easting", "lon", "longitude", "long"])
  let iy = idx(["norte", "nortem", "y", "northing", "lat", "latitude"])
  let inome = idx(["nome", "ponto", "vertice", "codigo", "id", "marco", "p"])
  if (!temCab || ix < 0 || iy < 0) {
    // Sem cabeçalho reconhecido: as duas primeiras colunas numéricas seguidas são X e Y; texto antes delas é o nome.
    const l = cel[temCab ? 1 : 0]
    const a = l.findIndex((c, i) => !Number.isNaN(numero(c)) && !Number.isNaN(numero(l[i + 1] ?? "")))
    if (a < 0) return []
    ix = a; iy = a + 1; inome = a > 0 ? 0 : -1
  }
  const pts: PontoEntrada[] = []
  for (const l of cel.slice(temCab ? 1 : 0)) {
    const x = numero(l[ix] ?? ""), y = numero(l[iy] ?? "")
    if (Number.isNaN(x) || Number.isNaN(y)) continue
    pts.push({ nome: inome >= 0 && l[inome] ? l[inome] : `P-${String(pts.length + 1).padStart(2, "0")}`, x, y })
  }
  return pts
}

// ───────── DXF (texto: pares código/valor; só leitura de LWPOLYLINE, POLYLINE, POINT) ─────────
function lerDxf(t: string): PontoEntrada[] {
  const l = t.split(/\r?\n/)
  const pares: [number, string][] = []
  for (let i = 0; i + 1 < l.length; i += 2) pares.push([Number(l[i].trim()), l[i + 1].trim()])
  if (!pares.some(([c, v]) => c === 0 && v === "SECTION")) throw new ErroEntrada("ARQUIVO_INVALIDO", "Não parece um DXF em texto (ASCII). DXF binário não é suportado.")
  const polis: { x: number; y: number }[][] = []
  const pontos: { x: number; y: number }[] = []
  let i = 0
  while (i < pares.length) {
    const [c, v] = pares[i]
    if (c !== 0) { i++; continue }
    if (v === "LWPOLYLINE") {
      const p: { x: number; y: number }[] = []; i++
      while (i < pares.length && pares[i][0] !== 0) {
        if (pares[i][0] === 10) { const y = pares[i + 1]?.[0] === 20 ? Number(pares[i + 1][1]) : NaN; p.push({ x: Number(pares[i][1]), y }) }
        i++
      }
      polis.push(abrirAnel(p.filter((q) => Number.isFinite(q.x) && Number.isFinite(q.y))))
    } else if (v === "POLYLINE") {
      const p: { x: number; y: number }[] = []; i++
      while (i < pares.length && !(pares[i][0] === 0 && pares[i][1] === "SEQEND")) {
        if (pares[i][0] === 0 && pares[i][1] === "VERTEX") {
          let x = NaN, y = NaN; i++
          while (i < pares.length && pares[i][0] !== 0) { if (pares[i][0] === 10) x = Number(pares[i][1]); if (pares[i][0] === 20) y = Number(pares[i][1]); i++ }
          if (Number.isFinite(x) && Number.isFinite(y)) p.push({ x, y })
        } else i++
      }
      polis.push(abrirAnel(p))
    } else if (v === "POINT") {
      let x = NaN, y = NaN; i++
      while (i < pares.length && pares[i][0] !== 0) { if (pares[i][0] === 10) x = Number(pares[i][1]); if (pares[i][0] === 20) y = Number(pares[i][1]); i++ }
      if (Number.isFinite(x) && Number.isFinite(y)) pontos.push({ x, y })
    } else i++
  }
  const base = polis.filter((p) => p.length >= 3).sort((a, b) => areaAbs(b) - areaAbs(a))[0] ?? pontos
  return base.map((p, k) => ({ nome: `P-${String(k + 1).padStart(2, "0")}`, ...p }))
}

export function lerEntrada(nome: string, dados: Uint8Array): LeituraEntrada {
  const formato = verificarArquivo(nome, dados)
  const t = formato === "kmz" ? lerKmz(dados) : texto(dados)
  const pontos = (formato === "kml" || formato === "kmz" ? lerKml(t) : formato === "geojson" ? lerGeoJson(t) : formato === "csv" ? lerCsv(t) : lerDxf(t)).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  if (pontos.length > LIMITES.pontos) throw new ErroEntrada("ARQUIVO_SUSPEITO", "Pontos demais no arquivo.")
  const geo = pontos.length > 0 && pontos.every((p) => Math.abs(p.x) <= 180 && Math.abs(p.y) <= 90)
  const origem = formato === "kml" || formato === "kmz" || formato === "geojson" ? "geografica" : geo ? "geografica" : pontos.length ? "utm" : "indefinida"
  return { formato, pontos, origem, avisos: [] }
}

// ───────── validação e conversão ─────────
function cruza(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }) {
  const o = (p: typeof a, q: typeof a, r: typeof a) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)
}
function autoIntersecta(p: { x: number; y: number }[]): boolean {
  const n = p.length
  if (n > 2000) return false
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (cruza(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return true
    }
  return false
}

function dms(graus: number): string {
  const t = Math.round(((graus % 360) + 360) % 360 * 3600) % 1_296_000
  return `${Math.floor(t / 3600)}°${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}'${String(t % 60).padStart(2, "0")}"`
}

export interface OpcoesConversao { fuso?: number; hemisferio?: "S" | "N" }

/** Valida e converte para UTM (SIRGAS 2000). KML/GeoJSON são geográficos; CSV/DXF em UTM exigem fuso e hemisfério. */
export function converterParaUtm(leitura: LeituraEntrada, op: OpcoesConversao = {}): ResultadoConversao {
  const avisos = [...leitura.avisos]
  const brutos: PontoEntrada[] = []
  for (const p of leitura.pontos) {
    const ant = brutos[brutos.length - 1]
    if (ant && ant.x === p.x && ant.y === p.y) { avisos.push(`Ponto repetido removido (${p.nome}).`); continue }
    brutos.push(p)
  }
  if (brutos.length < 3) throw new ErroEntrada("VERTICES_INSUFICIENTES", "O arquivo precisa ter pelo menos 3 vértices distintos.")

  let fuso: number, hemisferio: "S" | "N"
  const nomes = brutos.map((p, i) => limparNome(p.nome, `P-${String(i + 1).padStart(2, "0")}`))
  let este: number[], norte: number[], lon: number[], lat: number[]
  if (leitura.origem === "geografica") {
    const cx = brutos.reduce((a, p) => a + p.x, 0) / brutos.length, cy = brutos.reduce((a, p) => a + p.y, 0) / brutos.length
    if (brutos.some((p) => p.x < -74 || p.x > -34 || p.y < -34 || p.y > 6)) throw new ErroEntrada("FORA_DO_BRASIL", "Coordenadas fora do Brasil. Confira se o arquivo está em graus (longitude, latitude) e no Brasil.")
    fuso = op.fuso ?? Math.floor((cx + 180) / 6) + 1
    hemisferio = op.hemisferio ?? (cy < 0 ? "S" : "N")
    lon = brutos.map((p) => p.x); lat = brutos.map((p) => p.y)
    const def = `+proj=utm +zone=${fuso}${hemisferio === "S" ? " +south" : ""} +ellps=GRS80 +units=m +no_defs`
    const u = brutos.map((p) => proj4("EPSG:4326", def, [p.x, p.y]))
    este = u.map((c) => c[0]); norte = u.map((c) => c[1])
    avisos.push("Coordenadas lidas como graus WGS 84 e gravadas como SIRGAS 2000 (diferença menor que 1 m).")
  } else {
    if (!op.fuso || !op.hemisferio) throw new ErroEntrada("CRS_NAO_INFORMADO", "As coordenadas estão em UTM. Informe o fuso (1 a 60) e o hemisfério (S ou N).")
    fuso = op.fuso; hemisferio = op.hemisferio
    este = brutos.map((p) => p.x); norte = brutos.map((p) => p.y)
    if (este.some((e) => e < 100_000 || e > 900_000) || norte.some((n) => n < 0 || n > 10_000_000)) throw new ErroEntrada("UTM_INVALIDO", "Valores fora do intervalo UTM. Confira se não estão trocados (Este/Norte) e o fuso.")
    const def = `+proj=utm +zone=${fuso}${hemisferio === "S" ? " +south" : ""} +ellps=GRS80 +units=m +no_defs`
    const g = brutos.map((_, i) => proj4(def, "EPSG:4326", [este[i], norte[i]]))
    lon = g.map((c) => c[0]); lat = g.map((c) => c[1])
    if (lon.some((x) => x < -74 || x > -34) || lat.some((y) => y < -34 || y > 6)) throw new ErroEntrada("FORA_DO_BRASIL", "Coordenadas fora do Brasil. Confira fuso e hemisfério.")
    avisos.push("Datum do arquivo não informado: assumido SIRGAS 2000.")
  }
  if (!Number.isInteger(fuso) || fuso < 1 || fuso > 60) throw new ErroEntrada("CRS_INVALIDO", "Fuso UTM inválido.")

  const pol = este.map((e, i) => ({ x: e, y: norte[i] }))
  if (autoIntersecta(pol)) avisos.push("Atenção: o contorno se cruza. Confira a ordem dos vértices.")
  const n = pol.length
  let area = 0, perim = 0
  const vertices: VerticeConvertido[] = pol.map((p, i) => {
    const q = pol[(i + 1) % n]
    area += p.x * q.y - q.x * p.y
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy)
    perim += d
    return { nome: nomes[i], este: p.x, norte: p.y, lon: lon[i], lat: lat[i], azimuteDms: dms((Math.atan2(dx, dy) * 180) / Math.PI), distanciaM: d }
  })
  return { formato: leitura.formato, fuso, hemisferio, vertices, areaM2: Math.abs(area / 2), perimetroM: perim, avisos }
}
