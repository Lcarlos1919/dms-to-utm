import { coordenadasUtmDoTexto } from "./prosa-utm";
import { utmParaGeograficas } from "./utm";
import { EXTENSAO_UF, REGIOES, type UfBrasil } from "../vertix-core/regioes";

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
  // 1) estado citado no texto (RO, MT, PA têm fuso comum cadastrado)
  const norm = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  for (const r of Object.values(REGIOES)) {
    const nome = r.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    if (new RegExp(`\\b(?:ESTADO\\s+D[OAE]\\s+)?${nome}\\b`).test(norm) && candidatos.includes(r.fusoComum)) {
      return { fuso: r.fusoComum, candidatos };
    }
  }
  // 2) correlação UF citada × posição: qualquer UF do Brasil (por nome ou "Cidade-UF"); só valem os fusos que põem o
  //    primeiro vértice dentro da extensão em longitude da UF mais citada. Entre vários, litoral no texto => o mais a leste.
  const semAc = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const mencoes: [UfBrasil, number][] = (Object.keys(EXTENSAO_UF) as UfBrasil[]).map((uf) => {
    const nome = semAc(EXTENSAO_UF[uf].nome);
    const porNome = (norm.match(new RegExp(`\\b${nome}\\b`, "g")) ?? []).length;
    const porSigla = (norm.match(new RegExp(`[A-Z]{3,}\\s*[-/]\\s*${uf}\\b`, "g")) ?? []).length;
    return [uf, porNome + porSigla] as [UfBrasil, number];
  }).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
  for (const [uf] of mencoes) {
    const e = EXTENSAO_UF[uf];
    const dentro = candidatos.filter((f) => {
      try {
        const { lon } = utmParaGeograficas(v.este, v.norte, f, "S");
        return lon >= e.lonMin - 0.15 && lon <= e.lonMax + 0.15;
      } catch {
        return false;
      }
    });
    if (dentro.length === 0) continue;
    const litoral = /LINHA DE COSTA|LITORAL|OCEANO|ATLANTICO|PRAIA/.test(norm);
    const fuso = litoral ? Math.max(...dentro) : [...dentro].sort((a, b) => Math.abs(6 * a - 183 - (e.lonMin + e.lonMax) / 2) - Math.abs(6 * b - 183 - (e.lonMin + e.lonMax) / 2))[0]!;
    return { fuso, candidatos: dentro };
  }
  const peso: Record<number, number> = { 18: 1, 19: 2, 20: 4, 21: 5, 22: 8, 23: 7, 24: 4, 25: 1 };
  const fuso = [...candidatos].sort((a, b) => (peso[b] ?? 0) - (peso[a] ?? 0))[0]!;
  return { fuso, candidatos };
}
