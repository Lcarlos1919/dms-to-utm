import type { ItemTexto } from "./tipos";

/**
 * Camada de colunas: Diário Oficial e outros documentos com 2 (ou 3) colunas de texto.
 * Agrupando só por y, as linhas das colunas se misturam ("fim da frase A + início da frase B") e o texto fica ilegível
 * para os extratores. Aqui as colunas são achadas pela posição x (margens que se repetem em muitas linhas) e lidas
 * uma depois da outra, cada uma de cima para baixo.
 */

export interface LeituraColunas {
  linhas: string[];
  /** Número de colunas detectadas (1 = página comum). */
  colunas: number;
}

const MAX_COLUNAS = 3;
/** Fração das linhas em que a margem precisa aparecer para contar como início de coluna. */
const PRESENCA_MIN = 0.35;
/** Distância mínima entre margens, como fração da largura ocupada pelo texto. */
const SEPARACAO_MIN = 0.25;

function agruparPorY(itens: ItemTexto[], tolY: number): ItemTexto[][] {
  const ord = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const grupos: { y: number; itens: ItemTexto[] }[] = [];
  for (const it of ord) {
    const g = grupos[grupos.length - 1];
    if (g && Math.abs(g.y - it.y) <= tolY) g.itens.push(it);
    else grupos.push({ y: it.y, itens: [it] });
  }
  return grupos.map((g) => g.itens);
}

/** Margens esquerdas das colunas (x), em ordem crescente; uma só = página de coluna única. */
export function margensDeColunas(itens: ItemTexto[], tolY = 2): number[] {
  const validos = itens.filter((i) => i.texto.trim() !== "");
  const linhas = agruparPorY(validos, tolY);
  if (linhas.length < 10) return [];
  const xs = validos.map((i) => i.x);
  const largura = Math.max(...xs) - Math.min(...xs);
  if (largura <= 0) return [];
  const balde = Math.max(largura / 200, 0.5);
  const contagem = new Map<number, { n: number; soma: number }>();
  for (const it of validos) {
    const k = Math.round(it.x / balde);
    const c = contagem.get(k) ?? { n: 0, soma: 0 };
    c.n++;
    c.soma += it.x;
    contagem.set(k, c);
  }
  // picos: baldes (somados aos vizinhos) presentes em boa parte das linhas
  const picos = [...contagem.entries()]
    .map(([k, c]) => {
      const viz = [contagem.get(k - 1), c, contagem.get(k + 1)].filter(Boolean) as { n: number; soma: number }[];
      const n = viz.reduce((s, v) => s + v.n, 0);
      return { x: viz.reduce((s, v) => s + v.soma, 0) / n, n };
    })
    .filter((p) => p.n >= PRESENCA_MIN * linhas.length)
    .sort((a, b) => b.n - a.n);
  const escolhidos: number[] = [];
  for (const p of picos) {
    if (escolhidos.every((x) => Math.abs(x - p.x) >= SEPARACAO_MIN * largura)) escolhidos.push(p.x);
    if (escolhidos.length === MAX_COLUNAS) break;
  }
  return escolhidos.length >= 2 ? escolhidos.sort((a, b) => a - b) : [];
}

/** Linhas de uma página lendo coluna por coluna. Sem colunas detectadas, devolve `colunas: 1` e as linhas comuns. */
export function reconstruirLinhasColunas(itens: ItemTexto[], tolY = 2): LeituraColunas {
  const validos = itens.filter((i) => i.texto.trim() !== "");
  const margens = margensDeColunas(validos, tolY);
  const porLinha = (lista: ItemTexto[]) =>
    agruparPorY(lista, tolY).map((l) =>
      l
        .sort((a, b) => a.x - b.x)
        .map((i) => i.texto.trim())
        .join(" "),
    );
  if (margens.length < 2) return { linhas: porLinha(validos), colunas: 1 };
  // tolerância: um item pertence à última margem que ele alcança (com folga de 2% da largura)
  const folga = (margens[margens.length - 1]! - margens[0]!) * 0.02;
  const cols: ItemTexto[][] = margens.map(() => []);
  for (const it of validos) {
    let c = 0;
    for (let i = 0; i < margens.length; i++) if (it.x >= margens[i]! - folga) c = i;
    cols[c]!.push(it);
  }
  return { linhas: cols.flatMap(porLinha), colunas: margens.length };
}

/** Texto do documento inteiro em ordem de colunas; `colunas` = maior número de colunas visto numa página. */
export function textoEmColunas(paginas: ItemTexto[][], tolY = 2): { texto: string; colunas: number } {
  const leituras = paginas.map((p) => reconstruirLinhasColunas(p, tolY));
  return { texto: leituras.map((l) => l.linhas.join("\n")).join("\n"), colunas: Math.max(1, ...leituras.map((l) => l.colunas)) };
}
