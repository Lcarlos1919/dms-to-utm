// Conversão de datum horizontal para SIRGAS 2000 (oficial no Brasil desde 2005, IBGE R.PR 1/2005).
// Memoriais do INCRA de 1982-84 usam SAD69 (original, elipsoide UGGI-67); os mais antigos, Córrego Alegre (Hayford).
// Método: translação geocêntrica de 3 parâmetros (os oficiais do IBGE). Precisão esperada de 1 a 5 m: serve para
// ancorar o lote, mas NÃO substitui a conferência com a base fundiária (SIRGAS) quando ela existe.
import { GRS80, lonLatParaUtm, utmParaLonLat, type Elipsoide } from "./utm";

export type DatumOrigem = "SAD69" | "Córrego Alegre";

const PARAMS: Record<DatumOrigem, { elip: Elipsoide; dx: number; dy: number; dz: number }> = {
  // SAD69 -> SIRGAS 2000, IBGE R.PR 1/2005 (X_sirgas = X_sad69 + d)
  SAD69: { elip: { a: 6378160, f: 1 / 298.25 }, dx: -67.35, dy: 3.88, dz: -38.22 },
  // Córrego Alegre -> SIRGAS 2000, IBGE R.PR 1/2005
  "Córrego Alegre": { elip: { a: 6378388, f: 1 / 297 }, dx: -206.048, dy: 168.279, dz: -3.823 },
};

export const PRECISAO_DATUM_M = 5;
export const DATUM_PADRAO_ANTIGO: DatumOrigem = "SAD69";

const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;

function paraEcef(lon: number, lat: number, { a, f }: Elipsoide) {
  const e2 = f * (2 - f), p = rad(lat), l = rad(lon);
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  return [N * Math.cos(p) * Math.cos(l), N * Math.cos(p) * Math.sin(l), N * (1 - e2) * Math.sin(p)] as const;
}

function deEcef(x: number, y: number, z: number, { a, f }: Elipsoide) {
  const e2 = f * (2 - f), lon = Math.atan2(y, x), p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - e2));
  for (let i = 0; i < 8; i++) {
    const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    lat = Math.atan2(z + e2 * N * Math.sin(lat), p);
  }
  return { lon: deg(lon), lat: deg(lat) };
}

/** Lon/lat no datum de origem -> lon/lat SIRGAS 2000. */
export function lonLatParaSirgas(lon: number, lat: number, datum: DatumOrigem) {
  const q = PARAMS[datum];
  const [x, y, z] = paraEcef(lon, lat, q.elip);
  return deEcef(x + q.dx, y + q.dy, z + q.dz, GRS80);
}

/** UTM no datum de origem -> UTM SIRGAS 2000 (mesmo fuso). */
export function utmParaSirgas(E: number, N: number, fuso: number, hem: "S" | "N", datum: DatumOrigem) {
  const g = utmParaLonLat(E, N, fuso, hem, PARAMS[datum].elip);
  const s = lonLatParaSirgas(g.lon, g.lat, datum);
  return { ...lonLatParaUtm(s.lon, s.lat, fuso), lon: s.lon, lat: s.lat };
}

/** Deslocamento horizontal (m) que a conversão causa num ponto: mostra ao usuário o quanto o datum importa ali. */
export function deslocamentoDatum(E: number, N: number, fuso: number, hem: "S" | "N", datum: DatumOrigem) {
  const r = utmParaSirgas(E, N, fuso, hem, datum);
  return Math.hypot(r.E - E, r.N - N);
}
