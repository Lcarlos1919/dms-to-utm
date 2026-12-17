// Qual base fundiária serve cada lugar do mapa.
//   SIGLO (tabela fundiario_lotes no Supabase): só Rondônia, com número de lote e gleba.
//   SIGEF (WFS do Geoportal INCRA, camada geonode:sigef_geo): Brasil inteiro, consultado por caixa visível, sem número de lote.
export const SIGEF_WFS_URL = 'https://geonodeincra.serpro.gov.br/geoserver/ows';
export const SIGEF_NACIONAL_CAMADA = 'geonode:sigef_geo';

export type FonteBase = 'siglo' | 'sigef';
export interface Caixa { minLon: number; minLat: number; maxLon: number; maxLat: number }

// Caixa envolvente de Rondônia (IBGE, arredondada).
const RO: Caixa = { minLon: -66.81, minLat: -13.7, maxLon: -59.77, maxLat: -7.97 };

/** SIGLO se o centro da caixa está em Rondônia; fora dela, SIGEF nacional. */
export function fonteDaCaixa(c: Caixa): FonteBase {
  const lon = (c.minLon + c.maxLon) / 2, lat = (c.minLat + c.maxLat) / 2;
  return lon >= RO.minLon && lon <= RO.maxLon && lat >= RO.minLat && lat <= RO.maxLat ? 'siglo' : 'sigef';
}

export const rotuloFonte = (f: FonteBase) => (f === 'siglo' ? 'Linhas da base (SIGLO/SIGEF, RO)' : 'Linhas SIGEF (INCRA)');

export function urlSigefNacional(c: Caixa, max = 250): string {
  const p = new URLSearchParams({
    service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: SIGEF_NACIONAL_CAMADA,
    outputFormat: 'application/json', srsName: 'EPSG:4674', count: String(max + 1),
    propertyName: 'geometry,parcela_codigo,nome_area,codigo_imovel,uf_id,status',
    bbox: `${c.minLon},${c.minLat},${c.maxLon},${c.maxLat},EPSG:4326`,
  });
  return `${SIGEF_WFS_URL}?${p}`;
}

/** Chave de cache: caixa arredondada a ~1 km (0,01°), para vários usuários reaproveitarem a mesma consulta. */
export const chaveCaixa = (c: Caixa) =>
  [Math.floor(c.minLon * 100), Math.floor(c.minLat * 100), Math.ceil(c.maxLon * 100), Math.ceil(c.maxLat * 100)].join(',');
