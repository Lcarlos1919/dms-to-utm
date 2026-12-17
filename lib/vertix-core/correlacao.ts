// C3b Correlação: cruza os PONTOS DE REFERÊNCIA do memorial entre si (texto, formatação, estrutura, OCR, coordenadas) para validar,
// apontar a melhor leitura e sugerir reparos. Regra base do kleber (17/12/2026): todo memorial com erro de processamento vira regra aqui,
// valendo para toda a classe parecida e para os projetos já processados.
//
// Princípios: (1) nada é alterado em silêncio: a saída só descreve e sugere; (2) cada cruzamento é independente e declara o que
// comparou; (3) um ponto ausente é "ausente", nunca "conflito"; (4) a pontuação resume só o que pôde ser cruzado.
import { normalizarOcr } from './ocr-normalizar';
import { sugerirCorrecaoDigito } from './tabela';
import type { MemorialLido } from './memorial';

export type EstadoCruzamento = 'ok' | 'alerta' | 'conflito' | 'ausente';
export interface Cruzamento {
  id: string;
  /** Pontos de referência comparados, para o relatório. */
  pontos: string[];
  estado: EstadoCruzamento;
  detalhe: string;
  /** Peso na pontuação (1 = comum, 2 = decisivo). */
  peso: number;
  /** Reparo sugerido (o sistema não aplica sozinho). */
  reparo?: string;
}
export interface Correlacao {
  /** Pontos de referência encontrados (valores já lidos, para auditoria). */
  pontos: Record<string, string | number | undefined>;
  cruzamentos: Cruzamento[];
  /** 0–100: média ponderada dos cruzamentos que puderam ser feitos (ausentes não contam). */
  pontuacao: number;
  conflitos: number;
  reparos: string[];
  /** Qualidade do texto: 'texto' (PDF nativo), 'ocr_bom', 'ocr_ruim'. */
  origem: 'texto' | 'ocr_bom' | 'ocr_ruim';
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const br = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
const f2 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Caixa aproximada de cada UF (lonMin, lonMax, latMin, latMax) com folga; serve só para flagrar vértice em outro estado. */
export const CAIXA_UF: Record<string, [number, number, number, number]> = {
  AC: [-74.0, -66.6, -11.2, -7.1], AL: [-38.3, -35.1, -10.6, -8.8], AP: [-54.9, -49.8, -1.3, 4.5], AM: [-73.9, -56.0, -9.9, 2.3],
  BA: [-46.7, -37.3, -18.4, -8.5], CE: [-41.5, -37.2, -7.9, -2.7], DF: [-48.3, -47.3, -16.1, -15.5], ES: [-41.9, -39.6, -21.4, -17.8],
  GO: [-53.3, -45.9, -19.6, -12.3], MA: [-48.8, -41.7, -10.3, -1.0], MT: [-61.7, -50.1, -18.1, -7.3], MS: [-58.2, -50.9, -24.1, -17.1],
  MG: [-51.1, -39.8, -22.9, -14.2], PA: [-58.9, -46.0, -9.9, 2.7], PB: [-38.8, -34.7, -8.4, -6.0], PR: [-54.7, -48.0, -26.8, -22.5],
  PE: [-41.4, -34.8, -9.6, -7.2], PI: [-46.0, -40.3, -11.0, -2.7], RJ: [-44.9, -40.9, -23.4, -20.7], RN: [-38.6, -34.9, -7.0, -4.8],
  RS: [-57.7, -49.6, -33.8, -27.0], RO: [-66.9, -59.7, -13.8, -7.9], RR: [-64.9, -58.9, -1.6, 5.3], SC: [-53.9, -48.3, -29.4, -25.9],
  SP: [-53.2, -44.1, -25.4, -19.7], SE: [-38.3, -36.3, -11.6, -9.4], TO: [-50.8, -45.6, -13.5, -5.1],
};
const MARGEM_UF = 0.3;

/** Origem do texto: PDF nativo tem poucos símbolos estranhos; OCR ruim tem muito lixo e pouca palavra. */
export function qualidadeTexto(texto: string): { origem: Correlacao['origem']; lixo: number } {
  const t = texto.replace(/\s+/g, ' ');
  if (t.length < 80) return { origem: 'texto', lixo: 0 };
  const lixo = (t.match(/[|¬�~`^_{}\\]|(?<=[a-zà-ÿ])[0-9](?=[a-zà-ÿ])/gi) ?? []).length / t.length;
  const palavras = (t.match(/[A-Za-zÀ-ÿ]{3,}/g) ?? []).length;
  const ruido = (t.match(/\b[A-Za-z]\b/g) ?? []).length;
  const razaoRuido = ruido / Math.max(1, palavras);
  if (lixo > 0.02 || razaoRuido > 0.6) return { origem: 'ocr_ruim', lixo };
  if (lixo > 0.006 || razaoRuido > 0.35) return { origem: 'ocr_bom', lixo };
  return { origem: 'texto', lixo };
}

function ordemMarcos(ids: string[]): { prefixo: string; numeros: number[] } | undefined {
  const partes = ids.map((i) => /^([A-Z]{1,4})-?0*(\d{1,4})$/.exec(i));
  if (partes.some((p) => !p)) return undefined;
  const prefixos = new Set(partes.map((p) => p![1]));
  if (prefixos.size !== 1) return undefined;
  return { prefixo: [...prefixos][0], numeros: partes.map((p) => Number(p![2])) };
}

/** Roda todos os cruzamentos sobre o texto bruto e a leitura já feita. Não altera `lido`. */
export function correlacionar(textoBruto: string, lido: MemorialLido, formato?: string, datumDeclarado?: string): Correlacao {
  const txt = normalizarOcr(textoBruto).replace(/\s+/g, ' ');
  const T = sem(txt);
  const cruzamentos: Cruzamento[] = [];
  const reparos: string[] = [];
  const add = (c: Cruzamento) => { cruzamentos.push(c); if (c.reparo) reparos.push(c.reparo); };
  const segs = lido.segmentos;
  const conf = lido.conferencia;
  const { origem } = qualidadeTexto(textoBruto);

  // 1. Área declarada × calculada (inclui unidade trocada m²/ha e "ha a ca")
  const haac = /(\d+)\s*HA\.?\s*(\d{1,2})\s*A\.?\s*(\d{1,2})\s*CA\b/.exec(T);
  const areaHaAcCa = haac ? Number(haac[1]) + Number(haac[2]) / 100 + Number(haac[3]) / 10000 : undefined;
  if (conf && lido.areaHa && conf.areaCalcHa > 0) {
    const r = lido.areaHa / conf.areaCalcHa;
    if (Math.abs(r - 1) <= 0.02) add({ id: 'area_declarada_calculada', pontos: ['área declarada', 'área calculada'], estado: 'ok', detalhe: 'área do cabeçalho confere com a poligonal', peso: 2 });
    else if (Math.abs(r - 10000) / 10000 < 0.03 || Math.abs(r - 1 / 10000) * 10000 < 0.03)
      add({ id: 'area_declarada_calculada', pontos: ['área declarada', 'área calculada'], estado: 'conflito', peso: 2, detalhe: `a área declarada difere da calculada por fator 10.000: unidade trocada (m² lido como ha ou o contrário)`, reparo: `Trocar a unidade da área: usar ${(lido.areaHa / (r > 1 ? 10000 : 1 / 10000)).toFixed(4)} ha` });
    else if (Math.abs(r - 100) / 100 < 0.03 || Math.abs(r - 0.01) * 100 < 0.03 || Math.abs(r - 10) / 10 < 0.03 || Math.abs(r - 0.1) * 10 < 0.03)
      add({ id: 'area_declarada_calculada', pontos: ['área declarada', 'área calculada'], estado: 'alerta', peso: 2, detalhe: 'a área declarada difere por fator de 10 ou 100: vírgula decimal deslocada na área ou lado com dígito a mais/menos' });
    else add({ id: 'area_declarada_calculada', pontos: ['área declarada', 'área calculada'], estado: 'conflito', peso: 2, detalhe: `declarada ${lido.areaHa.toFixed(4)} ha × calculada ${conf.areaCalcHa.toFixed(4)} ha` });
  } else add({ id: 'area_declarada_calculada', pontos: ['área declarada', 'área calculada'], estado: 'ausente', detalhe: 'sem área declarada ou sem poligonal', peso: 2 });

  if (areaHaAcCa !== undefined && lido.areaHa !== undefined) {
    add(Math.abs(areaHaAcCa - lido.areaHa) <= Math.max(0.0005, lido.areaHa * 0.002)
      ? { id: 'area_ha_a_ca', pontos: ['área "ha a ca"', 'área lida'], estado: 'ok', detalhe: 'forma ha-a-ca confere com a área lida', peso: 1 }
      : { id: 'area_ha_a_ca', pontos: ['área "ha a ca"', 'área lida'], estado: 'conflito', detalhe: `ha-a-ca dá ${areaHaAcCa.toFixed(4)} ha e a leitura deu ${lido.areaHa.toFixed(4)} ha`, peso: 1, reparo: `Usar a área ${areaHaAcCa.toFixed(4)} ha escrita em ha-a-ca` });
  } else if (areaHaAcCa !== undefined && lido.areaHa === undefined) {
    add({ id: 'area_ha_a_ca', pontos: ['área "ha a ca"'], estado: 'alerta', detalhe: 'área escrita em ha-a-ca não foi lida no cabeçalho', peso: 1, reparo: `Usar a área ${areaHaAcCa.toFixed(4)} ha escrita em ha-a-ca` });
  }

  // 2. Perímetro declarado × soma dos lados (e causa provável da divergência)
  if (conf && lido.perimetroM) {
    const d = conf.somaM - lido.perimetroM;
    if (Math.abs(d) <= Math.max(0.5, lido.perimetroM * 0.001)) add({ id: 'perimetro_soma', pontos: ['perímetro declarado', 'soma dos lados'], estado: 'ok', detalhe: 'soma dos lados = PER', peso: 2 });
    else {
      const sug = sugerirCorrecaoDigito(segs, { perimetroM: lido.perimetroM });
      add({ id: 'perimetro_soma', pontos: ['perímetro declarado', 'soma dos lados'], estado: 'conflito', peso: 2, detalhe: `soma ${f2(conf.somaM)} m × PER ${f2(lido.perimetroM)} m (diferença ${f2(d)} m)`,
        reparo: sug ? `Lado ${sug.de}→${sug.para}: ${sug.campo} ${sug.lido} → ${sug.sugerido} faz a poligonal fechar` : (d > 0 && segs.some((s) => Math.abs(s.distancia - d) < 0.05) ? `Há um lado de ${f2(d)} m sobrando na soma: possível lado duplicado` : undefined) });
    }
  } else add({ id: 'perimetro_soma', pontos: ['perímetro declarado', 'soma dos lados'], estado: 'ausente', detalhe: 'sem PER declarado', peso: 2 });

  // 3. Encadeamento dos marcos: para do lado i = de do lado i+1, e o último volta ao primeiro
  if (segs.length >= 2) {
    const quebras: string[] = [];
    for (let i = 0; i < segs.length - 1; i++) if (segs[i].para !== segs[i + 1].de) quebras.push(`${segs[i].para}≠${segs[i + 1].de}`);
    const fechaNoInicio = segs[segs.length - 1].para === segs[0].de;
    if (!quebras.length && fechaNoInicio) add({ id: 'encadeamento_marcos', pontos: ['marcos de origem', 'marcos de destino'], estado: 'ok', detalhe: 'sequência contínua e volta ao marco inicial', peso: 1 });
    else if (!quebras.length) add({ id: 'encadeamento_marcos', pontos: ['marcos de origem', 'marcos de destino'], estado: 'alerta', detalhe: `o último lado termina em ${segs[segs.length - 1].para}, não no marco inicial ${segs[0].de}`, peso: 1 });
    else add({ id: 'encadeamento_marcos', pontos: ['marcos de origem', 'marcos de destino'], estado: 'conflito', detalhe: `quebra de sequência: ${quebras.slice(0, 4).join('; ')}`, peso: 1, reparo: 'Conferir se há lado perdido ou marco digitado errado onde a sequência quebra' });
  }

  // 4. Numeração dos marcos: lacunas e repetições
  const ordem = ordemMarcos(segs.map((s) => s.de));
  if (ordem && ordem.numeros.length >= 4) {
    const n = ordem.numeros;
    const crescente = n.every((x, i) => i === 0 || x > n[i - 1]);
    const decrescente = n.every((x, i) => i === 0 || x < n[i - 1]);
    if (crescente || decrescente) {
      const lacunas: string[] = [];
      for (let i = 1; i < n.length; i++) if (Math.abs(n[i] - n[i - 1]) > 1) lacunas.push(`${ordem.prefixo}-${n[i - 1]}→${ordem.prefixo}-${n[i]}`);
      add(lacunas.length
        ? { id: 'numeracao_marcos', pontos: ['numeração dos marcos'], estado: 'alerta', detalhe: `salto na numeração: ${lacunas.slice(0, 3).join('; ')}`, peso: 1, reparo: 'Numeração com salto: verificar se algum lado do memorial ficou de fora da leitura (OCR ou página perdida)' }
        : { id: 'numeracao_marcos', pontos: ['numeração dos marcos'], estado: 'ok', detalhe: 'numeração contínua', peso: 1 });
    }
    const rep = ordem.numeros.filter((x, i, a) => a.indexOf(x) !== i);
    if (rep.length) add({ id: 'marcos_repetidos', pontos: ['numeração dos marcos'], estado: 'alerta', detalhe: `marco repetido como origem: ${ordem.prefixo}-${rep[0]}`, peso: 1, reparo: 'Marco repetido: pode ser erro de digitação no documento (já corrigido pelo fechamento quando houver evidência)' });
  }

  // 5. Quantidade declarada de vértices/lados/marcos × lida
  const declarado = /\b(?:COM|TOTAL\s+DE|POSSUI|COMPOSTO\s+DE)\s+(\d{1,3})\s*(?:\(\s*[A-Z ]+\s*\)\s*)?(VERTICES|MARCOS|LADOS|PONTOS)\b/.exec(T);
  if (declarado && segs.length) {
    const n = Number(declarado[1]);
    add(n === segs.length ? { id: 'quantidade_vertices', pontos: ['quantidade declarada', 'lados lidos'], estado: 'ok', detalhe: `${n} ${declarado[2].toLowerCase()} declarados e lidos`, peso: 1 }
      : { id: 'quantidade_vertices', pontos: ['quantidade declarada', 'lados lidos'], estado: 'conflito', detalhe: `o texto declara ${n} ${declarado[2].toLowerCase()} e foram lidos ${segs.length} lados`, peso: 1, reparo: `Faltam ou sobram lados na leitura (declarado ${n}, lido ${segs.length})` });
  }

  // 6. Menções a azimute no texto × lados lidos (prosa)
  if (formato === 'prosa_azimute') {
    const mencoes = (T.match(/\bAZIMUTE\s+DE\s+\d/g) ?? []).length;
    if (mencoes) add(mencoes === segs.length ? { id: 'mencoes_azimute', pontos: ['menções a azimute', 'lados lidos'], estado: 'ok', detalhe: `${mencoes} menções, ${segs.length} lados`, peso: 1 }
      : { id: 'mencoes_azimute', pontos: ['menções a azimute', 'lados lidos'], estado: mencoes > segs.length ? 'conflito' : 'alerta', detalhe: `${mencoes} menções a azimute no texto e ${segs.length} lados lidos`, peso: 1, reparo: mencoes > segs.length ? 'Há azimutes no texto que não viraram lado: conferir trechos com OCR ruim' : undefined });
  }

  // 7. Coordenadas × UF declarada (vértice fora do estado) e UF no texto × UF lida
  const coords = Object.values(lido.coordenadas ?? {});
  const ufTexto = [...T.matchAll(/\bESTADO\s+D[EOA]\s+([A-Z ]{4,22}?)(?=[,.;:\-\d]|\s{2}|$)/g)].map((m) => m[1].trim());
  if (lido.uf && CAIXA_UF[lido.uf] && coords.length) {
    const [x0, x1, y0, y1] = CAIXA_UF[lido.uf];
    const fora = coords.filter((c) => c.lon < x0 - MARGEM_UF || c.lon > x1 + MARGEM_UF || c.lat < y0 - MARGEM_UF || c.lat > y1 + MARGEM_UF);
    if (!fora.length) add({ id: 'coordenadas_uf', pontos: ['UF', 'coordenadas dos vértices'], estado: 'ok', detalhe: `todos os vértices dentro de ${lido.uf}`, peso: 2 });
    else {
      const c = fora[0];
      const outra = Object.entries(CAIXA_UF).find(([, [a, b, y, z]]) => c.lon >= a && c.lon <= b && c.lat >= y && c.lat <= z)?.[0];
      add({ id: 'coordenadas_uf', pontos: ['UF', 'coordenadas dos vértices'], estado: 'conflito', peso: 2, detalhe: `${fora.length} vértice(s) fora de ${lido.uf}${outra ? ` (caem em ${outra})` : ''}`, reparo: `Conferir a UF ou o sinal/dígito da coordenada (${c.lat.toFixed(4)}, ${c.lon.toFixed(4)})` });
    }
  } else add({ id: 'coordenadas_uf', pontos: ['UF', 'coordenadas dos vértices'], estado: 'ausente', detalhe: 'sem UF ou sem coordenadas', peso: 2 });
  if (lido.uf && ufTexto.length) {
    const esperado = (n: string) => ({ RONDONIA: 'RO', PARA: 'PA', 'MINAS GERAIS': 'MG', BAHIA: 'BA', 'SAO PAULO': 'SP', GOIAS: 'GO', CEARA: 'CE' } as Record<string, string>)[n];
    const diverge = ufTexto.map(esperado).filter((u): u is string => !!u && u !== lido.uf);
    if (diverge.length) add({ id: 'uf_texto', pontos: ['UF lida', '"Estado de" no texto'], estado: 'alerta', detalhe: `o texto cita ${diverge[0]} mas a UF lida é ${lido.uf}`, peso: 1, reparo: 'Conferir a UF: pode ser a comarca ou o cartório de outro estado' });
  }

  // 8. Meridiano central / fuso declarado × longitude dos vértices
  const mc = /(?:\bMC\b|MERIDIANO\s+CENTRAL)[^0-9]{0,18}(\d{2})\s*[°º]?\s*(?:W|O|OESTE|WGR)?/.exec(T);
  const fusoDecl = /\bFUSO\s*(?:UTM\s*)?(?:N[º°]?\s*)?(\d{2})\b/.exec(T);
  const mcValor = mc ? -Number(mc[1]) : fusoDecl ? -183 + 6 * Number(fusoDecl[1]) : undefined;
  if (mcValor !== undefined && coords.length) {
    const fora = coords.filter((c) => Math.abs(c.lon - mcValor) > 3.3);
    add(fora.length ? { id: 'meridiano_central', pontos: ['MC/fuso declarado', 'longitude dos vértices'], estado: 'conflito', peso: 2, detalhe: `${fora.length} vértice(s) a mais de 3,3° do MC ${mcValor}°`, reparo: 'MC/fuso declarado não combina com as coordenadas: conferir fuso ou longitude' }
      : { id: 'meridiano_central', pontos: ['MC/fuso declarado', 'longitude dos vértices'], estado: 'ok', detalhe: `vértices dentro do fuso de MC ${mcValor}°`, peso: 2 });
  }
  if (mc && fusoDecl) {
    const a = -Number(mc[1]), b = -183 + 6 * Number(fusoDecl[1]);
    if (a !== b) add({ id: 'mc_fuso', pontos: ['MC declarado', 'fuso declarado'], estado: 'conflito', peso: 1, detalhe: `MC ${a}° não é o do fuso ${fusoDecl[1]} (${b}°)`, reparo: 'MC e fuso divergem no documento: usar o que combina com as coordenadas' });
  }

  // 9. Datum declarado × época do documento
  const anos = [...T.matchAll(/\b(19[5-9]\d|20[0-3]\d)\b/g)].map((m) => Number(m[1])).filter((a) => a <= 2030);
  const ano = anos.length ? Math.min(...anos.filter((a) => a >= 1950)) : undefined;
  const semDatum = !datumDeclarado;
  if (ano && ano < 2005 && semDatum) add({ id: 'datum_epoca', pontos: ['datum declarado', 'ano do documento'], estado: 'alerta', peso: 1, detalhe: `documento de ${ano} sem datum: provável SAD69 ou Córrego Alegre, não SIRGAS 2000`, reparo: 'Perguntar o datum ao usuário (sugerir SAD69/Córrego Alegre) em vez de assumir SIRGAS 2000' });
  else if (ano && ano >= 2015 && datumDeclarado && /SAD|CORREGO/.test(sem(datumDeclarado))) add({ id: 'datum_epoca', pontos: ['datum declarado', 'ano do documento'], estado: 'alerta', peso: 1, detalhe: `datum ${datumDeclarado} em documento de ${ano} (o padrão atual é SIRGAS 2000)`, reparo: 'Confirmar o datum com o usuário' });
  else if (ano && datumDeclarado) add({ id: 'datum_epoca', pontos: ['datum declarado', 'ano do documento'], estado: 'ok', detalhe: `datum ${datumDeclarado} coerente com ${ano}`, peso: 1 });

  // 10. Páginas: "Página X de Y"
  const pags = [...T.matchAll(/\bPAGINA\s+(\d{1,3})\s*(?:DE|\/)\s*(\d{1,3})\b/g)].map((m) => [Number(m[1]), Number(m[2])]);
  if (pags.length) {
    const total = Math.max(...pags.map((p) => p[1]));
    const vistas = new Set(pags.map((p) => p[0]));
    const faltam = Array.from({ length: total }, (_, i) => i + 1).filter((p) => !vistas.has(p));
    add(faltam.length && total <= 60 ? { id: 'paginas', pontos: ['numeração de páginas', 'páginas recebidas'], estado: pags.length > 1 || total > 1 ? 'alerta' : 'ok', detalhe: `documento de ${total} página(s); sem marcador das páginas ${faltam.join(', ')}`, peso: 1, reparo: 'Se faltam páginas, enviar o documento completo ou conferir se o cabeçalho de página foi omitido pelo OCR' }
      : { id: 'paginas', pontos: ['numeração de páginas', 'páginas recebidas'], estado: 'ok', detalhe: `${total} página(s) com marcador`, peso: 1 });
  }

  // 11. Lado desproporcional (dígito a mais) e lados muito curtos (vírgula perdida)
  if (segs.length >= 3) {
    const soma = segs.reduce((a, s) => a + s.distancia, 0);
    const mediana = [...segs].map((s) => s.distancia).sort((a, b) => a - b)[Math.floor(segs.length / 2)];
    const grandes = segs.filter((s) => s.distancia > Math.max(mediana * 25, soma * 0.6) && segs.length >= 4);
    if (grandes.length) add({ id: 'lado_desproporcional', pontos: ['distâncias dos lados'], estado: 'alerta', peso: 1, detalhe: `lado ${grandes[0].de}→${grandes[0].para} (${f2(grandes[0].distancia)} m) é desproporcional aos demais (mediana ${f2(mediana)} m)`, reparo: `Conferir a distância de ${grandes[0].de}→${grandes[0].para}: possível dígito a mais ou vírgula deslocada` });
  }

  // 12. Lote citado na descrição ("deste lote N") × lote lido
  const loteDesc = /\bDESTE\s+LOTE\s+(?:N[º°.]?\s*)?(\d{1,4}[A-Z]?)\b/.exec(T)?.[1];
  if (loteDesc && lido.lote) {
    const a = loteDesc.replace(/^0+/, ''), b = lido.lote.toUpperCase().replace(/^0+/, '');
    add(a === b ? { id: 'lote_descricao', pontos: ['lote do cabeçalho', 'lote da descrição'], estado: 'ok', detalhe: `lote ${b}`, peso: 1 }
      : { id: 'lote_descricao', pontos: ['lote do cabeçalho', 'lote da descrição'], estado: 'alerta', detalhe: `cabeçalho lido como lote ${b} e descrição fala em lote ${a}`, peso: 1, reparo: `Conferir o número do lote (${b} × ${a})` });
  }

  // 13. Lados × coordenadas (resumo do C3 por lado, ponto de referência mais forte)
  if (lido.coordenadas && segs.length) {
    const comuns = segs.filter((s) => lido.coordenadas![s.de] && lido.coordenadas![s.para]).length;
    if (comuns) {
      const sus = lido.avisos.filter((a) => /^Suspeita:/.test(a)).length;
      add(sus ? { id: 'lados_coordenadas', pontos: ['azimute/distância', 'coordenadas'], estado: 'conflito', detalhe: `${sus} de ${comuns} lados divergem das coordenadas`, peso: 2 }
        : { id: 'lados_coordenadas', pontos: ['azimute/distância', 'coordenadas'], estado: 'ok', detalhe: `${comuns} lado(s) batem com as coordenadas`, peso: 2 });
    }
  }

  // 14. Formato × leitura: tabela/prosa classificada mas nada lido, ou lido com poucos lados
  if (formato && formato !== 'sem_geometria' && formato !== 'so_coordenadas' && formato !== 'sigef_tabela' && !segs.length)
    add({ id: 'formato_leitura', pontos: ['tipo de documento', 'lados lidos'], estado: 'conflito', detalhe: `classificado como ${formato} mas nenhum lado foi lido`, peso: 2, reparo: 'Padrão reconhecido, mas a extração falhou: provável OCR ruim ou layout em colunas; tentar leitura por colunas/tolerante' });

  // 15. Qualidade do texto (OCR) como ponto de referência: ocr ruim reduz o peso dos "ok" sem confirmação
  if (origem === 'ocr_ruim') add({ id: 'qualidade_ocr', pontos: ['qualidade do texto'], estado: 'alerta', detalhe: 'muito ruído no texto (OCR ruim): números podem ter dígitos trocados', peso: 1, reparo: 'Reenviar o PDF em melhor resolução ou conferir os números marcados' });

  const validos = cruzamentos.filter((c) => c.estado !== 'ausente');
  const pesoTotal = validos.reduce((a, c) => a + c.peso, 0);
  const ganho = validos.reduce((a, c) => a + c.peso * (c.estado === 'ok' ? 1 : c.estado === 'alerta' ? 0.5 : 0), 0);
  return {
    pontos: {
      uf: lido.uf, municipio: lido.municipio, lote: lido.lote, gleba: lido.gleba, areaHa: lido.areaHa, perimetroM: lido.perimetroM,
      datum: datumDeclarado, formato, lados: segs.length, vertices_com_coordenadas: coords.length, ano, origem,
    },
    cruzamentos,
    pontuacao: pesoTotal ? Math.round((ganho / pesoTotal) * 100) : 0,
    conflitos: cruzamentos.filter((c) => c.estado === 'conflito').length,
    reparos,
    origem,
  };
}
