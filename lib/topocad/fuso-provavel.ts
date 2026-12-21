import { coordenadasUtmDoTexto } from "./prosa-utm";
import { utmParaGeograficas } from "./utm";
import { EXTENSAO_UF } from "../geomark-core/regioes";
import { ufsCitadas } from "../geomark-core/municipios";
import { CAIXA_UF } from "../geomark-core/correlacao";

/**
 * Memorial só com coordenadas UTM planas e sem fuso escrito (comum em Diário Oficial): o fuso não está no documento.
 * Testa cada fuso do Sul (18 a 25) e fica com os que põem o primeiro vértice dentro do Brasil; entre vários, o do meio
 * (nunca em silêncio: quem chama avisa o usuário para conferir).
 */
export function fusoProvavelUtm(texto: string): { fuso: number; candidatos: number[] } | null {
  const v = coordenadasUtmDoTexto(texto)[0]?.[0];
  if (!v) return null;
  const candidatos: number[] = [];
  for (let f = 18; f <= 25; f++) {
    try {
      const { lon, lat } = utmParaGeograficas(v.este, v.norte, f, "S");
      if (lon >= -74 && lon <= -34 && lat >= -34 && lat <= 5.5) candidatos.push(f);
    } catch {
      /* fuso inviável para estas coordenadas */
    }
  }
  if (candidatos.length === 0) return null;
  // 1) correlação UF citada (estado, "Cidade-UF" ou município do IBGE) × posição: só valem os fusos que põem o primeiro vértice
  //    dentro da extensão da UF mais citada (longitude e latitude). Entre vários, litoral no texto => o mais a leste.
  const norm2 = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  for (const { uf } of ufsCitadas(texto)) {
    const e = EXTENSAO_UF[uf];
    const caixa = CAIXA_UF[uf];
    const dentro = candidatos.filter((f) => {
      try {
        const { lon, lat } = utmParaGeograficas(v.este, v.norte, f, "S");
        const latOk = !caixa || (lat >= caixa[2] - 0.15 && lat <= caixa[3] + 0.15);
        return latOk && lon >= e.lonMin - 0.15 && lon <= e.lonMax + 0.15;
      } catch {
        return false;
      }
    });
    if (dentro.length === 0) continue;
    const litoral = /LINHA DE COSTA|LITORAL|OCEANO|ATLANTICO|PRAIA/.test(norm2);
    const meio = (e.lonMin + e.lonMax) / 2;
    const fuso = litoral ? Math.max(...dentro) : [...dentro].sort((a, b) => Math.abs(6 * a - 183 - meio) - Math.abs(6 * b - 183 - meio))[0]!;
    return { fuso, candidatos: dentro };
  }
  const peso: Record<number, number> = { 18: 1, 19: 2, 20: 4, 21: 5, 22: 8, 23: 7, 24: 4, 25: 1 };
  const fuso = [...candidatos].sort((a, b) => (peso[b] ?? 0) - (peso[a] ?? 0))[0]!;
  return { fuso, candidatos };
}
