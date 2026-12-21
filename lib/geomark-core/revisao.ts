import { dmsToDeg, DMS_SRC, formatDMS, norm360, num, rumoToAzimute } from './angulos';
import { Segmento } from './memorial';
import { calcularPoligonal } from './poligonal';
import { RodapePlanta } from './planta';

// ---------- edição da tabela ----------
export interface AnguloLido { azimute: number; tipo: 'azimute' | 'rumo' }

/** Aceita "92°33'41,91\"", "4°56'34" (sem aspas), "N 45°10'20\" E", "S80°E" e decimal "92,5615". */
export function lerAnguloLivre(txt: string): AnguloLido | undefined {
  const s = txt.trim();
  if (!s) return undefined;
  const r = new RegExp(`^([NS])\\s*${DMS_SRC}\\s*([EWLO])$`, 'i').exec(s);
  if (r) {
    const deg = dmsToDeg(r[2], r[3], r[4]);
    if (deg > 90 || Number(r[3]) >= 60 || (r[4] && num(r[4]) >= 60)) return undefined;
    return { azimute: norm360(rumoToAzimute(r[1], deg, r[5])), tipo: 'rumo' };
  }
  const a = new RegExp(`^${DMS_SRC}$`).exec(s);
  if (a) {
    if (Number(a[2]) >= 60 || (a[3] && num(a[3]) >= 60)) return undefined;
    const v = dmsToDeg(a[1], a[2], a[3]);
    return v < 360 ? { azimute: v, tipo: 'azimute' } : undefined;
  }
  if (/^\d{1,3}(?:[.,]\d+)?$/.test(s)) { const v = num(s); return v < 360 ? { azimute: v, tipo: 'azimute' } : undefined; }
  return undefined;
}
export const textoAzimute = (az: number) => formatDMS(az, 2);

export interface Problema { linha: number; campo: 'de' | 'para' | 'azimute' | 'distancia' | 'geral'; msg: string }

export function validarSegmentos(segs: Segmento[]): Problema[] {
  const p: Problema[] = [];
  if (segs.length < 3) p.push({ linha: 0, campo: 'geral', msg: 'Uma poligonal precisa de pelo menos 3 segmentos.' });
  segs.forEach((s, i) => {
    if (!s.de?.trim()) p.push({ linha: i, campo: 'de', msg: 'Vértice de partida vazio.' });
    if (!s.para?.trim()) p.push({ linha: i, campo: 'para', msg: 'Vértice de chegada vazio.' });
    if (!Number.isFinite(s.azimute) || s.azimute < 0 || s.azimute >= 360) p.push({ linha: i, campo: 'azimute', msg: 'Azimute inválido (0° a 360°).' });
    if (!Number.isFinite(s.distancia) || s.distancia <= 0) p.push({ linha: i, campo: 'distancia', msg: 'Distância deve ser maior que zero.' });
    if (i > 0 && s.de && segs[i - 1].para && s.de !== segs[i - 1].para) p.push({ linha: i, campo: 'de', msg: `Deveria partir de ${segs[i - 1].para} (fim do segmento anterior).` });
  });
  if (segs.length >= 3 && segs[0].de && segs[segs.length - 1].para && segs[0].de !== segs[segs.length - 1].para)
    p.push({ linha: segs.length - 1, campo: 'para', msg: `O último segmento deveria voltar a ${segs[0].de}.` });
  return p;
}

// ---------- relatório de validação ----------
export interface Declarados { areaHa?: number; perimetroM?: number }
export interface Check { id: string; rotulo: string; status: 'ok' | 'atencao' | 'erro' | 'sem_dado'; detalhe: string }
export interface Relatorio {
  calculavel: boolean;
  perimetroM: number; fechamentoM: number; precisao: number; areaHa: number;
  checks: Check[];
  situacao: 'ok' | 'atencao' | 'erro';
}

/** "1:26.000"; poligonais que fecham (quase) exatamente viram "exata" em vez de 1:10^15. */
export function textoPrecisao(precisao: number): string {
  if (!Number.isFinite(precisao) || precisao >= 1_000_000) return 'exata (melhor que 1:1.000.000)';
  return `1:${Math.round(precisao).toLocaleString('pt-BR')}`;
}

