import { coordenadasUtmDoTexto } from "./prosa-utm";
import { utmParaGeograficas } from "./utm";
import { REGIOES } from "../vertix-core/regioes";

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
  // 1) estado citado no texto (RO, MT, PA têm fuso comum cadastrado); 2) o fuso de maior peso entre os candidatos.
  const norm = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  for (const r of Object.values(REGIOES)) {
    const nome = r.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    if (new RegExp(`\\b(?:ESTADO\\s+D[OAE]\\s+)?${nome}\\b`).test(norm) && candidatos.includes(r.fusoComum)) {
      return { fuso: r.fusoComum, candidatos };
    }
  }
  const peso: Record<number, number> = { 18: 1, 19: 2, 20: 4, 21: 5, 22: 8, 23: 7, 24: 4, 25: 1 };
  const fuso = [...candidatos].sort((a, b) => (peso[b] ?? 0) - (peso[a] ?? 0))[0]!;
  return { fuso, candidatos };
}
