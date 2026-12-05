// Tabela de perímetro "LADOS / AZIMUTES / COMPRIMENTOS" (memorial em tabela, comum nos memoriais do INCRA/CEER).
// Trabalha sobre o texto já normalizado (uma linha). Lê os marcos (M-1343), os azimutes em graus/minutos/segundos
// e as distâncias em metros, e confere o resultado: fechamento do polígono, soma contra o PER e área contra a área do cabeçalho.
import { norm360 } from "./angulos"

export interface SegmentoTabela {
  de: string
  para: string
  azimute: number          // graus decimais (0..360)
  azimuteTexto: string     // como apareceu no OCR
  tipo: "azimute"
  distancia: number        // metros
}

export interface Conferencia {
  valido: boolean
  segmentos: number
  erroFechamentoM: number
  somaM: number
  perimetroM?: number
  areaCalcHa: number
  areaHa?: number
  problemas: string[]
}

export interface TabelaLida {
  ok: boolean
  segmentos: SegmentoTabela[]
  motivo?: string
  /** Correções feitas na leitura (ex.: marco repetido com erro de digitação no documento). */
  avisos?: string[]
}

export interface OpcoesTabela {
  /** Lê o "º" como um dígito colado aos minutos (OCR ruim). Só vale a pena quando a leitura normal não fecha. */
  glifoComoDigito?: boolean
}

