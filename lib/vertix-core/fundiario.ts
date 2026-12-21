// Busca do lote em DUAS fontes e escolha da melhor:
//   "banco"     = tabela fundiario_lotes no Supabase (rápida, foto da base numa data)
//   "geoportal" = WFS da SEDAM ao vivo (sempre atual, pode estar fora do ar)
// Regra: se só uma responde, usa ela; se as duas respondem, vence a que casa melhor
// (lote, gleba, nome); em empate vence o geoportal (mais atual). Divergência vira aviso.
import { lonLatParaUtm } from './utm';

export const WFS_URL = 'https://geoportal.sedam.ro.gov.br/geoserver/ows';
export const WFS_CAMADA = 'incra:fundiaria_siglo_publico';

export interface Consulta { nomeGleba?: string; gleba?: string; lote: string; /** Área do memorial (ha): desempata lotes de mesmo número. */ areaHa?: number }
export type Anel = [number, number][]; // lon, lat (EPSG:4674)
export interface LoteBase {
  fonte: 'banco' | 'geoportal';
  feicaoId?: string;
  nomeGleba: string; gleba: string; lote: string; setor?: string; nomeSetor?: string;
  areaOficialHa?: number;
  aneis: Anel[];                 // anel externo de cada parte do polígono
  baseData?: string;             // só no banco
  confere: { nome: boolean; gleba: boolean; lote: boolean };
  /** Pontos extras do desempate por área (+3 casa, 0 sem dado, -2 muito diferente). */
  pontosArea?: number;
}
export interface Resultado { ok: boolean; erro?: string; lotes: LoteBase[] }
export interface Escolha {
  escolhido?: LoteBase;
  fonte?: 'banco' | 'geoportal';
  motivo: string;
  avisos: string[];
  alternativas: LoteBase[];      // outros candidatos da fonte vencedora, para o usuário conferir
  divergenciaM?: number;
}

// ---------- texto ----------
export function repararTexto(s: unknown): string {
  if (typeof s === 'number') return String(s);
  if (typeof s !== 'string') return '';
  if (!/[ÃÂ]/.test(s)) return s;
  if ([...s].some(c => c.charCodeAt(0) > 255)) return s;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from([...s].map(c => c.charCodeAt(0))));
  } catch { return s; }
}
export const normalizar = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const numeroInicial = (s: string) => /^\d+/.exec(s)?.[0];

/** O nome do memorial ("Gleba Rio Branco São Miguel") casa com o da base se contiver todas as palavras-chave dele. */
export function nomeCasa(nomeMemorial: string | undefined, nomeBase: string): boolean {
  if (!nomeMemorial?.trim()) return true;
  const alvo = normalizar(nomeBase);
  if (alvo.includes(normalizar(nomeMemorial))) return true;
  const palavras = normalizar(nomeMemorial).split(' ').filter(w => w.length >= 3 && w !== 'GLEBA');
  return palavras.length > 0 && palavras.every(w => alvo.includes(w));
}

/** "05" e "5" são a mesma gleba; "2A" e "02A" também. */
export const glebaIgual = (a: unknown, b: unknown) => normalizar(a).replace(/^0+(?=\d)/, '') === normalizar(b).replace(/^0+(?=\d)/, '');

function confere(q: Consulta, nome: string, gleba: string, lote: string) {
  const ql = normalizar(q.lote), l = normalizar(lote);
  return {
    nome: nomeCasa(q.nomeGleba, nome),
    gleba: !q.gleba || glebaIgual(gleba, q.gleba),
    lote: l === ql || (!!numeroInicial(ql) && numeroInicial(ql) === numeroInicial(l)),
  };
}
const pontosConfere = (c: LoteBase['confere']) => (c.lote ? 4 : 0) + (c.gleba ? 2 : 0) + (c.nome ? 1 : 0);
const pontos = (c: LoteBase['confere'], l?: { pontosArea?: number }) => pontosConfere(c) + (l?.pontosArea ?? 0);

