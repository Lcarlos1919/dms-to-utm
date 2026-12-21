import "server-only"
import { extractImages, getDocumentProxy } from "unpdf"
import { analisarPaginasComOcr, ocrConfigurado } from "@/lib/ocr/azure-document-intelligence"
import { analisarPaginasComVision, visionConfigurado } from "@/lib/ocr/google-vision"
import { gerarCroqui, lerRotulosGrade, type Imagem, type ResultadoCroqui } from "@/lib/geomark-core/croqui-planta"
import type { RodapePlanta } from "@/lib/geomark-core/planta"

/**
 * Croqui APROXIMADO da planta Sigef: imagem do mapa (1ª página) + rótulos da grade lidos por OCR.
 * Devolve null quando não há OCR configurado ou o PDF não traz a imagem. Nunca lança.
 */
export async function lerCroquiDaPlanta(bytes: Uint8Array, rodape: RodapePlanta): Promise<ResultadoCroqui | { ok: false; motivo: string } | null> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes))
    const imagens = await extractImages(pdf, 1)
    const maior = [...imagens].sort((a, b) => b.width * b.height - a.width * a.height)[0]
    if (!maior || (maior.channels !== 3 && maior.channels !== 4 && maior.channels !== 1)) return { ok: false, motivo: "Imagem do mapa não encontrada no PDF." }
    const img: Imagem = { largura: maior.width, altura: maior.height, canais: maior.channels as 1 | 3 | 4, dados: maior.data }

    // Os rótulos da grade fazem parte da imagem (não são texto do PDF): precisam de OCR.
    let itens: { texto: string }[] | undefined
    if (ocrConfigurado()) itens = (await analisarPaginasComOcr(bytes, [1])).get(1)
    else if (visionConfigurado()) itens = (await analisarPaginasComVision(bytes, [1])).get(1)
    else return { ok: false, motivo: "OCR não configurado: sem ele não dá para ler as coordenadas da grade." }
    const rotulos = lerRotulosGrade((itens ?? []).map((i) => i.texto).join(" "))
    return gerarCroqui(img, rotulos, rodape)
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message.slice(0, 200) : "Falha ao gerar o croqui." }
  }
}
