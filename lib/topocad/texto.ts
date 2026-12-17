import type { ItemTexto } from "./tipos";

/**
 * Normaliza variantes Unicode de grau/minuto/segundo ANTES da regex.
 * As trocas só valem ao lado de dígitos, para não mexer em apóstrofos
 * e ordinais dentro do texto de confrontação (ex.: "D’Oeste", "Nº 5").
 */
export function normalizarTexto(t: string): string {
  return t
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[   ]/g, " ")
    .replace(/(?<=\d)[′’‘´]/g, "'")
    .replace(/(?<=\d)[″”“]/g, '"')
    .replace(/(?<=\d)''(?=\s)/g, '"')
    .replace(/(?<=\d)[º˚∘](?=\d)/g, "°")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n");
}

/**
 * Reconstrói linhas a partir de itens de texto com coordenadas (unpdf / pdfjs-dist).
 * Agrupa por y (tolerância `tolY`), ordena por x e junta com um espaço.
 * Chame uma vez por página e concatene as linhas.
 */
export function reconstruirLinhas(itens: ItemTexto[], tolY = 2): string[] {
  const validos = itens.filter((i) => i.texto.trim() !== "");
  const porY = [...validos].sort((a, b) => b.y - a.y || a.x - b.x);
  const grupos: { y: number; itens: ItemTexto[] }[] = [];
  for (const it of porY) {
    const g = grupos[grupos.length - 1];
    if (g && Math.abs(g.y - it.y) <= tolY) g.itens.push(it);
    else grupos.push({ y: it.y, itens: [it] });
  }
  return grupos.map((g) =>
    g.itens
      .sort((a, b) => a.x - b.x)
      .map((i) => i.texto.trim())
      .join(" "),
  );
}

/**
 * Camada de formatação: tira o "mobiliário" de página (cabeçalho/rodapé que se repete, linhas de traços, número de página)
 * que cai no meio de uma frase quando o memorial atravessa a quebra de página ("até o ponto “54” <cabeçalho> (cinquenta e
 * quatro), de coordenadas ..."). Regra geral, sem lista de documentos: uma linha curta que se repete 3+ vezes é mobiliário;
 * número solto só vale como número de página se estiver ao lado de mobiliário.
 */
export function removerMobiliarioDePagina(texto: string): string {
  const linhas = texto.split(/\r?\n/);
  const chave = (l: string) => l.trim().replace(/\s+/g, " ");
  const contagem = new Map<string, number>();
  for (const l of linhas) {
    const k = chave(l);
    if (k.length >= 4 && k.length <= 140) contagem.set(k, (contagem.get(k) ?? 0) + 1);
  }
  const ehRepetida = (l: string) => (contagem.get(chave(l)) ?? 0) >= 3 && !/\d[\d.,]*\s*(?:m\b|°)/.test(l) && !/[=]\s*\d/.test(l);
  const ehTraco = (l: string) => /^[\s_\-–—=.·•*]{5,}$/.test(l);
  const mobiliario = linhas.map((l) => ehTraco(l) || ehRepetida(l));
  return linhas
    .filter((l, i) => {
      if (mobiliario[i]) return false;
      if (/^\s*\d{1,3}\s*$/.test(l)) {
        for (let d = -3; d <= 3; d++) if (d !== 0 && mobiliario[i + d]) return false;
      }
      return true;
    })
    .join("\n");
}
