// Seleção do melhor candidato: toda leitura (motor de OCR × extrator) concorre por pontuação.
// Antes: "o primeiro motor com texto vence" e o segundo só entrava se o primeiro não fechasse, sem comparar os dois.
// A pontuação favorece quem fecha (a prova geométrica), depois a confiança, depois mais segmentos e menos problemas.
import type { MemorialLido } from './memorial';

export function pontuarLeitura(m: MemorialLido | null | undefined): number {
  if (!m || m.segmentos.length === 0) return 0;
  let p = 1; // lê alguma coisa
  if (m.conferencia?.valido === true) p += 1000;
  else if (m.conferencia) p -= Math.min(m.conferencia.problemas.length, 5);
  const c = m.leitura?.confianca;
  p += c === 'alta' ? 200 : c === 'media' ? 100 : 0;
  p += Math.min(m.segmentos.length, 60);
  p -= Math.min(m.avisos.length, 10);
  return p;
}

/** Devolve o índice do melhor candidato (empate: o primeiro, que costuma ser o mais barato). -1 se nenhum lê algo. */
export function escolherMelhor(candidatos: Array<MemorialLido | null | undefined>): number {
  let melhor = -1, pmax = 0;
  candidatos.forEach((c, i) => { const p = pontuarLeitura(c); if (p > pmax) { pmax = p; melhor = i; } });
  return melhor;
}
