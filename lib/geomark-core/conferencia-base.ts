// Camadas de INTELIGÊNCIA sobre a base fundiária (puras, sem rede):
//  1) detectarEmpate: dois ou mais lotes igualmente plausíveis (mesmo número, glebas diferentes, área parecida) => não escolher sozinho.
//  2) validarGeometriaBase: área e perímetro do memorial contra o polígono do lote na base, com sugestão de reparo.
import type { LoteBase } from './fundiario';
import { normalizar, pontosPorArea } from './fundiario';

const pts = (l: LoteBase) => (l.confere.lote ? 4 : 0) + (l.confere.gleba ? 2 : 0) + (l.confere.nome ? 1 : 0) + (l.pontosArea ?? 0);
const ha = (n?: number) => (n === undefined ? 'área não informada' : `${n.toLocaleString('pt-BR')} ha`);
const rotulo = (l: LoteBase) => `gleba ${l.gleba || '—'}${l.nomeGleba ? ` (${l.nomeGleba})` : ''}${l.setor ? `, setor ${l.setor}` : ''}, ${ha(l.areaOficialHa)}`;

const chave = (l: LoteBase) => `${normalizar(l.gleba).replace(/^0+(?=\d)/, '')}|${normalizar(l.nomeGleba)}`;

export interface Empate { empate: boolean; alternativas: LoteBase[]; texto?: string }

/**
 * Empate real = o melhor candidato e outro têm a mesma pontuação e não dá para separá-los por gleba, nome ou área.
 * Só vale para glebas/nomes distintos (partes do mesmo lote não contam).
 */
export function detectarEmpate(candidatos: LoteBase[], areaMemorialHa?: number): Empate {
  if (candidatos.length < 2) return { empate: false, alternativas: [] };
  const ordenados = candidatos.map((l) => ({ l, p: pts({ ...l, pontosArea: l.pontosArea ?? pontosPorArea(areaMemorialHa, l.areaOficialHa) }) })).sort((a, b) => b.p - a.p);
  const topo = ordenados[0];
  const iguais = ordenados.filter((x) => x.p === topo.p && chave(x.l) !== chave(topo.l));
  if (!iguais.length) return { empate: false, alternativas: [] };
  const alternativas = [topo.l, ...iguais.map((x) => x.l)];
  return { empate: true, alternativas, texto: `Mais de um lote da base serve para este memorial: ${alternativas.map(rotulo).join(' | ')}. Informe a gleba (ou o nome da gleba) para eu escolher o certo.` };
}

export interface ConferenciaGeometria { avisos: string[]; areaBaseHa: number; perimetroBaseM: number; sugestao?: string }

/** Área (m²) e perímetro (m) de um anel plano (UTM). */
export function medirAnel(anel: [number, number][]): { areaM2: number; perimetroM: number } {
  let a = 0, p = 0;
  for (let i = 0; i < anel.length; i++) {
    const [x1, y1] = anel[i], [x2, y2] = anel[(i + 1) % anel.length];
    a += x1 * y2 - x2 * y1; p += Math.hypot(x2 - x1, y2 - y1);
  }
  return { areaM2: Math.abs(a) / 2, perimetroM: p };
}

/**
 * Compara o memorial com o polígono da base. Diferença pequena é normal (digitalização); grande aponta erro de leitura
 * ou lote errado. A sugestão diz QUAL número do memorial provavelmente está errado (área x perímetro).
 */
export function validarGeometriaBase(anelUtm: [number, number][], areaMemorialHa?: number, perimetroMemorialM?: number): ConferenciaGeometria {
  const { areaM2, perimetroM } = medirAnel(anelUtm);
  const areaBaseHa = areaM2 / 10000;
  const avisos: string[] = [];
  const difA = areaMemorialHa ? (Math.abs(areaMemorialHa - areaBaseHa) / areaMemorialHa) * 100 : undefined;
  const difP = perimetroMemorialM ? (Math.abs(perimetroMemorialM - perimetroM) / perimetroMemorialM) * 100 : undefined;
  const pc = (n: number) => n.toFixed(1).replace('.', ',');
  const f = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  let sugestao: string | undefined;
  if (difA !== undefined && difA > 3) avisos.push(`Área do memorial ${f(areaMemorialHa!)} ha; o polígono da base tem ${f(areaBaseHa)} ha (diferença ${pc(difA)}%).`);
  if (difP !== undefined && difP > 3) avisos.push(`Perímetro do memorial ${f(perimetroMemorialM!)} m; o polígono da base tem ${f(perimetroM)} m (diferença ${pc(difP)}%).`);
  if (difA !== undefined && difP !== undefined) {
    if (difA > 3 && difP <= 3) sugestao = 'O perímetro bate com a base e a área não: provável erro na área declarada ou na sua leitura (confira o número no documento).';
    else if (difP > 3 && difA <= 3) sugestao = 'A área bate com a base e o perímetro não: provável erro em alguma distância do memorial (confira os lados).';
    else if (difA > 3 && difP > 3) sugestao = 'Nem área nem perímetro batem: provavelmente é outro lote ou o memorial foi lido errado.';
  }
  if (sugestao) avisos.push(sugestao);
  return { avisos, areaBaseHa, perimetroBaseM: perimetroM, sugestao };
}
