import "server-only"

import { createHash } from "node:crypto"

import { createAdminClient } from "@/lib/supabase/server"
import type { ItemTexto } from "@/lib/topocad/tipos"
import { reconstruirLinhas } from "@/lib/topocad/texto"
import { analisarPaginasComOcr, ErroOcr, ocrConfigurado } from "@/lib/ocr/azure-document-intelligence"
import { ErroGemini, geminiConfigurado, transcreverPaginasComGemini } from "@/lib/ocr/gemini"
import { MIN_CARACTERES_PAGINA as _MIN, ocrSubstituiNativo, situacaoDaPagina } from "@/lib/geomark-core/paginas-escaneadas"
import { analisarPaginasComVision, ErroVision, visionConfigurado } from "@/lib/ocr/google-vision"

/** Página com menos caracteres que isso é tratada como digitalizada (imagem). */
const MIN_CARACTERES_PAGINA = _MIN

// pdf.js OPS: 83 paintImageMaskXObject, 85 paintImageXObject, 86 paintInlineImageXObject.
const OPS_IMAGEM = new Set([83, 85, 86])
async function contarImagens(pdf: { getPage(n: number): Promise<{ getOperatorList(): Promise<{ fnArray: number[] }> }> }, n: number): Promise<number> {
  try {
    const ops = await (await pdf.getPage(n)).getOperatorList()
    return ops.fnArray.filter((f) => OPS_IMAGEM.has(f)).length
  } catch {
    return 0
  }
}

export class ErroPdf extends Error {
  constructor(
    public codigo: "PDF_INVALIDO" | "PDF_MUITO_GRANDE",
    mensagem: string,
  ) {
    super(mensagem)
  }
}

export interface LeituraPaginas {
  /** Texto corrido do PDF inteiro (páginas com texto nativo; OCR onde foi preciso). */
  texto: string
  /** Itens com posição por página, no mesmo formato do pdf.js. */
  itens: ItemTexto[][]
  /** Páginas (1-based) que vieram do OCR com texto (Azure ou Gemini). */
  paginasOcr: number[]
  avisos: string[]
  /** Alguma página digitalizada ficou sem leitura: não vale guardar no cache. */
  incompleta?: boolean
  /** Motores de OCR que leram alguma página (vazio se o texto era nativo). */
  motores?: Motor[]
  /** Texto de cada página (índice 0 = página 1). */
  porPagina?: string[]
}

export type Motor = "gemini" | "azure" | "vision"
/** Barata: Gemini Flash primeiro (centavos por documento), validado depois pelo fechamento do polígono. Precisa: OCR dedicado primeiro. */
export const ORDEM_BARATA: Motor[] = ["gemini", "azure", "vision"]
export const ORDEM_PRECISA: Motor[] = ["azure", "vision", "gemini"]

const NOME_MOTOR: Record<Motor, string> = { gemini: "Gemini", azure: "OCR (Azure)", vision: "Cloud Vision" }
const configurado: Record<Motor, () => boolean> = { gemini: geminiConfigurado, azure: ocrConfigurado, vision: visionConfigurado }

export function motoresDisponiveis(ordem: Motor[]): Motor[] {
  return ordem.filter((m) => configurado[m]())
}

// Cache só em memória (sem gravar o texto do memorial em disco ou banco, por privacidade): evita pagar OCR de novo
// quando o mesmo PDF é relido (reprocessar, planta repetida, nova tentativa) na mesma instância do servidor.
const CACHE_TTL_MS = 30 * 60_000
const CACHE_MAX = 12
const cache = new Map<string, { em: number; leitura: LeituraPaginas }>()

function chaveCache(bytes: Uint8Array, ordem: Motor[]): string {
  return `${createHash("sha256").update(bytes).digest("hex")}:${ordem.join(",")}`
}
function doCache(chave: string): LeituraPaginas | null {
  const c = cache.get(chave)
  if (!c) return null
  if (Date.now() - c.em > CACHE_TTL_MS) {
    cache.delete(chave)
    return null
  }
  return c.leitura
}
function paraCache(chave: string, leitura: LeituraPaginas) {
  cache.set(chave, { em: Date.now(), leitura })
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string)
}