const RE_INICIO = /DADOS\s+DO\s+PER[ÍI]METRO|LADOS\s+AZIMUTES/i
const RE_FIM = /CONFERE|VISTO\b|PLANTEL|RESPONS[ÁA]VEL/i
// Marco: M-1343, V-12, D-225, NF-373, RP-307... (prefixo de 1 a 3 letras + número). Os códigos da coluna OBSERVAÇÕES
// (L-25 = linha, BR-429 = rodovia, TP-08 = tomada de preço...) não são marcos e ficam de fora.
const RE_MARCO = /(?<![A-Za-z])([A-Za-z]{1,3})\s?-\s?(\d{1,6}[A-Z]?)(?![\d])/g
const NAO_MARCO = new Set(["L", "BR", "TP", "T", "GL", "LT", "KM", "RO", "AC", "SR", "DM", "MG", "GO", "RS", "AM", "RR", "UF", "CEE", "RT"])
// Azimute em graus, minutos e segundos. O grau pode vir sem o símbolo ("90 29'42\"").
const RE_AZIMUTE = /(\d{1,3})\s*[°º˚]?\s*(\d{1,2})\s*['′’´]\s*(\d{1,2}(?:[.,]\d+)?)/g
// Variante para o "º" que o OCR leu como dígito, colado aos minutos (ou com um espaço): "02908'26\"" = 2°08'26"; "160902'10\"" = 160°02'10".
// Mantém também o grau com símbolo, para tabelas em que só algumas linhas saíram assim.
const RE_AZIMUTE_GLIFO_DIGITO = /(?<![\d.,])(?:(\d{1,3})\s*[°º˚]\s*(\d{1,2})|(\d{1,3})[0-9²?]\s?(\d{2}))\s*['′’´]\s*(\d{1,2}(?:[.,]\d+)?)/g
// Distância em metros no formato brasileiro: 250,16 / 2.060,77 / 2,062,35 (OCR com separador duplo).
const RE_DISTANCIA = /\b\d{1,4}(?:[.,]\d{3})*,\d{2,3}\b/g
// Distância com ponto decimal (1444.82m), sem confundir com milhar (2.060,77).
const RE_DISTANCIA_PONTO = /(?<![\d.,])\d{1,4}\.\d{2}(?![\d,])/g

/** "2,062,35" -> 2062.35; "2.060,77" -> 2060.77; "250,16" -> 250.16 */
export function numeroDistancia(bruto: string): number {
  const ultima = bruto.lastIndexOf(",")
  const inteiro = bruto.slice(0, ultima).replace(/[.,]/g, "")
  const decimal = bruto.slice(ultima + 1)
  return Number(`${inteiro}.${decimal}`)
}

function azimuteDeDms(graus: number, minutos: number, segundos: number): number {
  return graus + minutos / 60 + segundos / 3600
}

/** Lê a tabela de perímetro do texto. Devolve ok=false com o motivo quando não há região ou a contagem não bate. */
export function lerTabelaPerimetro(texto: string, opcoes: OpcoesTabela = {}): TabelaLida {
  const inicio = RE_INICIO.exec(texto)
  if (!inicio) return { ok: false, segmentos: [] }
  const apos = texto.slice(inicio.index)
  const fim = RE_FIM.exec(apos.slice(40))
  const regiao = fim ? apos.slice(0, 40 + fim.index) : apos
  const avisos: string[] = []

  type Token = { pos: number; fim: number; tipo: "marco" | "azimute" | "distancia"; valor: string | number; original: string }
  const tokens: Token[] = []
  for (const m of regiao.matchAll(RE_MARCO)) {
    const prefixo = m[1].toUpperCase()
    if (NAO_MARCO.has(prefixo)) continue
    const pos = m.index ?? 0
    tokens.push({ pos, fim: pos + m[0].length, tipo: "marco", valor: `${prefixo}-${m[2].toUpperCase().replace(/^0+(?=\d)/, "")}`, original: m[0] })
  }
  const reAz = opcoes.glifoComoDigito ? RE_AZIMUTE_GLIFO_DIGITO : RE_AZIMUTE
  for (const m of regiao.matchAll(reAz)) {
    // RE_AZIMUTE: grupos 1-3 (graus, minutos, segundos). RE_AZIMUTE_GLIFO_DIGITO: (1,2) ou (3,4) e segundos no 5.
    const [g, mi, se] = opcoes.glifoComoDigito ? [m[1] ?? m[3], m[2] ?? m[4], m[5]] : [m[1], m[2], m[3]]
    const graus = Number(g), minutos = Number(mi), segundos = Number(se.replace(",", "."))
    if (minutos >= 60 || segundos >= 60 || graus > 360) continue
    // Texto canônico (90°29'42.00") para a tabela de revisão, qualquer que seja a forma que o OCR devolveu.
    const canonico = `${graus}°${String(minutos).padStart(2, "0")}'${segundos.toFixed(2).padStart(5, "0")}"`
    const pos = m.index ?? 0
    tokens.push({ pos, fim: pos + m[0].length, tipo: "azimute", valor: norm360(azimuteDeDms(graus, minutos, segundos)), original: canonico })
  }
  const emAzimute = (pos: number) => tokens.some((t) => t.tipo === "azimute" && pos >= t.pos && pos < t.fim)
  for (const re of [RE_DISTANCIA, RE_DISTANCIA_PONTO]) {
    for (const m of regiao.matchAll(re)) {
      const pos = m.index ?? 0
      if (emAzimute(pos)) continue // segundos com decimais (42.50") não são distância
      const d = re === RE_DISTANCIA ? numeroDistancia(m[0]) : Number(m[0])
      if (d > 0) tokens.push({ pos, fim: pos + m[0].length, tipo: "distancia", valor: d, original: m[0] })
    }
  }
  tokens.sort((a, b) => a.pos - b.pos)

  const azimutes: { valor: number; original: string }[] = []
  const distancias: number[] = []
  const brutos: string[] = []
  for (const t of tokens) {
    if (t.tipo === "marco") brutos.push(t.valor as string)
    else if (t.tipo === "azimute") azimutes.push({ valor: t.valor as number, original: t.original })
    else distancias.push(t.valor as number)
  }

  if (!azimutes.length && !distancias.length) return { ok: false, segmentos: [] }
  if (azimutes.length !== distancias.length) {
    return {
      ok: false,
      segmentos: [],
      motivo: `Tabela de perímetro com ${azimutes.length} azimutes e ${distancias.length} distâncias: não bate. Confira as linhas no documento original.`,
    }
  }

  const marcos = montarMarcos(brutos, azimutes.length, avisos)
  if (marcos.length !== azimutes.length + 1) {
    return {
      ok: false,
      segmentos: [],
      motivo: `Tabela de perímetro com ${marcos.length} marcos para ${azimutes.length} lados: não bate. Confira os nomes dos marcos.`,
    }
  }

  const segmentos: SegmentoTabela[] = azimutes.map((a, i) => ({
    de: marcos[i],
    para: marcos[i + 1],
    azimute: a.valor,
    azimuteTexto: a.original,
    tipo: "azimute",
    distancia: distancias[i],
  }))
  return { ok: true, segmentos, ...(avisos.length ? { avisos } : {}) }
}

/**
 * Transforma os marcos lidos (na ordem do texto) na sequência de vértices da poligonal.
 * Quando há exatamente 2 marcos por lado, cada par é uma linha (de -> para) e a cadeia é conferida: se uma linha termina num
 * marco e a seguinte parte de outro, é erro de digitação do documento (ex.: "M-478/NF-377" seguido de "NF-373/NF-374")
 * e vale o marco de partida da linha seguinte, com aviso. Senão, marcos consecutivos repetidos contam uma vez.
 */
function montarMarcos(brutos: string[], lados: number, avisos: string[]): string[] {
  if (brutos.length === lados * 2) {
    const linhas = Array.from({ length: lados }, (_, i) => ({ de: brutos[2 * i], para: brutos[2 * i + 1] }))
    for (let i = 0; i < lados - 1; i++) {
      if (linhas[i].para === linhas[i + 1].de) continue
      avisos.push(
        `Linha ${i + 1} (${linhas[i].de}→${linhas[i].para}): a linha seguinte parte de ${linhas[i + 1].de}. Usei ${linhas[i + 1].de}; confira o nome do marco no documento original.`,
      )
      linhas[i].para = linhas[i + 1].de
    }
    return [linhas[0].de, ...linhas.map((l) => l.para)]
  }
  const marcos: string[] = []
  for (const m of brutos) if (marcos[marcos.length - 1] !== m) marcos.push(m)
  return marcos
}

const RAD = Math.PI / 180

/** Confere a poligonal: fechamento, soma contra o PER e área contra a área do cabeçalho. */
export function conferirPoligonal(
  segmentos: { azimute: number; distancia: number }[],
  cabecalho: { perimetroM?: number; areaHa?: number },
): Conferencia {
  let x = 0, y = 0, soma = 0
  const vertices: { x: number; y: number }[] = [{ x, y }]
  for (const s of segmentos) {
    x += s.distancia * Math.sin(s.azimute * RAD)
    y += s.distancia * Math.cos(s.azimute * RAD)
    soma += s.distancia
    vertices.push({ x, y })
  }
  let duplo = 0
  for (let i = 0; i < vertices.length - 1; i++) {
    duplo += vertices[i].x * vertices[i + 1].y - vertices[i + 1].x * vertices[i].y
  }
  const areaCalcHa = Math.abs(duplo) / 2 / 10_000
  const erroFechamentoM = Math.hypot(x, y)

  const problemas: string[] = []
  if (segmentos.length < 3) problemas.push("menos de 3 lados")
  const tolFech = Math.max(0.5, soma / 5000)
  if (erroFechamentoM > tolFech) problemas.push(`não fecha: erro de ${erroFechamentoM.toFixed(2)} m (tolerância ${tolFech.toFixed(2)} m)`)
  if (cabecalho.perimetroM) {
    const tolPer = Math.max(0.5, cabecalho.perimetroM * 0.001)
    if (Math.abs(soma - cabecalho.perimetroM) > tolPer) {
      problemas.push(`soma dos lados ${soma.toFixed(2)} m difere do PER ${cabecalho.perimetroM.toFixed(2)} m`)
    }
  }
  if (cabecalho.areaHa) {
    const tolArea = Math.max(0.001, cabecalho.areaHa * 0.02)
    if (Math.abs(areaCalcHa - cabecalho.areaHa) > tolArea) {
      problemas.push(`área calculada ${areaCalcHa.toFixed(4)} ha difere da área do cabeçalho ${cabecalho.areaHa.toFixed(4)} ha`)
    }
  }

  return {
    valido: problemas.length === 0,
    segmentos: segmentos.length,
    erroFechamentoM,
    somaM: soma,
    perimetroM: cabecalho.perimetroM,
    areaCalcHa,
    areaHa: cabecalho.areaHa,
    problemas,
  }
}

export interface SugestaoDigito {
  /** Índice do lado na tabela (0 = primeiro). */
  lado: number
  de: string
  para: string
  campo: "azimute" | "distancia"
  lido: string
  sugerido: string
  erroAntesM: number
  erroDepoisM: number
}

const fmtAz = (g: number, m: number, s: number) => `${g}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"`

function fechamento(segs: { azimute: number; distancia: number }[]): number {
  let x = 0, y = 0
  for (const s of segs) {
    x += s.distancia * Math.sin(s.azimute * RAD)
    y += s.distancia * Math.cos(s.azimute * RAD)
  }
  return Math.hypot(x, y)
}

/**
 * Quando a poligonal NÃO fecha, procura a troca de UM dígito (num azimute ou numa distância) que a faz fechar.
 * Só devolve uma sugestão se existir exatamente uma troca que fecha: é o sinal de que o OCR (ou o digitador) errou aquele dígito
 * (ex.: 86°49'54" lido no lugar de 88°49'54"). Nunca altera a tabela: quem decide é o usuário, olhando o documento.
 */
export function sugerirCorrecaoDigito(
  segmentos: { de: string; para: string; azimute: number; distancia: number }[],
  cabecalho: { perimetroM?: number } = {},
): SugestaoDigito | undefined {
  if (segmentos.length < 3) return undefined
  const soma = segmentos.reduce((a, s) => a + s.distancia, 0)
  const erro0 = fechamento(segmentos)
  const tolFech = Math.max(0.5, soma / 5000)
  if (erro0 <= tolFech) return undefined
  const tolOk = Math.max(0.1, soma / 20000)
  const tolPer = cabecalho.perimetroM ? Math.max(0.5, cabecalho.perimetroM * 0.001) : Infinity

  const achados: SugestaoDigito[] = []
  const testar = (i: number, azimute: number, distancia: number, campo: "azimute" | "distancia", lido: string, sugerido: string) => {
    const copia = segmentos.map((s, k) => (k === i ? { azimute, distancia } : { azimute: s.azimute, distancia: s.distancia }))
    const e = fechamento(copia)
    if (e > tolOk) return
    if (campo === "distancia" && Math.abs(soma - segmentos[i].distancia + distancia - (cabecalho.perimetroM ?? soma)) > tolPer) return
    achados.push({ lado: i, de: segmentos[i].de, para: segmentos[i].para, campo, lido, sugerido, erroAntesM: erro0, erroDepoisM: e })
  }
  segmentos.forEach((s, i) => {
    const total = Math.round(s.azimute * 3600)
    const g = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60
    const digitos = [String(g).padStart(3, "0"), String(m).padStart(2, "0"), String(sec).padStart(2, "0")]
    const lido = fmtAz(g, m, sec)
    digitos.forEach((campo, ci) => {
      for (let p = 0; p < campo.length; p++) {
        for (let n = 0; n <= 9; n++) {
          if (String(n) === campo[p]) continue
          const novo = [...digitos]
          novo[ci] = campo.slice(0, p) + n + campo.slice(p + 1)
          const [ng, nm, ns] = novo.map(Number)
          if (ng >= 360 || nm >= 60 || ns >= 60) continue
          testar(i, ng + nm / 60 + ns / 3600, s.distancia, "azimute", lido, fmtAz(ng, nm, ns))
        }
      }
    })
    const txt = s.distancia.toFixed(2)
    for (let p = 0; p < txt.length; p++) {
      if (txt[p] === ".") continue
      for (let n = 0; n <= 9; n++) {
        if (String(n) === txt[p]) continue
        const novo = txt.slice(0, p) + n + txt.slice(p + 1)
        testar(i, s.azimute, Number(novo), "distancia", txt.replace(".", ","), novo.replace(".", ","))
      }
    }
  })
  return achados.length === 1 ? achados[0] : undefined
}

// ---------------------------------------------------------------------------------------------------------------------
// Leitura tolerante por linhas (OCR ruim). Só é usada quando a leitura estrita acima não fechou a poligonal.
// Em memoriais de 1982-84 o OCR perde os símbolos: "29'42\"" vira "29142 \"", "50'23'20\"" vira "50 ~ 231 20", o hífen do marco some
// ("M 1343"), "2.060,77" vira "2. 060, 77" e o grau pode até se perder. Cada linha (de, para, ângulo, distância) é decodificada
// por dígitos, com alternativas quando há ambiguidade; quem escolhe é o fechamento do polígono e o PER do próprio memorial.
// ---------------------------------------------------------------------------------------------------------------------

interface LinhaTol {
  de: string
  para: string
  distancia: number
  /** Alternativas de azimute, da mais provável para a menos. Vazio = grau ilegível. */
  candidatas: { g: number; m: number; s: number }[]
  /** Minutos e segundos lidos quando o grau se perdeu (para conferir a solução pelo fechamento). */
  parcial?: { m: number; s: number }
}

const dois = (s: string) => Number(s.slice(0, 2))

/** Decodifica "5017" (50'17"), "29142" (29'42" com o ' lido como 1), "5213411" (52'34" com ' e " lidos como 1 e 11). */
function decodificarMinSeg(resto: string): { m: number; s: number }[] {
  if (resto.length < 3) return []
  const m = dois(resto)
  const r = resto.slice(2)
  const ss: number[] = []
  if (r.length >= 3 && r[0] === "1") ss.push(dois(r.slice(1)))
  ss.push(dois(r))
  return ss.filter((s) => m < 60 && s < 60 && r.length >= 2).map((s) => ({ m, s }))
}

function decodificarAngulo(blob: string): Pick<LinhaTol, "candidatas" | "parcial"> {
  const runs: string[] = blob.match(/\d+/g) ?? []
  const saida: { g: number; m: number; s: number }[] = []
  const add = (g: number, m: number, s: number) => {
    if (g <= 360 && m < 60 && s < 60 && !saida.some((c) => c.g === g && c.m === m && c.s === s)) saida.push({ g, m, s })
  }
  if (runs.length >= 3) {
    const g = runs[0] as string, m = runs[1] as string
    let s = runs[2]
    // "55*0 3": o segundo "03" saiu separado
    if (s.length === 1 && runs[3]?.length === 1) s = s + runs[3]
    if (g.length <= 3 && m.length >= 2 && s.length >= 2) {
      add(Number(g), dois(m), dois(s))
      if (s.length === 3 && s[0] === "1") add(Number(g), dois(m), dois(s.slice(1)))
    } else if (g.length <= 3 && m.length >= 2 && s.length === 1) {
      add(Number(g), dois(m), Number(s))
    }
  } else if (runs.length === 2) {
    const g = runs[0] as string, resto = runs[1] as string
    if (g.length <= 3 && resto.length >= 3) for (const { m, s } of decodificarMinSeg(resto)) add(Number(g), m, s)
    else if (g.length >= 5) {
      // grau perdido: "40141" = 40'41"
      const ms = decodificarMinSeg(g)
      if (ms.length) return { candidatas: [], parcial: ms[0] }
    }
  } else if (runs.length === 1) {
    const u = runs[0]
    if (u.length === 7) add(Number(u.slice(0, 3)), dois(u.slice(3)), dois(u.slice(5)))
    else if (u.length === 6) add(Number(u.slice(0, 2)), dois(u.slice(2)), dois(u.slice(4)))
    else if (u.length >= 5) {
      const ms = decodificarMinSeg(u)
      if (ms.length) return { candidatas: [], parcial: ms[0] }
    }
  }
  return { candidatas: saida }
}

const RE_MARCO_TOL = /(?<![A-Za-z0-9])([A-Za-z]{1,3})\s?[-–—=]?\s?(\d{1,6}[A-Z]?)(?![\d])/g
const RE_DIST_TOL = /(?<![\d])(?:\d{1,2}\s?[.,]\s?)?\d{1,3}\s?[,.]\s?\d{2,3}(?![\d])/g

function distanciaTol(bruto: string): number {
  const limpo = bruto.replace(/\s/g, "")
  const ultima = Math.max(limpo.lastIndexOf(","), limpo.lastIndexOf("."))
  return Number(`${limpo.slice(0, ultima).replace(/[.,]/g, "")}.${limpo.slice(ultima + 1)}`)
}

const azDe = (c: { g: number; m: number; s: number }) => c.g + c.m / 60 + c.s / 3600
const fmtDms = (c: { g: number; m: number; s: number }) => `${c.g}°${String(c.m).padStart(2, "0")}'${String(c.s).padStart(2, "0")}.00"`

/**
 * Lê a tabela do perímetro linha a linha, tolerando a perda de símbolos pelo OCR. Devolve ok=false se não achar linhas
 * suficientes. A escolha entre alternativas (e o grau perdido) é feita pelo fechamento do polígono: só vale o que fecha,
 * e toda correção é avisada.
 */
export function lerTabelaTolerante(texto: string, cabecalho: { perimetroM?: number; areaHa?: number } = {}): TabelaLida {
  const inicio = RE_INICIO.exec(texto)
  if (!inicio) return { ok: false, segmentos: [] }
  const apos = texto.slice(inicio.index)
  const fim = RE_FIM.exec(apos.slice(40))
  const regiao = fim ? apos.slice(0, 40 + fim.index) : apos
  const avisos: string[] = []

  // Prefixos de marco confiáveis: os que aparecem com hífen pelo menos duas vezes (evita "D0" lido como marco).
  const comHifen = new Map<string, number>()
  for (const m of regiao.matchAll(RE_MARCO)) {
    const p = m[1].toUpperCase()
    if (!NAO_MARCO.has(p)) comHifen.set(p, (comHifen.get(p) ?? 0) + 1)
  }
  const confiaveis = new Set([...comHifen].filter(([, n]) => n >= 2).map(([p]) => p))
  if (!confiaveis.size) return { ok: false, segmentos: [] }

  type Marco = { pos: number; fim: number; nome: string }
  const marcos: Marco[] = []
  for (const m of regiao.matchAll(RE_MARCO_TOL)) {
    const p = m[1].toUpperCase()
    if (!confiaveis.has(p)) continue
    marcos.push({ pos: m.index ?? 0, fim: (m.index ?? 0) + m[0].length, nome: `${p}-${m[2].toUpperCase().replace(/^0+(?=\d)/, "")}` })
  }
  // Linhas: dois marcos seguidos (só separador entre eles) abrem a linha; o texto até o próximo par é ângulo + distância + observação.
  const linhasBrutas: { de: Marco; para: Marco; blob: string }[] = []
  for (let i = 0; i + 1 < marcos.length; i++) {
    const a = marcos[i], b = marcos[i + 1]
    if (/[A-Za-z0-9]/.test(regiao.slice(a.fim, b.pos))) continue
    let j = i + 2
    // o próximo par começa no próximo marco que tem outro marco colado
    while (j + 1 < marcos.length && /[A-Za-z0-9]/.test(regiao.slice(marcos[j].fim, marcos[j + 1].pos))) j++
    const blob = regiao.slice(b.fim, j + 1 < marcos.length ? marcos[j].pos : regiao.length)
    linhasBrutas.push({ de: a, para: b, blob })
    i = j - 1
  }
  if (linhasBrutas.length < 3) return { ok: false, segmentos: [] }

  const linhas: LinhaTol[] = []
  for (const l of linhasBrutas) {
    const ms = [...l.blob.matchAll(RE_DIST_TOL)]
    if (!ms.length) return { ok: false, segmentos: [], motivo: `Linha ${l.de.nome}→${l.para.nome}: distância não encontrada. Confira no documento original.` }
    const d = ms[ms.length - 1]
    const distancia = distanciaTol(d[0])
    if (!(distancia > 0)) return { ok: false, segmentos: [] }
    const { candidatas, parcial } = decodificarAngulo(l.blob.slice(0, d.index))
    linhas.push({ de: l.de.nome, para: l.para.nome, distancia, candidatas, parcial })
  }

  // Cadeia: o "para" de uma linha é o "de" da seguinte (erro de digitação do documento vale o "de" seguinte, como na leitura estrita).
  for (let i = 0; i < linhas.length - 1; i++) {
    if (linhas[i].para === linhas[i + 1].de) continue
    avisos.push(`Linha ${i + 1} (${linhas[i].de}→${linhas[i].para}): a linha seguinte parte de ${linhas[i + 1].de}. Usei ${linhas[i + 1].de}; confira o nome do marco no documento original.`)
    linhas[i].para = linhas[i + 1].de
  }

  // Escolha das alternativas pelo fechamento (descida de coordenadas) e solução do grau perdido.
  const escolha = linhas.map(() => 0)
  const seg = (i: number) => ({ azimute: azDe(linhas[i].candidatas[escolha[i]]), distancia: linhas[i].distancia })
  const ilegiveis = linhas.map((l, i) => (l.candidatas.length ? -1 : i)).filter((i) => i >= 0)
  if (ilegiveis.length > 1 || linhas.length < 3) return { ok: false, segmentos: [], motivo: "Não foi possível ler os azimutes de mais de uma linha da tabela. Revise manualmente." }
  const conhecidas = linhas.map((_, i) => i).filter((i) => !ilegiveis.includes(i))
  const erro = () => {
    let x = 0, y = 0
    for (const i of conhecidas) {
      const s = seg(i)
      x += s.distancia * Math.sin(s.azimute * RAD)
      y += s.distancia * Math.cos(s.azimute * RAD)
    }
    if (ilegiveis.length) return Math.abs(Math.hypot(x, y) - linhas[ilegiveis[0]].distancia) // resíduo precisa ter o comprimento do lado perdido
    return Math.hypot(x, y)
  }
  let atual = erro()
  for (let volta = 0; volta < 4; volta++) {
    let mudou = false
    for (const i of conhecidas) {
      for (let k = 1; k < linhas[i].candidatas.length; k++) {
        if (k === escolha[i]) continue
        const antes = escolha[i]
        escolha[i] = k
        const e = erro()
        if (e < atual - 0.01) { atual = e; mudou = true } else escolha[i] = antes
      }
    }
    if (!mudou) break
  }

  const segmentos: SegmentoTabela[] = []
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    if (l.candidatas.length) {
      const c = l.candidatas[escolha[i]]
      segmentos.push({ de: l.de, para: l.para, azimute: norm360(azDe(c)), azimuteTexto: fmtDms(c), tipo: "azimute", distancia: l.distancia })
      if (l.candidatas.length > 1 && escolha[i] > 0) avisos.push(`Linha ${i + 1} (${l.de}→${l.para}): o OCR deixou o azimute ambíguo; a leitura ${fmtDms(c)} é a que fecha a poligonal. Confira.`)
    } else {
      // Grau perdido: o azimute do lado é o que fecha a poligonal (confere minutos e segundos lidos).
      let x = 0, y = 0
      for (const j of conhecidas) {
        const s = seg(j)
        x += s.distancia * Math.sin(s.azimute * RAD)
        y += s.distancia * Math.cos(s.azimute * RAD)
      }
      const deduzido = norm360(Math.atan2(-x, -y) / RAD)
      const g = Math.floor(deduzido + 1e-9)
      const lido = l.parcial ? g + l.parcial.m / 60 + l.parcial.s / 3600 : NaN
      const dif = Math.abs(((deduzido - lido + 540) % 360) - 180)
      const compr = Math.hypot(x, y)
      // minutos e segundos lidos precisam bater com o fechamento (até 2') e o comprimento com a distância da linha (1%)
      const confere = l.parcial && dif <= 2 / 60 && Math.abs(compr - l.distancia) <= Math.max(1, l.distancia * 0.01)
      if (!confere || !l.parcial) return { ok: false, segmentos: [], motivo: `Linha ${i + 1} (${l.de}→${l.para}): o grau do azimute não foi lido e não pôde ser deduzido pelo fechamento. Revise manualmente.` }
      const m = l.parcial.m, s = l.parcial.s
      const az = norm360(g + m / 60 + s / 3600)
      segmentos.push({ de: l.de, para: l.para, azimute: az, azimuteTexto: `${g}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}.00"`, tipo: "azimute", distancia: l.distancia })
      avisos.push(`Linha ${i + 1} (${l.de}→${l.para}): o OCR não leu o grau do azimute (só ${l.parcial!.m}'${l.parcial!.s}"); deduzi ${g}° pelo fechamento da poligonal. Confira no documento original.`)
    }
  }
  const conf = conferirPoligonal(segmentos, cabecalho)
  avisos.unshift("A tabela do perímetro foi lida em modo tolerante a falhas do OCR (símbolos de grau, minuto e segundo perdidos).")
  return { ok: true, segmentos, avisos, ...(conf.valido ? {} : { motivo: conf.problemas.join("; ") }) }
}
