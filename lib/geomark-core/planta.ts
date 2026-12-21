import { num } from './angulos';

/** O que dá para ler como TEXTO da planta: o rodapé (lote, gleba, área, perímetro).
 *  A tabela de lados da planta costuma ser desenho (vetor), não texto: por isso a conferência
 *  de segmentos é visual (planta ao lado da tabela) e a numérica usa só estes totais. */
export interface RodapePlanta { lote?: string; gleba?: string; areaHa?: number; perimetroM?: number; proprietario?: string; matricula?: string }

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
  // Proprietário e matrícula do cabeçalho. CPF/CNPJ nunca é lido nem guardado.
  const plano = t.replace(/\s+/g, ' ');
  const prop = /Propriet[áa]rio\(a\):\s*(?:CPF\/CNPJ:\s*)?([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'. -]{2,80}?)\s*(?:\d{2,3}\.\d{3}\.\d{3}|CPF\/CNPJ|Matr[íi]cula|$)/.exec(plano);
  if (prop) out.proprietario = prop[1].trim().replace(/\s+/g, ' ').slice(0, 120);
  const mat = /Matr[íi]cula:\s*(?:C[óo]digo INCRA\/SNCR:\s*)?([0-9][0-9.\-/A-Za-z]{0,30}?)(?=\s|$)/.exec(plano);
  if (mat) out.matricula = mat[1].slice(0, 60);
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

/** Planta gerada pelo Sigef: só traz cabeçalho, área e perímetro. O desenho é imagem (sem vértices em texto). */
export function ehPlantaSigef(texto: string): boolean {
  const t = texto.replace(/\s+/g, ' ');
  return /Pe[çc]a t[ée]cnica pr[ée]via/i.test(t) || /esta planta foi gerada automaticamente pelo Sigef/i.test(t);
}

export interface ConferenciaPlanta { ok: boolean; avisos: string[] }

/** Confere área e perímetro da planta contra os do memorial do mesmo lote (parte única ou soma das partes).
 *  Tolerâncias: área 2% (mín. 0,01 ha), perímetro 0,5% (mín. 1 m). Valor ausente não é conferido. */
export function conferirPlantaComMemorial(planta: RodapePlanta, memorial: { areaHa?: number; perimetroM?: number }): ConferenciaPlanta {
  const avisos: string[] = [];
  const f = (v: number, d: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  if (planta.areaHa && memorial.areaHa) {
    const tol = Math.max(0.01, planta.areaHa * 0.02);
    if (Math.abs(planta.areaHa - memorial.areaHa) > tol) avisos.push(`Área da planta (${f(planta.areaHa, 4)} ha) difere da do memorial (${f(memorial.areaHa, 4)} ha): confira se são do mesmo lote.`);
  }
  if (planta.perimetroM && memorial.perimetroM) {
    const tol = Math.max(1, planta.perimetroM * 0.005);
    if (Math.abs(planta.perimetroM - memorial.perimetroM) > tol) avisos.push(`Perímetro da planta (${f(planta.perimetroM, 2)} m) difere do memorial (${f(memorial.perimetroM, 2)} m): confira se são do mesmo lote.`);
  }
  return { ok: avisos.length === 0, avisos };
}
