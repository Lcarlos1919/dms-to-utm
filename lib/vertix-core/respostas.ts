// Aplica as respostas do usuário às perguntas do leitor (datum, fuso). Pura: valida contra as opções que o próprio leitor ofereceu.
import type { Pergunta } from './ambiguidades';

export interface DadosComPerguntas {
  fuso: number;
  fusoDeclarado?: boolean;
  datumEscolhido?: string;
  coordenadaMemorial?: { datum?: string; [k: string]: unknown };
  perguntas?: Pergunta[];
  [k: string]: unknown;
}
export interface Respostas { datum?: string; fuso?: string }

export function aplicarRespostas<T extends DadosComPerguntas>(dados: T, r: Respostas): { dados: T; erros: string[] } {
  const erros: string[] = [];
  const out: T = { ...dados };
  const pendentes = [...(dados.perguntas ?? [])];
  const valida = (id: Pergunta['id'], valor: string | undefined) => {
    if (valor === undefined) return false;
    const p = pendentes.find((x) => x.id === id);
    if (!p) { erros.push(`Não há pergunta de ${id} em aberto.`); return false; }
    if (!p.opcoes.some((o) => o.valor === valor)) { erros.push(`Resposta inválida para ${id}.`); return false; }
    return true;
  };
  const respondidas = new Set<string>();
  if (valida('fuso', r.fuso)) {
    out.fuso = Number(r.fuso);
    out.fusoDeclarado = true;
    respondidas.add('fuso');
  }
  if (valida('datum', r.datum)) {
    out.datumEscolhido = r.datum;
    // Com coordenada no memorial, o datum escolhido passa a valer para a conversão a SIRGAS 2000 (datum.ts).
    if (out.coordenadaMemorial) out.coordenadaMemorial = { ...out.coordenadaMemorial, datum: r.datum };
    respondidas.add('datum');
  }
  out.perguntas = pendentes.filter((p) => !respondidas.has(p.id));
  return { dados: out, erros };
}
