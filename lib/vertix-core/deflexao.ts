// Descrição por DEFLEXÕES (modelo urbano): "segue com azimute de A por D m até o vértice P2, deflete à direita de 90°00'00"
// e segue por 14,80 m até o vértice P3 ...". O azimute inicial vem do texto; cada deflexão soma (direita) ou subtrai (esquerda).
import { DMS_SRC, dmsToDeg, norm360, num } from './angulos';
import type { Segmento } from './memorial';

const ID = '([A-Za-z]{1,4}\\s?[-–—]?\\s?\\d{1,4}[A-Za-z]?(?:-\\d+)?)';
const DIST = '([\\d.]+(?:,\\d+)?)\\s*m(?:etros)?\\b';
const limpa = (s: string) => s.replace(/[–—]/g, '-').replace(/\s+/g, '').toUpperCase();

/** Azimute resultante de uma deflexão em relação ao azimute anterior. */
export const aplicarDeflexao = (azAnterior: number, lado: 'direita' | 'esquerda', graus: number) =>
  norm360(lado === 'direita' ? azAnterior + graus : azAnterior - graus);

export function lerDeflexoes(texto: string): Segmento[] {
  const re1 = new RegExp(
    `(?:v[ée]rtice|ponto|marco)\\s+${ID}[\\s\\S]{0,260}?azimute\\s+(?:de\\s+)?${DMS_SRC}[\\s\\S]{0,80}?(?:por|dist[âa]ncia\\s+de)\\s+(?:uma\\s+dist[âa]ncia\\s+de\\s+)?${DIST}[\\s\\S]{0,120}?at[ée]\\s+(?:o\\s+)?(?:v[ée]rtice|ponto|marco)\\s+${ID}`, 'i');
  const m1 = re1.exec(texto);
  if (!m1) return [];
  const segs: Segmento[] = [];
  let az = dmsToDeg(m1[2], m1[3], m1[4]);
  segs.push({ de: limpa(m1[1]), para: limpa(m1[6]), azimute: az, azimuteTexto: `${m1[2]}°${m1[3] ?? '00'}'${m1[4] ?? '00'}"`, tipo: 'azimute', distancia: num(m1[5]) });
  const re2 = new RegExp(
    `defle(?:te|x[ãa]o)\\s+(?:de\\s+)?(?:[àa]\\s+)?(direita|esquerda)\\s+(?:de\\s+)?${DMS_SRC}[\\s\\S]{0,80}?(?:por|dist[âa]ncia\\s+de)\\s+(?:uma\\s+dist[âa]ncia\\s+de\\s+)?${DIST}[\\s\\S]{0,120}?at[ée]\\s+(?:o\\s+)?(?:v[ée]rtice|ponto|marco)\\s+${ID}`, 'gi');
  re2.lastIndex = m1.index + m1[0].length;
  let m: RegExpExecArray | null;
  while ((m = re2.exec(texto))) {
    az = aplicarDeflexao(az, m[1].toLowerCase() as 'direita' | 'esquerda', dmsToDeg(m[2], m[3], m[4]));
    const de = segs[segs.length - 1].para;
    segs.push({ de, para: limpa(m[6]), azimute: az, azimuteTexto: `defl. ${m[1].toLowerCase()} ${m[2]}°${m[3] ?? '00'}'${m[4] ?? '00'}"`, tipo: 'azimute', distancia: num(m[5]) });
  }
  return segs.length >= 3 ? segs : [];
}
