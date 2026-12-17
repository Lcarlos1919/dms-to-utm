import type { ParteUtm } from "./prosa-utm";

/**
 * Camada de correlação (memorial em prosa com coordenadas UTM planas): cruza três pontos de referência do próprio texto.
 *  1) a coordenada de cada marco;
 *  2) a distância e o azimute plano escritos entre marcos consecutivos ("12,71 m e azimute plano 270°40’13” até o marco M-248");
 *  3) a sequência numérica dos marcos (M-247, M-248...).
 * Cada lado confere se distância e azimute batem com as coordenadas dos seus dois marcos. Um marco que destoa dos dois lados
 * vizinhos, mas cuja posição pelo lado anterior e pelo seguinte concorda entre si, é um dígito mal lido: a coordenada é
 * corrigida pelos lados (e o reparo vai no relatório). Nada é corrigido sem essa dupla confirmação.
 */

export interface Lado { dist: number; az: number }
export interface Divergencia { de: string; para: string; distEscrita: number; distCalculada: number; azEscrito: number; azCalculado: number }
export interface Reparo { codigo: string; antes: { este: number; norte: number }; depois: { este: number; norte: number } }
export interface RelatorioCorrelacao {
  lados: number;
  conferem: number;
  divergentes: Divergencia[];
  reparos: Reparo[];
  /** Números de marco que faltam na sequência (ex.: M-310 entre M-309 e M-311). */
  lacunas: string[];
}

const TOL_DIST = 0.05; // m (distâncias escritas com 2 casas)
const TOL_AZ = 30; // segundos de arco; em lados curtos vale o arredondamento de 2 casas das coordenadas (0,03 m / distância)

const num = (t: string) => Number(t.replace(/\./g, "").replace(",", "."));

/** Lados escritos no texto, indexados pelo código do marco de chegada. */
export function ladosDoTexto(texto: string): Map<string, Lado> {
  const t = texto.replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ");
  const re = /(\d[\d.]*,\d+)\s*m\s+e\s+azimute\s+plano\s+(\d{1,3})\s*[°º˚]\s*(\d{1,2})\s*['’′´]\s*(\d{1,2}(?:,\d+)?)\s*(?:''|["”″’']{1,2})?\s*(?:,\s*)?at[ée]\s+(?:o\s+|a\s+)?(?:marco|v[eé]rtice|ponto)\s+([A-Za-z0-9][A-Za-z0-9_.\-]*?)(?=[\s,;.]|$)/gi;
  const mapa = new Map<string, Lado>();
  for (const m of t.matchAll(re)) {
    const dist = num(m[1]!);
    const az = Number(m[2]) + Number(m[3]) / 60 + Number(m[4]!.replace(",", ".")) / 3600;
    if (az < 360 && !mapa.has(m[5]!)) mapa.set(m[5]!, { dist, az });
  }
  return mapa;
}

const rad = Math.PI / 180;
function passo(a: ParteUtm, lado: Lado) {
  return { este: a.este + lado.dist * Math.sin(lado.az * rad), norte: a.norte + lado.dist * Math.cos(lado.az * rad) };
}
function medir(a: { este: number; norte: number }, b: { este: number; norte: number }) {
  const dE = b.este - a.este, dN = b.norte - a.norte;
  return { dist: Math.hypot(dE, dN), az: ((Math.atan2(dE, dN) / rad) + 360) % 360 };
}
const dAz = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) * 3600;

