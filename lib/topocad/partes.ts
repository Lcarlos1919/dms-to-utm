import type { VerticeBruto } from "./tipos";

/**
 * Memorial SIGEF com mais de uma parcela ("PARTE 01", "PARTE 02"...) repete a tabela de vértices.
 * Sem separar, as tabelas viram um polígono só (aberto, com códigos repetidos e área errada).
 * Cada parte fecha quando a vante de um vértice é o primeiro vértice dela.
 * Só separa se TODAS as partes fecham e têm 3+ vértices; senão devolve tudo como uma parte
 * (o motor segue avisando "polígono aberto", como antes).
 */
export function separarPartes<T extends Pick<VerticeBruto, "codigo" | "vante">>(vertices: T[]): T[][] {
  const partes: T[][] = [];
  let atual: T[] = [];
  for (const v of vertices) {
    atual.push(v);
    if (v.vante && v.vante === atual[0]!.codigo) {
      partes.push(atual);
      atual = [];
    }
  }
  if (atual.length > 0) return [vertices];
  if (partes.length < 2 || partes.some((p) => p.length < 3)) return [vertices];
  return partes;
}
