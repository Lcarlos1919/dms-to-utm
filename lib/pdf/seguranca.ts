/**
 * Verificação local (sem enviar nada a terceiros) de PDFs: assinatura, recursos ativos
 * (JavaScript, ações de abertura, Launch, anexos, mídia rica, formulários XFA) e executáveis embutidos.
 * Roda no navegador (antes do envio) e no servidor (revalidação). Memoriais legítimos não usam nada disso.
 */
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, PDFStream } from "pdf-lib"

export type ResultadoSeguranca = { ok: true } | { ok: false; motivos: string[] }

const CHAVES_PERIGOSAS: Record<string, string> = {
  JS: "JavaScript",
  JavaScript: "JavaScript",
  OpenAction: "ação automática ao abrir",
  AA: "ações automáticas",
  Launch: "execução de programa externo",
  EmbeddedFile: "arquivo embutido",
  EmbeddedFiles: "arquivos embutidos",
  RichMedia: "mídia interativa",
  XFA: "formulário dinâmico (XFA)",
  SubmitForm: "envio de formulário",
  ImportData: "importação de dados",
}

// Assinaturas longas (evita falso positivo em dados comprimidos).
const ASSINATURAS_EXECUTAVEL: Array<[string, number[]]> = [
  ["executável Windows", [...("This program cannot be run in DOS mode")].map((c) => c.charCodeAt(0))],
  ["executável Linux", [0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]],
  ["executável Linux", [0x7f, 0x45, 0x4c, 0x46, 0x01, 0x01, 0x01, 0x00]],
]

function contem(bytes: Uint8Array, padrao: number[], desde = 0): boolean {
  const limite = bytes.length - padrao.length
  for (let i = desde; i <= limite; i++) {
    if (bytes[i] !== padrao[0]) continue
    let achou = true
    for (let j = 1; j < padrao.length; j++) if (bytes[i + j] !== padrao[j]) { achou = false; break }
    if (achou) return true
  }
  return false
}

function textoLatin1(bytes: Uint8Array): string {
  let s = ""
  const passo = 0x8000
  for (let i = 0; i < bytes.length; i += passo) s += String.fromCharCode(...bytes.subarray(i, i + passo))
  return s
}

function nomesDoDict(dict: PDFDict, achados: Set<string>) {
  for (const chave of dict.keys()) {
    const nome = chave.decodeText()
    if (CHAVES_PERIGOSAS[nome]) achados.add(CHAVES_PERIGOSAS[nome])
  }
  const tipo = dict.get(PDFName.of("S"))
  if (tipo instanceof PDFName) {
    const t = tipo.decodeText()
    if (t === "JavaScript" || t === "Launch" || t === "SubmitForm" || t === "ImportData") achados.add(CHAVES_PERIGOSAS[t])
  }
}

export async function verificarPdf(bytes: Uint8Array): Promise<ResultadoSeguranca> {
  const motivos = new Set<string>()
  if (bytes.length < 8 || String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") {
    // Alguns geradores põem lixo antes do cabeçalho; aceitamos só se %PDF- aparece nos primeiros 1 KB.
    const inicio = textoLatin1(bytes.subarray(0, 1024))
    if (!inicio.includes("%PDF-")) return { ok: false, motivos: ["O conteúdo não é um PDF válido."] }
  }

  // 1) Varredura bruta: pega nomes não comprimidos mesmo em PDF malformado.
  const completo = textoLatin1(bytes)
  // Sem o conteúdo dos streams (imagens/binário geram falso positivo); a estrutura abaixo cobre o resto.
  const bruto = completo.replace(/stream\r?\n[\s\S]*?endstream/g, "stream endstream")
  for (const [nome, rotulo] of Object.entries(CHAVES_PERIGOSAS)) {
    if (new RegExp(`/${nome}(?![A-Za-z0-9])`).test(bruto)) motivos.add(rotulo)
  }
  // Nomes escritos com escape hexadecimal (/J#53) são ofuscação clássica.
  if (/\/[A-Za-z]*#[0-9A-Fa-f]{2}[A-Za-z#0-9]*\s*[(\[</]/.test(bruto) && /\/(J#|Java#|Open#|Launch#|Embedded#)/i.test(bruto)) motivos.add("nomes ofuscados")

  // 2) Estrutura: percorre objetos (inclui os dentro de object streams comprimidos).
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false })
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict) nomesDoDict(obj, motivos)
      else if (obj instanceof PDFStream) {
        nomesDoDict(obj.dict, motivos)
        const tipo = obj.dict.get(PDFName.of("Type"))
        if (tipo instanceof PDFName && tipo.decodeText() === "EmbeddedFile") motivos.add(CHAVES_PERIGOSAS.EmbeddedFile)
      } else if (obj instanceof PDFArray) {
        // arrays não carregam ações; nada a fazer
        void obj
      }
    }
    void PDFRef
  } catch {
    if (!completo.includes("/Encrypt")) motivos.add("estrutura do PDF corrompida")
  }

  // 3) Executáveis colados após o fim do PDF ou embutidos em claro.
  const depoisDoCabecalho = 8
  for (const [rotulo, assinatura] of ASSINATURAS_EXECUTAVEL) {
    if (contem(bytes, assinatura, depoisDoCabecalho)) {
      motivos.add(rotulo)
    }
  }

  return motivos.size ? { ok: false, motivos: [...motivos] } : { ok: true }
}

export function mensagemSeguranca(motivos: string[]): string {
  return `Arquivo bloqueado por segurança (${motivos.join(", ")}). Memoriais legítimos não têm esses recursos. Gere o PDF de novo (imprimir como PDF) ou fale com o suporte.`
}