const pct = (a: number, b: number) => (Math.abs(a - b) / b) * 100;
const f2 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function relatorioPoligonal(segs: Segmento[], memorial: Declarados, planta: RodapePlanta = {}): Relatorio {
  if (validarSegmentos(segs).length) return { calculavel: false, perimetroM: 0, fechamentoM: 0, precisao: 0, areaHa: 0, situacao: 'erro', checks: [{ id: 'tabela', rotulo: 'Tabela de segmentos', status: 'erro', detalhe: 'Corrija os problemas da tabela para calcular.' }] };
  const pol = calcularPoligonal(segs);
  const checks: Check[] = [];
  const prec = pol.precisao;
  checks.push({
    id: 'fechamento', rotulo: 'Fechamento da poligonal',
    status: prec >= 10000 ? 'ok' : prec >= 5000 ? 'atencao' : 'erro',
    detalhe: `Erro de ${f2(pol.fechamentoLinear)} m em ${f2(pol.perimetro)} m (${textoPrecisao(prec)}).`,
  });
  const comp = (id: string, rotulo: string, calc: number, ref: number | undefined, unid: string, tolOk: number, tolAt: number, fonte: string): Check =>
    ref == null
      ? { id, rotulo, status: 'sem_dado', detalhe: `Sem valor declarado ${fonte}.` }
      : { id, rotulo, status: pct(calc, ref) <= tolOk ? 'ok' : pct(calc, ref) <= tolAt ? 'atencao' : 'erro', detalhe: `Calculado ${f2(calc)} ${unid}; ${fonte}: ${f2(ref)} ${unid} (diferença ${pct(calc, ref).toFixed(2)}%).` };
  checks.push(comp('area_memorial', 'Área × memorial', pol.areaHa, memorial.areaHa, 'ha', 0.5, 2, 'memorial'));
  checks.push(comp('perimetro_memorial', 'Perímetro × memorial', pol.perimetro, memorial.perimetroM, 'm', 0.05, 0.5, 'memorial'));
  // O texto da planta é OCR de desenho (escala, legenda...): quando a poligonal bate com o memorial e só a planta destoa,
  // o erro é quase sempre da leitura da planta. Vira atenção (confira), não erro que trava o projeto.
  const memorialConfere = (ck: Check) => ck.status === 'ok';
  const rebaixar = (ck: Check, ref: Check): Check =>
    ck.status === 'erro' && memorialConfere(ref)
      ? { ...ck, status: 'atencao', detalhe: `${ck.detalhe} A poligonal confere com o memorial; o valor da planta provavelmente foi lido errado pelo OCR.` }
      : ck;
  const cMemArea = checks[checks.length - 2], cMemPer = checks[checks.length - 1];
  checks.push(rebaixar(comp('area_planta', 'Área × planta', pol.areaHa, planta.areaHa, 'ha', 0.5, 2, 'planta'), cMemArea));
  checks.push(rebaixar(comp('perimetro_planta', 'Perímetro × planta', pol.perimetro, planta.perimetroM, 'm', 0.05, 0.5, 'planta'), cMemPer));
  const ordem = { erro: 2, atencao: 1, ok: 0, sem_dado: 0 } as const;
  const pior = checks.reduce((m, c) => Math.max(m, ordem[c.status]), 0);
  return { calculavel: true, perimetroM: pol.perimetro, fechamentoM: pol.fechamentoLinear, precisao: prec, areaHa: pol.areaHa, checks, situacao: pior === 2 ? 'erro' : pior === 1 ? 'atencao' : 'ok' };
}

/** Dados de identificação de cada documento, como o leitor os entregou. */
export interface IdentDoc { lote?: string; gleba?: string; areaHa?: number; perimetroM?: number }

/**
 * Confere memorial × planta: lote, gleba, área e perímetro. Separa "não conferem" (status erro: os dois foram lidos e diferem)
 * de "não foi possível ler" (sem_dado: um dos documentos não trouxe o campo, então a comparação é inconclusiva).
 */
