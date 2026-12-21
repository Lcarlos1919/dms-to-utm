// Decide se uma página do PDF precisa de OCR. Regra antiga: menos de 15 caracteres. Falha quando a página escaneada tem
// carimbo/rodapé digital (texto nativo curto por cima de uma imagem): virava "texto" e a tabela ficava sem ler.
export const MIN_CARACTERES_PAGINA = 15;
/** Texto nativo até este tamanho, numa página que tem imagem, é tratado como carimbo/rodapé (suspeita de digitalização). */
export const MAX_CARACTERES_CARIMBO = 700;

export type SituacaoPagina = 'texto' | 'sem_texto' | 'suspeita_carimbo';

export function situacaoDaPagina(caracteres: number, imagens: number): SituacaoPagina {
  if (caracteres < MIN_CARACTERES_PAGINA) return 'sem_texto';
  if (imagens > 0 && caracteres <= MAX_CARACTERES_CARIMBO) return 'suspeita_carimbo';
  return 'texto';
}

/** O OCR só substitui o texto nativo de uma página suspeita se trouxer bem mais conteúdo (senão vale o nativo). */
export function ocrSubstituiNativo(nativo: string, ocr: string): boolean {
  const n = nativo.replace(/\s+/g, '').length;
  const o = ocr.replace(/\s+/g, '').length;
  return o >= Math.max(MIN_CARACTERES_PAGINA, n * 1.5);
}
