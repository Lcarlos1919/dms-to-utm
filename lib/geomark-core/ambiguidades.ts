// Ambiguidades do memorial viram PERGUNTAS estruturadas ao usuário, nunca suposição em silêncio.
// Regras como dado: perfil por família de documento (datum provável, se pergunta) + tabela de fusos por UF (regioes.ts).
// Esta função é pura: recebe o que a leitura sabe e devolve o que falta decidir. Quem exibe e grava a resposta é o fluxo/UI.
import type { FormatoMemorial } from './camadas';
import { EXTENSAO_UF, fusoComumDaUf, fusosDaUf, meridianoCentral, type UfBrasil } from './regioes';

export interface OpcaoPergunta { valor: string; rotulo: string; sugerida?: boolean }
export interface Pergunta {
  id: 'datum' | 'fuso' | 'parte';
  texto: string;
  opcoes: OpcaoPergunta[];
  /** O que muda no resultado se a resposta for outra. */
  impacto: string;
}

/** Perfil por família: o que o formato permite presumir. Acrescentar uma família = acrescentar uma linha. */
export const PERFIS: Record<FormatoMemorial, { datumProvavel?: string; perguntarDatum: boolean }> = {
  sigef_tabela: { datumProvavel: 'SIRGAS 2000', perguntarDatum: false },
  tabela_lados: { datumProvavel: 'SAD69', perguntarDatum: true },   // INCRA/CEER 1982-84
  prosa_coordenadas_utm: { datumProvavel: 'SIRGAS 2000', perguntarDatum: false }, // fuso e datum vêm do cabeçalho
  prosa_azimute: { datumProvavel: 'SIRGAS 2000', perguntarDatum: true },
  prosa_rumo: { perguntarDatum: true },
  tabela_de_para: { perguntarDatum: true },
  so_coordenadas: { perguntarDatum: true },
  sem_geometria: { perguntarDatum: false },
};

export interface EntradaAmbiguidades {
  formato: FormatoMemorial;
  datumDeclarado?: string;
  uf?: string | null;
  fuso: number;
  fusoDeclarado: boolean;
  /** O memorial traz coordenadas (sem elas o datum só desloca o lote no mapa; com elas muda os números). */
  temCoordenadas: boolean;
  /** Rótulos das partes quando o documento traz mais de uma ("PARTE 01", "PARTE 02"...). */
  partes?: string[];
  parteEscolhida?: string;
}

const DATUNS = ['SIRGAS 2000', 'SAD69', 'Córrego Alegre'];

export function detectarAmbiguidades(e: EntradaAmbiguidades): Pergunta[] {
  const out: Pergunta[] = [];
  const perfil = PERFIS[e.formato];

  if (e.partes && e.partes.length > 1 && !e.parteEscolhida) {
    out.push({
      id: 'parte',
      texto: `O memorial tem ${e.partes.length} partes (${e.partes.join(', ')}). Qual delas processar?`,
      opcoes: e.partes.map((p, i) => ({ valor: p, rotulo: p, sugerida: i === 0 })),
      impacto: 'Cada parte é um polígono separado; só uma é desenhada por vez.',
    });
  }

  if (!e.datumDeclarado && perfil.perguntarDatum) {
    out.push({
      id: 'datum',
      texto: 'O memorial não declara o datum. Qual usar?',
      opcoes: DATUNS.map((d) => ({ valor: d, rotulo: d, sugerida: d === perfil.datumProvavel })),
      impacto: e.temCoordenadas
        ? 'Muda as coordenadas (dezenas de metros entre SAD69/Córrego Alegre e SIRGAS 2000).'
        : 'Não altera o desenho; só desloca o lote no mapa (a base fundiária SIRGAS 2000 corrige o encaixe).',
    });
  }

  const fusos = fusosDaUf(e.uf);
  if (!e.fusoDeclarado && fusos.length > 1) {
    const comum = fusoComumDaUf(e.uf);
    out.push({
      id: 'fuso',
      texto: `${EXTENSAO_UF[(e.uf ?? '').toUpperCase() as UfBrasil].nome} atravessa os fusos ${fusos.join(', ')}. Qual é o do imóvel?`,
      opcoes: fusos.map((f) => ({ valor: String(f), rotulo: `Fuso ${f} (meridiano ${meridianoCentral(f)}°)`, sugerida: f === comum })),
      impacto: 'Fuso errado desloca o lote centenas de quilômetros; o encaixe pela base ou pelo mapa confirma.',
    });
  }
  return out;
}
