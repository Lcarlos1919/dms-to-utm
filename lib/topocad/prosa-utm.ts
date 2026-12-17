import type { EntradaVertice } from "./motor";
import { utmParaGeograficas } from "./utm";

/**
 * Memorial em texto corrido com coordenadas UTM planas em cada vértice, sem tabela:
 * "no vértice Pt0, de coordenadas N 7979122.96 m e E 572408.20 m" (Curvelo-MG),
 * "até o vértice 2 , de coordenadas N 7806629.94 m e E 800789.27 m" (Caratinga-MG),
 * "marco M-308, de coordenada N = 9.732.602,40m e E = 821.193,75m" (Diário Oficial).
 * Cada "Inicia-se a descrição" abre um perímetro novo. Os vértices são convertidos para
 * lon/lat (SIRGAS 2000) com o fuso já detectado; sem fuso devolve lista vazia.
 */

const NUM = String.raw`\d[\d.,]*`;
const PADRAO = new RegExp(
  String.raw`(?:v[eé]rtice|marco|ponto)\s+([A-Za-z0-9][A-Za-z0-9_.\-]*?)\s*,?\s*(?:de\s+)?coordenadas?(?:\s+planas?)?(?:\s+UTM)?\s*:?\s*N\s*[=:]?\s*(${NUM}?)\s*m?\s*(?:,|e)?\s*E\s*[=:]?\s*(${NUM}?)\s*m`,
  "gi",
);

/** "9.732.416,60" (BR) ou "7806629.94" (ponto decimal) → número. */
export function numeroUtm(txt: string): number {
  let t = txt.replace(/[.,]+$/, "");
  const temPonto = t.includes(".");
  const temVirgula = t.includes(",");
  if (temPonto && temVirgula) {
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (temVirgula) {
    t = /^\d{1,3}(,\d{3}){2,}$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  return Number(t);
}

export interface ParteUtm {
  codigo: string;
  este: number;
  norte: number;
}

export function coordenadasUtmDoTexto(texto: string): ParteUtm[][] {
  const t = texto.replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ");
  const inicios = [...t.matchAll(/inicia-se\s+a\s+descri[cç][aã]o/gi)].map((m) => m.index!);
  const cortes = inicios.length > 0 ? inicios : [0];
  const partes: ParteUtm[][] = [];
  cortes.forEach((ini, i) => {
    const fim = cortes[i + 1] ?? t.length;
    const trecho = t.slice(i === 0 && inicios.length > 0 ? ini : ini, fim);
    const lista: ParteUtm[] = [];
    for (const m of trecho.matchAll(PADRAO)) {
      const norte = numeroUtm(m[2]!);
      const este = numeroUtm(m[3]!);
      if (!Number.isFinite(norte) || !Number.isFinite(este)) continue;
      lista.push({ codigo: m[1]!.replace(/[.,]+$/, ""), este, norte });
    }
    // fechamento repete o vértice inicial: não duplica
    const ult = lista[lista.length - 1];
    const prim = lista[0];
    if (lista.length > 3 && ult && prim && ult.este === prim.este && ult.norte === prim.norte) lista.pop();
    // mesmo código repetido com coordenadas iguais (referência cruzada): mantém o primeiro
    const vistos = new Set<string>();
    const unicos = lista.filter((v) => {
      const k = `${v.codigo}|${v.este}|${v.norte}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });
    if (unicos.length >= 3) partes.push(unicos);
  });
  return partes;
}

export function verticesDeProsaUtm(
  texto: string,
  fuso: number | undefined,
  hemisferio: "S" | "N" | undefined,
  partesPreparadas?: ParteUtm[][],
): (EntradaVertice & { vante: string })[] {
  if (!fuso) return [];
  const partes = partesPreparadas ?? coordenadasUtmDoTexto(texto);
  if (partes.length === 0) return [];
  const multiplas = partes.length > 1;
  const saida: (EntradaVertice & { vante: string })[] = [];
  try {
    partes.forEach((parte, pi) => {
      const hem = hemisferio ?? (parte[0]!.norte > 1_000_000 ? "S" : "N");
      const cod = (v: ParteUtm) => (multiplas ? `P${pi + 1}-${v.codigo}` : v.codigo);
      parte.forEach((v, i) => {
        const { lon, lat } = utmParaGeograficas(v.este, v.norte, fuso, hem);
        saida.push({ codigo: cod(v), lon, lat, vante: cod(parte[(i + 1) % parte.length]!) });
      });
    });
  } catch {
    return [];
  }
  return saida;
}
