// Camada de PÁGINAS para PDFs de 2+ páginas (planta + memorial + ART/capa/anexos, memorial em várias partes).
// Em vez de ler o PDF inteiro de uma vez (o ruído de capa, ART, planta e carimbos pode atrapalhar o extrator), gera
// leituras candidatas só com as páginas que têm geometria, e quem decide é a mesma pontuação por fechamento (candidatos.ts).
// Puro: não faz OCR nem acesso a banco.
import { normalizarOcr } from './ocr-normalizar';

export type ClassePagina = 'geometria' | 'cabecalho' | 'ruido' | 'vazia';
export interface PaginaClassificada { indice: number; classe: ClassePagina; sinais: number; caracteres: number }
export interface JanelaCandidata { rotulo: string; paginas: number[]; texto: string }

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Conta sinais de geometria: ângulos em DMS, distâncias em metros, "azimute", coordenadas UTM e códigos de vértice. */
export function sinaisDeGeometria(texto: string): number {
  const T = sem(normalizarOcr(texto));
  const dms = (T.match(/\d{1,3}\s*[°º]\s*\d{1,2}\s*['′’]/g) ?? []).length;
  const dist = (T.match(/\d[\d.]*,\d{2}\s*M\b/g) ?? []).length;
  const az = (T.match(/\bAZIMUTE|\bRUMO|\bDEFLET/g) ?? []).length;
  const vert = (T.match(/\b[A-Z]{1,4}\s*[-–]\s*\d{1,5}\b/g) ?? []).length;
  const utm = (T.match(/\b\d{6,7}[.,]\d{2,3}\b/g) ?? []).length;
  return dms + dist + az * 2 + Math.min(vert, 40) / 2 + utm;
}

const temCabecalho = (t: string) => /\b(LOTE|GLEBA|AREA|PERIMETRO|PER\b|MUNICIPIO|IMOVEL|PARCELA)\b/.test(sem(t));

/** Classifica cada página: geometria (tabela/prosa de lados), cabeçalho (identificação sem lados), ruído ou vazia. */
export function classificarPaginas(porPagina: string[]): PaginaClassificada[] {
  return porPagina.map((t, indice) => {
    const caracteres = t.trim().length;
    const sinais = sinaisDeGeometria(t);
    const classe: ClassePagina = caracteres < 15 ? 'vazia' : sinais >= 4 ? 'geometria' : temCabecalho(t) ? 'cabecalho' : 'ruido';
    return { indice, classe, sinais, caracteres };
  });
}

/**
 * Leituras candidatas por página. Não inclui o texto inteiro (quem chama já o leu). Ordem: do mais abrangente ao mais restrito.
 *  - só as páginas úteis (geometria + cabeçalho), sem ruído;
 *  - cada trecho contíguo de páginas de geometria, com o cabeçalho mais próximo antes dele;
 *  - cada página de geometria sozinha, com o cabeçalho (memorial em várias partes).
 */
export function candidatosDePaginas(porPagina: string[], max = 8): JanelaCandidata[] {
  if (porPagina.length < 2) return [];
  const cls = classificarPaginas(porPagina);
  const geo = cls.filter((c) => c.classe === 'geometria').map((c) => c.indice);
  if (!geo.length) return [];
  const uteis = cls.filter((c) => c.classe === 'geometria' || c.classe === 'cabecalho').map((c) => c.indice);
  const juntar = (ix: number[]) => ix.map((i) => porPagina[i]).join('\n');
  const vistos = new Set<string>([porPagina.join('\n')]);
  const out: JanelaCandidata[] = [];
  const add = (rotulo: string, paginas: number[]) => {
    const texto = juntar(paginas);
    if (vistos.has(texto) || out.length >= max) return;
    vistos.add(texto);
    out.push({ rotulo, paginas: paginas.map((p) => p + 1), texto });
  };
  const cabecalhoAntes = (i: number) => { for (let k = i; k >= 0; k--) if (cls[k].classe === 'cabecalho' || (cls[k].classe === 'geometria' && temCabecalho(porPagina[k]))) return k; return -1; };

  add('páginas úteis', uteis);
  // trechos contíguos de geometria
  const trechos: number[][] = [];
  for (const i of geo) { const u = trechos[trechos.length - 1]; if (u && u[u.length - 1] === i - 1) u.push(i); else trechos.push([i]); }
  for (const tr of trechos) { const h = cabecalhoAntes(tr[0]); add(`trecho ${tr[0] + 1}-${tr[tr.length - 1] + 1}`, h >= 0 && !tr.includes(h) ? [h, ...tr] : tr); }
  for (const i of geo) { const h = cabecalhoAntes(i); add(`página ${i + 1}`, h >= 0 && h !== i ? [h, i] : [i]); }
  return out;
}