// Cache persistente (tabela ocr_cache, só servidor): guarda o texto lido pelo OCR por 30 dias, chaveado pelo hash do PDF.
// Qualquer falha do banco é ignorada: o cache nunca pode derrubar a leitura.
async function lerCacheBanco(chave: string): Promise<LeituraPaginas | null> {
  try {
    const { data } = await createAdminClient()
      .from("ocr_cache")
      .select("leitura")
      .eq("chave", chave)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle()
    const l = data?.leitura as LeituraPaginas | undefined
    return l && Array.isArray(l.itens) && typeof l.texto === "string" ? l : null
  } catch {
    return null
  }
}
async function gravarCacheBanco(chave: string, leitura: LeituraPaginas) {
  try {
    const db = createAdminClient()
    await db.from("ocr_cache").upsert({ chave, leitura, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString() })
    // Retenção oportunista: apaga o cache vencido sempre que grava um novo.
    await db.from("ocr_cache").delete().lt("expires_at", new Date().toISOString())
  } catch {
    // ignora
  }
}

function temTexto(pagina: string): boolean {
  return pagina.replace(/\s+/g, "").length >= MIN_CARACTERES_PAGINA
}

function listar(paginas: number[]): string {
  return paginas.length === 1 ? `na página ${paginas[0]}` : `nas páginas ${paginas.join(", ")}`
}

/**
 * Texto transcrito pelo Gemini não tem posição. Cada linha vira um item com a mesma coluna
 * e uma linha de altura, para o agrupamento por linha continuar valendo.
 */
function itensDeTexto(texto: string): ItemTexto[] {
  return texto
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map((linha, i) => ({ texto: linha, x: 0, y: 2000 - i * 12 }))
}

/**
 * Lê o PDF usando o texto nativo; só manda para o OCR as páginas sem texto (e só as que ainda faltam a cada motor).
 * A ordem dos motores é a da cascata (barata ou precisa); o que um motor não ler passa ao próximo.
 * Nunca derruba a leitura por causa do OCR: na falha, mantém o que o PDF já tinha e avisa.
 */
export async function lerPaginasComOcr(bytes: Uint8Array, opcoes: { maxPaginas: number; ordem?: Motor[] }): Promise<LeituraPaginas> {
  const ordem = opcoes.ordem ?? ORDEM_PRECISA
  const chave = chaveCache(bytes, ordem)
  const emCache = doCache(chave)
  if (emCache) return emCache
  const doBanco = await lerCacheBanco(chave)
  if (doBanco) {
    paraCache(chave, doBanco)
    return doBanco
  }
  const leitura = await lerSemCache(bytes, opcoes.maxPaginas, ordem)
  paraCache(chave, leitura)
  // Só vale guardar quando o OCR rodou e leu tudo: é o que custa dinheiro.
  if (leitura.paginasOcr.length > 0 && !leitura.incompleta) await gravarCacheBanco(chave, leitura)
  return leitura
}

