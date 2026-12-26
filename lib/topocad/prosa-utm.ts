import type { EntradaVertice } from "./motor";
import { utmParaGeograficas } from "./utm";
import { removerMobiliarioDePagina } from "./texto";
import { utmParaSirgas, type DatumOrigem } from "../geomark-core/datum";

/**
 * Memorial em texto corrido com coordenadas UTM planas em cada vértice, sem tabela:
 * "no vértice Pt0, de coordenadas N 7979122.96 m e E 572408.20 m" (Curvelo-MG),
 * "até o vértice 2 , de coordenadas N 7806629.94 m e E 800789.27 m" (Caratinga-MG),
 * "marco M-308, de coordenada N = 9.732.602,40m e E = 821.193,75m" (Diário Oficial).
 * Cada "Inicia-se a descrição" abre um perímetro novo. Os vértices são convertidos para
 * lon/lat (SIRGAS 2000) com o fuso já detectado; sem fuso devolve lista vazia.
 */

const NUM = String.raw`\d[\d.,]*`;
// Valor de coordenada UTM: 5+ caracteres (nunca "2"), com no máximo um número de página solto (1-3 dígitos) antes, que cai entre "E" e o valor na quebra de página.
const VAL = String.raw`(?:\d{1,3}\s+)?(\d[\d.,]{4,})`;
// Identificador do marco: "M-308", "Pt0", "Pt 1432", "MC-001", "2", "“14”". Sem inventar: palavras comuns ("de", "inicial") não valem.
const ID_MARCO = String.raw`[A-Za-z]{1,4}[ \t]?[-.]?[ \t]?\d{1,5}[A-Za-z]?(?:-\d+)?|\d{1,5}[A-Za-z]?|[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9]+`;
const RE_ID = new RegExp(
  String.raw`(?:v[eé]rtice|marco|ponto)\s+(?:denominado\s+)?[“"”'‘’′]?(${ID_MARCO})[“"”'‘’′]?\s*(?:\([^()]{0,40}\)\s*)?[,;(]?\s*(?:(?:de|com)\s+)?(?:coordenadas?|\(?\s*[NE]\s*[=:]?\s*\d)`,
  "gi",
);
// Sem a palavra "vértice": "até o Pt 1568, de coordenadas N ..." (só rótulo letras+número).
const RE_ID_SOLTO = new RegExp(String.raw`(?<![A-Za-z0-9])([A-Za-z]{1,4}[ \t]?[-.]?[ \t]?\d{1,5}[A-Za-z]?)\s*[,;]?\s*(?:de\s+)?coordenadas?`, "gi");
// Par de coordenadas, em qualquer ordem ("m." com ponto depois da unidade vale: "N 9.850.759,549 m. e E 782.544,936 m."): "N 7979122.96 m e E 572408.20 m", "E = 236.057,9699 e N = 7.489.009,1357", "(N=8.170.914,665;E=685.172,398)".
const PAR = new RegExp(
  String.raw`(?<![A-Za-z])(?:N\s*[=:]?\s*${VAL}\s*m?\.?\s*[,;]?\s*(?:e\s*)?E\s*[=:]?\s*${VAL}|E\s*[=:]?\s*${VAL}\s*m?\.?\s*[,;]?\s*(?:e\s*)?N\s*[=:]?\s*${VAL})`,
  "gi",
);
const INICIO_PARTE = /inicia-se\s+a\s+descri[cç][aã]o|inicia(?:-se)?\s+no\s+v[eé]rtice|tem\s+(?:como\s+|o\s+)?ponto\s+inicial/gi;

/** "9.732.416,60" (BR) ou "7806629.94" (ponto decimal) → número. */
export function numeroUtm(txt: string): number {
  // Ponto/vírgula sobrando por erro de digitação ou OCR ("7.480.306,.0150"): vale a vírgula decimal.
  let t = txt.replace(/[.,]+$/, "").replace(/,\.(?=\d)/g, ",").replace(/\.,(?=\d)/g, ",");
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

/**
 * Formato de milhar válido: depois do primeiro grupo, cada grupo de milhar tem exatamente 3 dígitos ("7.487.427,39" sim;
 * "7.487.42,7390" não: dígito perdido no original ou no OCR). Número malformado não entra: um vértice a milhares de
 * metros do lugar é pior que um vértice ausente, que a sequência dos marcos acusa.
 */
export function formatoUtmValido(txt: string): boolean {
  const t = txt.replace(/[.,]+$/, "").replace(/,\.(?=\d)/g, ",").replace(/\.,(?=\d)/g, ",");
  const ehBr = /^\d{1,3}(\.\d{3})*(,\d+)?$/.test(t);
  const ehPontoDecimal = /^\d+(\.\d+)?$/.test(t) && !/^\d{1,3}(\.\d{3}){2,}$/.test(t);
  const ehVirgulaDecimal = /^\d+,\d+$/.test(t);
  const ehMilharVirgula = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t);
  return ehBr || ehPontoDecimal || ehVirgulaDecimal || ehMilharVirgula;
}

export interface ParteUtm {
  codigo: string;
  este: number;
  norte: number;
}

export function coordenadasUtmDoTexto(texto: string): ParteUtm[][] {
  const t = removerMobiliarioDePagina(texto).replace(/[‐‑‒–—]/g, "-").replace(/\s+/g, " ");
  const inicios = [...t.matchAll(INICIO_PARTE)].map((m) => m.index!);
  const cortes = inicios.length > 0 ? inicios : [0];
  const partes: ParteUtm[][] = [];
  cortes.forEach((ini, i) => {
    const fim = cortes[i + 1] ?? t.length;
    const trecho = t.slice(ini, fim);
    const lista: ParteUtm[] = [];
    let fimAnterior = 0;
    for (const m of trecho.matchAll(PAR)) {
      if (!formatoUtmValido((m[1] ?? m[4])!) || !formatoUtmValido((m[2] ?? m[3])!)) continue;
      const norte = numeroUtm((m[1] ?? m[4])!);
      const este = numeroUtm((m[2] ?? m[3])!);
      // Correlação valor × faixa UTM: E fora de 100–900 km ou N fora de 0–10.000 km não é coordenada (número de página, área...).
      if (este < 100000 || este > 900000 || norte < 0 || norte > 10_000_000) continue;
      const posIni = m.index!;
      const ant = trecho.slice(Math.max(fimAnterior, posIni - 220), posIni + 4);
      fimAnterior = posIni + m[0].length;
      if (!Number.isFinite(norte) || !Number.isFinite(este)) continue;
      // Correlação texto × coordenada: o rótulo do marco é o último "vértice/marco/ponto X" antes do par; sem rótulo, ordem de leitura.
      let codigo: string | undefined;
      let melhor = -1;
      for (const re of [RE_ID, RE_ID_SOLTO]) {
        for (const r of ant.matchAll(re)) {
          if (r.index! >= melhor) { melhor = r.index!; codigo = r[1]!.replace(/\s+/g, "").replace(/[.,]+$/, ""); }
        }
      }
      if (!codigo) codigo = `P${lista.length + 1}`;
      lista.push({ codigo, este, norte });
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
  datumOrigem?: DatumOrigem,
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
        const { lon, lat } = datumOrigem ? utmParaSirgas(v.este, v.norte, fuso, hem, datumOrigem) : utmParaGeograficas(v.este, v.norte, fuso, hem);
        saida.push({ codigo: cod(v), lon, lat, vante: cod(parte[(i + 1) % parte.length]!) });
      });
    });
  } catch {
    return [];
  }
  return saida;
}
