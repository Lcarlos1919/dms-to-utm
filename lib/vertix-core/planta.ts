import { num } from './angulos';

/** O que dá para ler como TEXTO da planta: o rodapé (lote, gleba, área, perímetro).
 *  A tabela de lados da planta costuma ser desenho (vetor), não texto: por isso a conferência
 *  de segmentos é visual (planta ao lado da tabela) e a numérica usa só estes totais. */
export interface RodapePlanta { lote?: string; gleba?: string; areaHa?: number; perimetroM?: number }

// 6.953,942 / 209,3554 (vírgula) ou 209.3554 (ponto decimal, comum nas plantas do CEER).
const NUM = '(?<![\\d.,])(?:\\d{1,3}(?:\\.\\d{3})+,\\d+|\\d{1,6},\\d+|\\d{1,4}\\.\\d{3,4}(?!\\d))';

// Ponto decimal das plantas do CEER ("4623.040", "209.3554"): com 4 ou mais dígitos antes do ponto não é milhar.
function numPlanta(v: string): number {
  return /^\d{4,}\.\d+$/.test(v) || /^\d{1,3}\.\d{4}$/.test(v) ? Number(v) : num(v);
}

export function lerRodapePlanta(textoBruto: string): RodapePlanta {
  const t = textoBruto.replace(/ /g, ' ');
  const out: RodapePlanta = {};
  // "Lote: 56", "Lote Nº 147". "Gleba: 5", "Gleba Nº 01" ou "GLEBA RIO BRANCO GL-14" (o número vem depois de GL).
  // "Lote Nº 147" / "Lote: 56" valem mais que "S LOTE - 01" (nome do setor no carimbo).
  const lote = /\bLOTE\s*(?:N[º°o]\.?\s*:?|:)\s*([0-9]+[A-Za-z0-9-]*)/i.exec(t) ?? /\bLOTE\s*-?\s*([0-9]+[A-Za-z0-9-]*)/i.exec(t);
  if (lote) out.lote = lote[1].toUpperCase();
  const gleba = /\bGLEBA\s*(?:N[º°o]\.?\s*)?:?\s*(\d{1,3}[A-Za-z]?)\b/i.exec(t) ?? /\bGL\s*[-.]\s*(\d{1,3}[A-Za-z]?)\b/i.exec(t);
  if (gleba) out.gleba = gleba[1].toUpperCase();
  // O texto sai em ordens diferentes conforme o extrator: o valor pode vir antes ou depois do rótulo.
  // O OCR lê "ha" como "ho"/"h0" em plantas antigas.
  const area = new RegExp(`(${NUM})\\s*h[aoe0]\\b`, 'i').exec(t); if (area) out.areaHa = numPlanta(area[1]);
  // "Perímetro" também aparece na legenda do desenho: usamos TODAS as ocorrências do rótulo
  // e ficamos com o número em vírgula decimal mais próximo de qualquer uma delas.
  const rotulos = [...t.matchAll(/PER(?:[ÍI]METRO)?\s*[:.]/gi)].map(x => x.index!);
  if (rotulos.length) {
    const re = new RegExp(`(${NUM})(?!\\d)(?!\\s*h[aoe0]\\b)`, 'gi');
    const cand: { v: number; d: number }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      if (numPlanta(m[1]) === out.areaHa) continue;
      const d = Math.min(...rotulos.map(ip => (m!.index >= ip ? m!.index - ip : ip - (m!.index + m![0].length))));
      if (d <= 150) cand.push({ v: numPlanta(m[1]), d });
    }
    cand.sort((x, y) => x.d - y.d);
    if (cand.length) out.perimetroM = cand[0].v;
  }
  return out;
}