/** Camada de desempate por área: lotes de mesmo número em glebas diferentes disputam a busca; a área do memorial separa. */
export function pontosPorArea(areaMemorialHa: number | undefined, areaBaseHa: number | undefined): number {
  if (!areaMemorialHa || !areaBaseHa) return 0;
  const dif = (Math.abs(areaMemorialHa - areaBaseHa) / areaMemorialHa) * 100;
  return dif <= 1.5 ? 3 : dif <= 10 ? 1 : -2;
}
/** Aplica o desempate por área e ordena os candidatos (mais pontos primeiro; estável). */
export function ordenarCandidatos(lotes: LoteBase[], q: Consulta): LoteBase[] {
  for (const l of lotes) l.pontosArea = pontosPorArea(q.areaHa, l.areaOficialHa);
  return lotes.map((l, i) => ({ l, i })).sort((a, b) => pontos(b.l.confere, b.l) - pontos(a.l.confere, a.l) || a.i - b.i).map((x) => x.l);
}

function aneisDeGeometria(g: { type: string; coordinates: any }): Anel[] {
  if (g.type === 'Polygon') return [g.coordinates[0]];
  if (g.type === 'MultiPolygon') return g.coordinates.map((p: any) => p[0]);
  return [];
}

// ---------- fonte 1: banco (Supabase, só no servidor, com a chave service_role) ----------
export type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: { message: string } | null }>;

export async function buscarNoBanco(rpc: Rpc, q: Consulta, limite = 10): Promise<Resultado> {
  // A função buscar_lote do banco exige um trecho do nome da gleba; sem ele não devolve nada.
  if (!q.nomeGleba?.trim()) return { ok: true, lotes: [] };
  try {
    const { data, error } = await rpc('buscar_lote', { p_nome: q.nomeGleba, p_gleba: q.gleba ?? null, p_lote: q.lote, p_limite: limite });
    if (error) return { ok: false, erro: error.message, lotes: [] };
    const lotes: LoteBase[] = [];
    for (const r of data ?? []) {
      const nome = repararTexto(r.nome_imovel), gleba = r.gleba ?? '', lote = r.lote ?? '';
      // Os "confere" do banco comparam o lote por texto inteiro ("139A-REM" ≠ "139");
      // aqui recalculamos com a mesma regra do GeoPortal (número inicial do lote).
      lotes.push({
        fonte: 'banco', feicaoId: r.source_id, nomeGleba: nome, gleba, lote,
        setor: r.setor ?? undefined, nomeSetor: repararTexto(r.nome_setor) || undefined,
        areaOficialHa: r.area_ha_oficial == null ? undefined : Number(r.area_ha_oficial),
        aneis: aneisDeGeometria(r.geom), baseData: r.base_date ?? undefined,
        confere: confere(q, nome, gleba, lote),
      });
    }
    return { ok: true, lotes: ordenarCandidatos(lotes, q) };
  } catch (e) { return { ok: false, erro: String(e), lotes: [] }; }
}

