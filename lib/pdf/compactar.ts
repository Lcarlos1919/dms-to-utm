"use client"
/**
 * Compactação no navegador (nada sai do computador do usuário antes do envio).
 * Só mexe em PDF ESCANEADO (sem camada de texto): redesenha cada página a ~200 dpi em JPEG.
 * PDF com texto selecionável é enviado como está, para o OCR/leitura não piorar.
 */
import { PDFDocument } from "pdf-lib"
import { mensagemSeguranca, verificarPdf } from "./seguranca"

export type ResultadoCompactacao =
  | { ok: true; file: File; compactado: boolean; tamanhoOriginal: number }
  | { ok: false; erro: string }

const LIMITE_MINIMO_COMPACTAR = 1024 * 1024 // abaixo de 1 MB não vale o tempo
const PERFIS = [
  { dpi: 200, qualidade: 0.72 },
  { dpi: 170, qualidade: 0.6 },
]
const LADO_MAXIMO_PX = 2800

type Progresso = (etapa: "verificando" | "compactando", fracao?: number) => void

async function carregarPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  if (!pdfjs.GlobalWorkerOptions.workerPort && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    )
  }
  return pdfjs
}

async function rasterizar(bytes: Uint8Array, perfil: (typeof PERFIS)[number], progresso?: Progresso): Promise<Uint8Array | "tem-texto"> {
  const pdfjs = await carregarPdfjs()
  const origem = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, enableXfa: false }).promise
  try {
    // Decide página a página: com texto selecionável mantém a página original (leitura exata);
    // escaneada (sem texto) vira JPEG ~200 dpi. Assim PDFs mistos também encolhem.
    const comTexto: boolean[] = []
    for (let n = 1; n <= origem.numPages; n++) {
      const pagina = await origem.getPage(n)
      const texto = await pagina.getTextContent()
      const letras = texto.items.reduce((t, i) => t + ("str" in i ? i.str.trim().length : 0), 0)
      comTexto.push(letras > 80)
      pagina.cleanup()
    }
    if (comTexto.every(Boolean)) return "tem-texto"
    const fonte = comTexto.some(Boolean) ? await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }) : null
    const saida = await PDFDocument.create()
    for (let n = 1; n <= origem.numPages; n++) {
      progresso?.("compactando", (n - 1) / origem.numPages)
      if (comTexto[n - 1] && fonte) {
        const [copia] = await saida.copyPages(fonte, [n - 1])
        saida.addPage(copia)
        continue
      }
      const pagina = await origem.getPage(n)
      const base = pagina.getViewport({ scale: 1 })
      let escala = perfil.dpi / 72
      escala = Math.min(escala, LADO_MAXIMO_PX / Math.max(base.width, base.height))
      const vp = pagina.getViewport({ scale: escala })
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(vp.width)
      canvas.height = Math.round(vp.height)
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("canvas indisponível")
      ctx.fillStyle = "#fff"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await pagina.render({ canvasContext: ctx, viewport: vp }).promise
      const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", perfil.qualidade))
      canvas.width = canvas.height = 0
      if (!blob) throw new Error("falha ao gerar imagem")
      const jpg = await saida.embedJpg(new Uint8Array(await blob.arrayBuffer()))
      const pg = saida.addPage([base.width, base.height])
      pg.drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height })
      pagina.cleanup()
    }
    return await saida.save({ useObjectStreams: true })
  } finally {
    await origem.destroy()
  }
}

/**
 * 1) verifica segurança; 2) compacta se for escaneado e grande.
 * `alvoMaximo` (bytes) força um segundo perfil mais forte se ainda estiver acima.
 * Qualquer falha na compactação mantém o original (a verificação de segurança nunca é pulada).
 */
export async function prepararPdf(file: File, opts: { alvoMaximo?: number; progresso?: Progresso } = {}): Promise<ResultadoCompactacao> {
  opts.progresso?.("verificando")
  const bytes = new Uint8Array(await file.arrayBuffer())
  const seguranca = await verificarPdf(bytes)
  if (!seguranca.ok) return { ok: false, erro: mensagemSeguranca(seguranca.motivos) }

  const precisa = file.size >= LIMITE_MINIMO_COMPACTAR || (opts.alvoMaximo !== undefined && file.size > opts.alvoMaximo)
  if (!precisa) return { ok: true, file, compactado: false, tamanhoOriginal: file.size }

  let melhor: Uint8Array | null = null
  try {
    for (const perfil of PERFIS) {
      const r = await rasterizar(bytes, perfil, opts.progresso)
      if (r === "tem-texto") break
      if (!melhor || r.length < melhor.length) melhor = r
      if (opts.alvoMaximo === undefined || melhor.length <= opts.alvoMaximo) break
    }
  } catch (e) {
    console.warn("compactação ignorada:", e)
    melhor = null
  }

  if (!melhor) {
    // PDF só com texto: reotimização sem perda (object streams, objetos órfãos).
    try {
      const reotimizado = await (await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).save({ useObjectStreams: true })
      if (reotimizado.length < file.size * 0.9) melhor = reotimizado
    } catch {
      melhor = null
    }
  }

  if (melhor && melhor.length < file.size * 0.85) {
    const nome = file.name
    return { ok: true, file: new File([melhor.slice().buffer as ArrayBuffer], nome, { type: "application/pdf", lastModified: Date.now() }), compactado: true, tamanhoOriginal: file.size }
  }
  return { ok: true, file, compactado: false, tamanhoOriginal: file.size }
}