export function conferirIdentificacao(memorial: IdentDoc, planta: RodapePlanta): Check[] {
  const n = (s?: string) => /^\d+/.exec(s ?? '')?.[0]?.replace(/^0+/, '');
  const g = (s?: string) => (s ?? '').toUpperCase().replace(/^0+/, '');
  const faltou = (a?: unknown, b?: unknown) => (a == null || a === '') && (b == null || b === '') ? 'nem no memorial nem na planta' : (a == null || a === '') ? 'no memorial' : 'na planta';
  const out: Check[] = [];
  const vazio = (v: unknown) => v == null || v === '';
  if (vazio(memorial.lote) || vazio(planta.lote)) {
    out.push({ id: 'lote_planta', rotulo: 'Lote × planta', status: 'sem_dado', detalhe: `Não foi possível ler o lote ${faltou(memorial.lote, planta.lote)}; não dá para comparar.` });
  } else {
    const igual = memorial.lote!.toUpperCase() === planta.lote!.toUpperCase();
    out.push({ id: 'lote_planta', rotulo: 'Lote × planta', status: igual ? 'ok' : n(memorial.lote) === n(planta.lote) ? 'atencao' : 'erro', detalhe: igual ? `Lote ${memorial.lote} nos dois documentos.` : `NÃO CONFEREM: memorial é do lote ${memorial.lote}; planta é do lote ${planta.lote}.` });
  }
  if (vazio(memorial.gleba) || vazio(planta.gleba)) {
    out.push({ id: 'gleba_planta', rotulo: 'Gleba × planta', status: 'sem_dado', detalhe: `Não foi possível ler a gleba ${faltou(memorial.gleba, planta.gleba)}; não dá para comparar.` });
  } else {
    const igual = g(memorial.gleba) === g(planta.gleba);
    out.push({ id: 'gleba_planta', rotulo: 'Gleba × planta', status: igual ? 'ok' : 'erro', detalhe: igual ? `Gleba ${memorial.gleba} nos dois documentos.` : `NÃO CONFEREM: memorial é da gleba ${memorial.gleba}; planta é da gleba ${planta.gleba}.` });
  }
  // Área e perímetro declarados nos dois documentos: diferença grande indica arquivos de lotes diferentes.
  const dif = (a: number, b: number) => (Math.abs(a - b) / Math.max(a, b)) * 100;
  const par = (id: string, rotulo: string, a: number | undefined, b: number | undefined, unid: string): Check => {
    if (a == null || b == null) return { id, rotulo, status: 'sem_dado', detalhe: `Não foi possível ler ${a == null ? 'no memorial' : 'na planta'}; não dá para comparar.` };
    const d = dif(a, b);
    const fmt = (x: number) => x.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
    return { id, rotulo, status: d <= 2 ? 'ok' : d <= 10 ? 'atencao' : 'erro', detalhe: d <= 2 ? `Memorial ${fmt(a)} ${unid}; planta ${fmt(b)} ${unid}.` : `${d > 10 ? 'NÃO CONFEREM: ' : ''}memorial ${fmt(a)} ${unid}; planta ${fmt(b)} ${unid} (diferença ${d.toFixed(1)}%).` };
  };
  out.push(par('area_docs', 'Área memorial × planta', memorial.areaHa, planta.areaHa, 'ha'));
  out.push(par('perimetro_docs', 'Perímetro memorial × planta', memorial.perimetroM, planta.perimetroM, 'm'));
  return out;
}

export interface ResumoDocumentos {
  /** divergente: os documentos não combinam; inconclusivo: nada pôde ser comparado; ok: combinam. */
  situacao: 'ok' | 'divergente' | 'inconclusivo';
  titulo: string;
  motivos: string[];
  orientacao: string;
}

/** Resume a conferência de identificação em um veredito claro para o usuário. */
export function resumoDocumentos(checks: Check[]): ResumoDocumentos {
  const id = (k: string) => checks.find((c) => c.id === k);
  const lote = id('lote_planta'), gleba = id('gleba_planta'), area = id('area_docs'), per = id('perimetro_docs');
  const idErro = [lote, gleba].filter((c) => c?.status === 'erro') as Check[];
  // Área e perímetro só condenam juntos: um dos dois pode ser erro de OCR da planta.
  const medidasErro = area?.status === 'erro' && per?.status === 'erro';
  if (idErro.length || medidasErro) {
    const motivos = [...idErro, ...(medidasErro ? [area!, per!] : [])].map((c) => `${c.rotulo}: ${c.detalhe}`);
    return { situacao: 'divergente', titulo: 'O memorial e a planta parecem ser de lotes diferentes', motivos, orientacao: 'Envie novamente os dois arquivos do mesmo lote. Se eles estão certos e foi só erro de leitura, corrija os campos abaixo e marque a confirmação.' };
  }
  const oks = checks.filter((c) => c.status === 'ok').length;
  const sem = checks.filter((c) => c.status === 'sem_dado');
  if (oks === 0) {
    return { situacao: 'inconclusivo', titulo: 'Não foi possível conferir se a planta é do mesmo lote do memorial', motivos: sem.map((c) => `${c.rotulo}: ${c.detalhe}`), orientacao: 'Isso não quer dizer que estejam errados. Preencha lote e gleba abaixo e confira a planta visualmente antes de confirmar.' };
  }
  return { situacao: 'ok', titulo: 'Memorial e planta conferem', motivos: sem.map((c) => `${c.rotulo}: ${c.detalhe}`), orientacao: '' };
}