// ---------- fonte 2: GeoPortal ao vivo (WFS) ----------
const aspas = (s: string) => s.replace(/'/g, "''");

export function urlWfs(q: Consulta, max = 300): string {
  // O servidor só filtra por lote e gleba: o nome vem com acentos quebrados (PRINCÃ\x8dPIO),
  // então o nome é conferido aqui, depois de reparar o texto.
  const num = numeroInicial(normalizar(q.lote));
  const filtros = [`nome_do_lo LIKE '${aspas(num ?? normalizar(q.lote))}%'`];
  if (q.gleba) filtros.push(`gleba ILIKE '${aspas(q.gleba.trim())}'`);
  const p = new URLSearchParams({
    service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: WFS_CAMADA,
    outputFormat: 'application/json', srsName: 'EPSG:4674', count: String(max),
    propertyName: 'nome_do_lo,gleba,nome_do_im,setor,nome_setor,adequacao_,geom',
    cql_filter: filtros.join(' AND '),
  });
  return `${WFS_URL}?${p}`;
}

export async function buscarNoGeoportal(q: Consulta, opt: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<Resultado> {
  const f = opt.fetchImpl ?? fetch;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opt.timeoutMs ?? 8000);
  try {
    const r = await f(urlWfs(q), { signal: ctl.signal, headers: { Accept: 'application/json' } });
    const txt = await r.text();
    if (!r.ok) return { ok: false, erro: `HTTP ${r.status}: ${txt.slice(0, 200)}`, lotes: [] };
    let js: any;
    try { js = JSON.parse(txt); } catch { return { ok: false, erro: 'Resposta do geoportal não é JSON (provável erro do servidor).', lotes: [] }; }
    if (!Array.isArray(js.features)) return { ok: false, erro: 'Resposta do geoportal sem "features".', lotes: [] };
    const lotes: LoteBase[] = [];
    for (const ft of js.features) {
      const p = ft.properties ?? {};
      if (!ft.geometry) continue;
      const nome = repararTexto(p.nome_do_im), gleba = repararTexto(p.gleba), lote = repararTexto(p.nome_do_lo);
      const c = confere(q, nome, gleba, lote);
      if (!c.lote || !c.nome) continue; // o filtro do servidor foi largo de propósito
      lotes.push({
        fonte: 'geoportal', feicaoId: ft.id, nomeGleba: nome, gleba, lote,
        setor: repararTexto(p.setor) || undefined, nomeSetor: repararTexto(p.nome_setor) || undefined,
        areaOficialHa: p.adequacao_ == null ? undefined : Number(String(p.adequacao_).replace(',', '.')),
        aneis: aneisDeGeometria(ft.geometry), confere: c,
      });
    }
    return { ok: true, lotes: ordenarCandidatos(lotes, q) };
  } catch (e: any) {
    return { ok: false, erro: e?.name === 'AbortError' ? 'Geoportal demorou demais (tempo esgotado).' : String(e), lotes: [] };
  } finally { clearTimeout(timer); }
}

// ---------- comparação e escolha ----------
const fusoDe = (lon: number) => Math.floor((lon + 180) / 6) + 1;

/** Maior distância (m) entre um vértice de um anel e o vértice mais próximo do outro, nos dois sentidos. */
export function distanciaEntreAneis(a: Anel, b: Anel): number {
  if (!a?.length || !b?.length) return Infinity;
  const fuso = fusoDe(a[0][0]);
  const A = a.map(([lo, la]) => lonLatParaUtm(lo, la, fuso)), B = b.map(([lo, la]) => lonLatParaUtm(lo, la, fuso));
  const lado = (X: typeof A, Y: typeof A) => Math.max(...X.map(p => Math.min(...Y.map(q => Math.hypot(p.E - q.E, p.N - q.N)))));
  return Math.max(lado(A, B), lado(B, A));
}

export function escolherFonte(banco: Resultado, vivo: Resultado, preferencia: 'auto' | 'banco' | 'geoportal' = 'auto', toleranciaM = 1): Escolha {
  const avisos: string[] = [];
  const melhor = (r: Resultado) => r.lotes[0];
  const pronto = (l: LoteBase, motivo: string, r: Resultado, extra: Partial<Escolha> = {}): Escolha =>
    ({ escolhido: l, fonte: l.fonte, motivo, avisos, alternativas: r.lotes.slice(1), ...extra });

  if (!banco.ok) avisos.push(`Base no Supabase indisponível: ${banco.erro}`);
  if (!vivo.ok) avisos.push(`GeoPortal indisponível: ${vivo.erro}`);
  if (!banco.ok && !vivo.ok) return { motivo: 'Nenhuma fonte respondeu: usar caminho manual (coordenada digitada ou mapa).', avisos, alternativas: [] };

  // preferência fixada pelo administrador (só vale se aquela fonte achou o lote)
  if (preferencia === 'banco' && banco.ok && melhor(banco)) return pronto(melhor(banco), 'Preferência do administrador: base no Supabase.', banco);
  if (preferencia === 'geoportal' && vivo.ok && melhor(vivo)) return pronto(melhor(vivo), 'Preferência do administrador: GeoPortal.', vivo);

  const b = banco.ok ? melhor(banco) : undefined, v = vivo.ok ? melhor(vivo) : undefined;
  if (!b && !v) return { motivo: 'Lote não encontrado em nenhuma fonte.', avisos, alternativas: [] };
  if (b && !v) {
    if (vivo.ok) avisos.push('O GeoPortal respondeu, mas não encontrou este lote (pode ter sido alterado desde a data da base).');
    return pronto(b, vivo.ok ? 'Só a base no Supabase tem o lote.' : 'GeoPortal fora do ar: usada a base no Supabase.', banco);
  }
  if (v && !b) {
    if (banco.ok) avisos.push('A base no Supabase não tem este lote (pode estar desatualizada).');
    return pronto(v, banco.ok ? 'Só o GeoPortal tem o lote.' : 'Base no Supabase indisponível: usado o GeoPortal.', vivo);
  }
  // as duas têm
  const pb = pontos(b!.confere, b!), pv = pontos(v!.confere, v!);
  const d = Math.max(...b!.aneis.map(x => Math.min(...v!.aneis.map(y => distanciaEntreAneis(x, y)))));
  const divergenciaM = Number.isFinite(d) ? Math.round(d * 100) / 100 : undefined;
  if (divergenciaM !== undefined && divergenciaM > toleranciaM)
    avisos.push(`As duas fontes divergem em até ${divergenciaM} m na forma do lote (base de ${b!.baseData ?? 'data desconhecida'}): confira no mapa.`);
  if (pb !== pv) {
    const venceBanco = pb > pv;
    return pronto(venceBanco ? b! : v!, `As duas responderam; ${venceBanco ? 'a base no Supabase' : 'o GeoPortal'} casa melhor com lote/gleba/nome.`, venceBanco ? banco : vivo, { divergenciaM });
  }
  return pronto(v!, divergenciaM !== undefined && divergenciaM <= toleranciaM
    ? 'As duas fontes concordam; usado o GeoPortal (mais atual).'
    : 'Empate no casamento; usado o GeoPortal (mais atual).', vivo, { divergenciaM });
}

/** Faz tudo: consulta as duas fontes em paralelo e escolhe. */
export async function localizarLote(
  q: Consulta,
  deps: { rpc: Rpc; preferencia?: 'auto' | 'banco' | 'geoportal'; timeoutMs?: number; fetchImpl?: typeof fetch },
): Promise<{ banco: Resultado; geoportal: Resultado; escolha: Escolha }> {
  const [banco, geoportal] = await Promise.all([
    buscarNoBanco(deps.rpc, q),
    buscarNoGeoportal(q, { timeoutMs: deps.timeoutMs, fetchImpl: deps.fetchImpl }),
  ]);
  return { banco, geoportal, escolha: escolherFonte(banco, geoportal, deps.preferencia ?? 'auto') };
}

/** Anel externo do lote (lon/lat) -> UTM do fuso do memorial, no formato que buscarAncoras espera. */
export function aneilParaUtm(anel: Anel, fuso: number): [number, number][] {
  const pts = anel.map(([lo, la]) => { const u = lonLatParaUtm(lo, la, fuso); return [u.E, u.N] as [number, number]; });
  const [a, z] = [pts[0], pts[pts.length - 1]];
  return a[0] === z[0] && a[1] === z[1] ? pts.slice(0, -1) : pts;
}

// ---------- conferência do lote encontrado com o memorial ----------
export interface ConferenciaLoteBase { bloqueia: boolean; motivo?: string; avisos: string[] }

const descreve = (l: LoteBase) => `gleba ${l.gleba || '—'}${l.nomeGleba ? ` (${l.nomeGleba})` : ''}`;

/**
 * O lote achado na base é o mesmo do memorial? A busca é frouxa de propósito (o nome vem com acento quebrado), então o
 * mesmo número de lote existe em várias glebas. Sem gleba/nome no memorial, ou com gleba diferente, o GeoMarkBR NÃO escolhe
 * sozinho: bloqueia o encaixe automático e diz o que a base trouxe. Área muito diferente também bloqueia.
 */
export function conferirLoteComMemorial(q: Consulta, lote: LoteBase, areaMemorialHa?: number): ConferenciaLoteBase {
  const avisos: string[] = [];
  const achou = `A base traz o lote ${lote.lote} só em ${descreve(lote)}${lote.areaOficialHa ? `, ${lote.areaOficialHa.toLocaleString('pt-BR')} ha` : ''}.`;
  if (!q.gleba?.trim() && !q.nomeGleba?.trim()) {
    return { bloqueia: true, avisos, motivo: `O memorial não informa a gleba nem o nome da gleba, então não dá para saber qual lote ${q.lote} é o certo. ${achou} Informe a gleba e busque de novo.` };
  }
  if (q.gleba?.trim() && !glebaIgual(lote.gleba, q.gleba)) {
    return { bloqueia: true, avisos, motivo: `O memorial diz gleba ${q.gleba}${q.nomeGleba ? ` (${q.nomeGleba})` : ''}, mas ${achou.charAt(0).toLowerCase()}${achou.slice(1)} Pode ser outro lote de mesmo número: confira antes de usar.` };
  }
  if (!q.gleba?.trim() && q.nomeGleba?.trim() && !nomeCasa(q.nomeGleba, lote.nomeGleba)) {
    return { bloqueia: true, avisos, motivo: `O memorial diz "${q.nomeGleba}", mas ${achou.charAt(0).toLowerCase()}${achou.slice(1)} Confira antes de usar.` };
  }
  if (q.nomeGleba?.trim() && !nomeCasa(q.nomeGleba, lote.nomeGleba)) {
    avisos.push(`O nome da gleba no memorial ("${q.nomeGleba}") difere do da base ("${lote.nomeGleba}"), mas o número da gleba confere.`);
  }
  if (areaMemorialHa && lote.areaOficialHa) {
    const dif = (Math.abs(areaMemorialHa - lote.areaOficialHa) / areaMemorialHa) * 100;
    const txt = `Área do memorial ${areaMemorialHa.toLocaleString('pt-BR')} ha; na base ${lote.areaOficialHa.toLocaleString('pt-BR')} ha (diferença ${dif.toFixed(1).replace('.', ',')}%).`;
    if (dif > 10) return { bloqueia: true, avisos, motivo: `${txt} A diferença é grande demais: provavelmente não é o mesmo lote.` };
    if (dif > 1.5) avisos.push(`${txt} Confira no mapa.`);
  }
  return { bloqueia: false, avisos };
}

/** Descreve em palavras onde fica o ponto no lote: "canto sudoeste do lote". `anel` e `ponto` no mesmo CRS plano (UTM). */
export function descreverCanto(ponto: [number, number], anel: [number, number][]): string {
  if (!anel.length) return 'canto do lote';
  const cx = anel.reduce((a, p) => a + p[0], 0) / anel.length, cy = anel.reduce((a, p) => a + p[1], 0) / anel.length;
  const dx = ponto[0] - cx, dy = ponto[1] - cy;
  const ang = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360; // 0 = norte, 90 = leste
  const pontos = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
  const dir = pontos[Math.round(ang / 45) % 8];
  return `canto ${dir} do lote`;
}