async function lerSemCache(bytes: Uint8Array, maxPaginas: number, ordem: Motor[]): Promise<LeituraPaginas> {
  const { getDocumentProxy, extractText, extractTextItems } = await import("unpdf")
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>>
  try {
    // O pdf.js transfere o buffer ao worker e o desanexa: sem essa cópia, `bytes` fica com 0 bytes
    // e o Azure e o Gemini recebem um PDF vazio (era a causa real do InvalidRequest).
    pdf = await getDocumentProxy(bytes.slice())
  } catch {
    throw new ErroPdf("PDF_INVALIDO", "Não foi possível abrir o PDF.")
  }
  if (pdf.numPages > maxPaginas) throw new ErroPdf("PDF_MUITO_GRANDE", `O PDF tem mais de ${maxPaginas} páginas.`)

  const porPagina = (await extractText(pdf, { mergePages: false })).text as string[]
  const extraido = await extractTextItems(pdf)
  const itens: ItemTexto[][] = extraido.items.map((linha) => linha.map((i) => ({ texto: i.str, x: i.x, y: i.y })))
  const textos = [...porPagina]
  while (textos.length < itens.length) textos.push("")

  // Página com texto curto E imagem = carimbo sobre página escaneada: vai ao OCR, mas o nativo é mantido se o OCR não trouxer mais.
  const nativos = [...textos]
  const suspeitas = new Set<number>()
  for (let i = 0; i < textos.length; i++) {
    const chars = textos[i].replace(/\s+/g, "").length
    if (chars >= MIN_CARACTERES_PAGINA && chars <= 700 && motoresDisponiveis(ordem).length > 0) {
      if (situacaoDaPagina(chars, await contarImagens(pdf as never, i + 1)) === "suspeita_carimbo") suspeitas.add(i + 1)
    }
  }
  const semTexto = textos.map((t, i) => (temTexto(t) && !suspeitas.has(i + 1) ? 0 : i + 1)).filter((n) => n > 0)

  // Texto nativo cobre tudo: custo zero de OCR.
  if (semTexto.length === 0) {
    const { text } = await extractText(pdf, { mergePages: true })
    return { texto: text as string, itens, paginasOcr: [], avisos: [], porPagina: textos }
  }

  const motores = motoresDisponiveis(ordem)
  if (motores.length === 0) {
    return {
      texto: textos.join("\n"),
      itens,
      paginasOcr: [],
      avisos: [`Não há texto ${listar(semTexto)} (digitalizada). O OCR não está configurado neste ambiente, então confira esta parte no documento original.`],
    }
  }

  const avisos: string[] = []
  const lidasPor: Partial<Record<Motor, number[]>> = {}
  const motivos: string[] = []
  let restantes = semTexto

  for (const motor of motores) {
    if (restantes.length === 0) break
    const lidas: number[] = []
    try {
      if (motor === "gemini") {
        const transcritas = await transcreverPaginasComGemini(bytes, restantes)
        for (const n of restantes) {
          const t = transcritas.get(n)
          if (t && temTexto(t)) {
            itens[n - 1] = itensDeTexto(t)
            textos[n - 1] = t
            lidas.push(n)
          }
        }
      } else {
        const r = motor === "azure" ? await analisarPaginasComOcr(bytes, restantes) : await analisarPaginasComVision(bytes, restantes)
        for (const n of restantes) {
          const it = r.get(n) ?? []
          const texto = it.length ? reconstruirLinhas(it, 4).join("\n") : ""
          // Motor que responde sem erro mas devolve (quase) nada não conta como leitura: a página segue para o próximo motor.
          if (temTexto(texto)) {
            itens[n - 1] = it
            textos[n - 1] = texto
            lidas.push(n)
          }
        }
      }
      const vazias = restantes.filter((n) => !lidas.includes(n))
      if (vazias.length) motivos.push(`${NOME_MOTOR[motor]} não devolveu texto ${listar(vazias)}.`)
    } catch (erro) {
      motivos.push(erro instanceof ErroOcr || erro instanceof ErroGemini || erro instanceof ErroVision ? erro.message : `Falha inesperada em ${NOME_MOTOR[motor]}.`)
    }
    if (lidas.length) {
      lidasPor[motor] = lidas
      avisos.push(`Texto ${listar(lidas)} foi reconhecido por ${NOME_MOTOR[motor]} (digitalizada). Confira os números com o documento original.`)
    }
    restantes = restantes.filter((n) => !lidas.includes(n))
  }
  restantes = restantes.filter((n) => !suspeitas.has(n)) // suspeita sem OCR: o texto nativo já existe, não é falha
  // Suspeitas de carimbo: se o OCR não trouxe bem mais que o nativo, fica o nativo.
  for (const n of suspeitas) {
    if (!ocrSubstituiNativo(nativos[n - 1], textos[n - 1])) {
      textos[n - 1] = nativos[n - 1]
      itens[n - 1] = extraido.items[n - 1]?.map((i) => ({ texto: i.str, x: i.x, y: i.y })) ?? []
    }
  }

  if (restantes.length) {
    avisos.push(
      motivos.length
        ? `Não foi possível ler ${listar(restantes)}. ${motivos.join(" ")} Confira no documento original.`
        : `Não foi possível reconhecer o texto ${listar(restantes)}. Confira no documento original.`,
    )
  }

  return {
    texto: textos.join("\n"),
    itens,
    incompleta: restantes.length > 0,
    paginasOcr: Object.values(lidasPor).flat(),
    avisos,
    motores: Object.keys(lidasPor) as Motor[],
    porPagina: textos,
  }
}