export function correlacionarUtm(texto: string, partes: ParteUtm[][]): { partes: ParteUtm[][]; relatorio: RelatorioCorrelacao } {
  const lados = ladosDoTexto(texto);
  const rel: RelatorioCorrelacao = { lados: 0, conferem: 0, divergentes: [], reparos: [], lacunas: [] };
  const saida = partes.map((p) => p.map((v) => ({ ...v })));
  for (const parte of saida) {
    const bate = (i: number) => {
      const lado = lados.get(parte[i + 1]?.codigo ?? "");
      if (!lado) return null;
      const m = medir(parte[i]!, parte[i + 1]!);
      return Math.abs(m.dist - lado.dist) <= Math.max(TOL_DIST, lado.dist * 0.0005) && dAz(m.az, lado.az) <= Math.max(TOL_AZ, (0.03 / Math.max(lado.dist, 0.01)) * 206265);
    };
    // reparo: marco i incoerente com os dois lados, mas anterior+lado de entrada ≈ próximo−lado de saída
    for (let i = 1; i < parte.length - 1; i++) {
      const entrada = lados.get(parte[i]!.codigo), saidaL = lados.get(parte[i + 1]!.codigo);
      if (!entrada || !saidaL || bate(i - 1) !== false || bate(i) !== false) continue;
      const doAnterior = passo(parte[i - 1]!, entrada);
      const doProximo = { este: parte[i + 1]!.este - saidaL.dist * Math.sin(saidaL.az * rad), norte: parte[i + 1]!.norte - saidaL.dist * Math.cos(saidaL.az * rad) };
      if (Math.hypot(doAnterior.este - doProximo.este, doAnterior.norte - doProximo.norte) <= 0.1) {
        const antes = { este: parte[i]!.este, norte: parte[i]!.norte };
        const depois = { este: Math.round(((doAnterior.este + doProximo.este) / 2) * 100) / 100, norte: Math.round(((doAnterior.norte + doProximo.norte) / 2) * 100) / 100 };
        rel.reparos.push({ codigo: parte[i]!.codigo, antes, depois });
        parte[i]!.este = depois.este;
        parte[i]!.norte = depois.norte;
      }
    }
    for (let i = 0; i < parte.length - 1; i++) {
      const lado = lados.get(parte[i + 1]!.codigo);
      if (!lado) continue;
      rel.lados++;
      const ok = bate(i);
      if (ok) rel.conferem++;
      else {
        const m = medir(parte[i]!, parte[i + 1]!);
        rel.divergentes.push({ de: parte[i]!.codigo, para: parte[i + 1]!.codigo, distEscrita: lado.dist, distCalculada: Math.round(m.dist * 100) / 100, azEscrito: lado.az, azCalculado: m.az });
      }
    }
    // sequência numérica dos marcos
    for (let i = 0; i < parte.length - 1; i++) {
      const a = /^(.*?)(\d+)$/.exec(parte[i]!.codigo), b = /^(.*?)(\d+)$/.exec(parte[i + 1]!.codigo);
      if (!a || !b || a[1] !== b[1]) continue;
      const na = Number(a[2]), nb = Number(b[2]);
      if (nb > na + 1 && nb - na <= 20) for (let k = na + 1; k < nb; k++) rel.lacunas.push(`${a[1]}${k}`);
    }
  }
  return { partes: saida, relatorio: rel };
}

/** Totais declarados no cabeçalho/rodapé do memorial (área e perímetro), quando escritos. */
export function totaisDeclarados(texto: string): { areaHa?: number; perimetroM?: number } {
  const t = texto.replace(/\s+/g, " ");
  const out: { areaHa?: number; perimetroM?: number } = {};
  const a = /[áa]rea\s*(?:total\s*)?(?:\(\s*(ha|m²|m2)\s*\))?\s*(?:de|:|=)?\s*(\d[\d.]*(?:,\d+)?)\s*(ha|hectares?|m²|m2)?/i.exec(t);
  if (a) {
    const un = (a[1] ?? a[3] ?? "").toLowerCase();
    const v = num(a[2]!);
    if (Number.isFinite(v) && un) out.areaHa = /^ha|^hect/.test(un) ? v : v / 10000;
  }
  const p = /per[íi]metro\s*(?:total\s*)?(?:\(\s*m\s*\))?\s*(?:de|:|=)?\s*(\d[\d.]*(?:,\d+)?)\s*m(?![²2³\w])/i.exec(t);
  if (p) { const v = num(p[1]!); if (Number.isFinite(v)) out.perimetroM = v; }
  // Rótulos juntos e valores depois ("Área: Perímetro: 448.123.507,856 m²/ 448,124 km²/ 44.812,351 ha 248.433,858 m").
  const junto = /[áa]rea\s*:\s*per[íi]metro\s*:\s*[\d.,]+\s*m[²2]\s*\/\s*[\d.,]+\s*km[²2]\s*\/\s*(\d[\d.]*(?:,\d+)?)\s*ha\s+(\d[\d.]*(?:,\d+)?)\s*m(?![²2³\w])/i.exec(t);
  if (junto) { out.areaHa = num(junto[1]!); out.perimetroM = num(junto[2]!); }
  return out;
}

/**
 * Correlação com os totais: área e perímetro declarados x os calculados pelas coordenadas (só com polígono fechado).
 * Devolve mensagens de divergência acima de 1% (ou 0,5% no perímetro); vazio quando batem ou não há o que comparar.
 */
export function conferirTotais(texto: string, calc: { areaHa: number; perimetroM: number; fechado: boolean }): string[] {
  if (!calc.fechado) return [];
  const d = totaisDeclarados(texto);
  const msgs: string[] = [];
  if (d.areaHa && Math.abs(calc.areaHa - d.areaHa) / d.areaHa > 0.01) {
    msgs.push(`área declarada ${d.areaHa.toFixed(4).replace(".", ",")} ha x calculada ${calc.areaHa.toFixed(4).replace(".", ",")} ha`);
  }
  if (d.perimetroM && Math.abs(calc.perimetroM - d.perimetroM) / d.perimetroM > 0.005) {
    msgs.push(`perímetro declarado ${d.perimetroM.toFixed(2).replace(".", ",")} m x calculado ${calc.perimetroM.toFixed(2).replace(".", ",")} m`);
  }
  return msgs;
}
