// Links para abrir o projeto no GeoPortal da SEDAM/RO e no Google Earth.
// O GeoPortal lê ?camadas=<ids separados por vírgula>&centro=<lat,lon>&zoom=<n> (verificado em 09/12/2026
// no código do site). Os ids são UUIDs das camadas no banco do GeoPortal: se uma camada sair do ar, o
// site ignora o id e abre o resto. Não existe parâmetro para carregar o polígono do usuário (KML/DXF):
// o desenho do projeto continua vindo do arquivo KML baixado, aberto à parte.

export const GEOPORTAL_URL = "https://geoportal.sedam.ro.gov.br/"

export const CAMADAS_GEOPORTAL = {
  googleSatelite: "98b94bcf-547f-4a76-a176-b9bfa4b8ba15",
  googleHibrido: "44f7dc65-83bb-4416-a644-b43bebf8862a",
  siglo: "6b37ff99-a7af-4f9d-b83b-b05932a06dd3", // INCRA Fundiária SIGLO RO (Público)
  sigefPrivado: "6ffd27a9-25ad-448c-b91d-a7847477c299", // INCRA Imóveis Privados Certificados SIGEF RO
  sigefPublico: "f6783369-a02a-4820-9c54-43e682915774", // INCRA Imóveis Públicos Certificados SIGEF RO
} as const

export interface PontoGeo { lon: number; lat: number }
export interface Enquadramento { lat: number; lon: number; zoom: number; diagonalM: number }

/** Centro (meio da caixa), zoom que cabe a caixa e diagonal em metros. */
export function enquadrar(pontos: PontoGeo[]): Enquadramento | null {
  const validos = pontos.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat) && Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180)
  if (validos.length === 0) return null
  const lons = validos.map((p) => p.lon), lats = validos.map((p) => p.lat)
  const [x0, x1, y0, y1] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
  const lat = (y0 + y1) / 2, lon = (x0 + x1) / 2
  const mLat = (y1 - y0) * 111_320
  const mLon = (x1 - x0) * 111_320 * Math.cos((lat * Math.PI) / 180)
  const diagonalM = Math.hypot(mLat, mLon)
  // ~900 px de mapa: metros por pixel no zoom z = 156543 * cos(lat) / 2^z
  const lado = Math.max(mLat, mLon, 50)
  const zoom = Math.log2((156_543 * Math.cos((lat * Math.PI) / 180) * 900) / (lado * 1.4))
  return { lat, lon, zoom: Math.min(18, Math.max(8, Math.floor(zoom))), diagonalM }
}

export function urlGeoportal(e: Enquadramento, camadas: readonly string[]): string {
  const q = [
    camadas.length ? `camadas=${camadas.join(",")}` : "",
    `centro=${e.lat.toFixed(6)},${e.lon.toFixed(6)}`,
    `zoom=${e.zoom}`,
  ].filter(Boolean)
  return `${GEOPORTAL_URL}?${q.join("&")}`
}

/** Google Earth Web: câmera em @lat,lon,altitude a, distância d (inclinação 0: vista de cima). */
export function urlGoogleEarth(e: Enquadramento): string {
  const dist = Math.round(Math.max(e.diagonalM * 2.2, 400))
  return `https://earth.google.com/web/@${e.lat.toFixed(6)},${e.lon.toFixed(6)},0a,${dist}d,35y,0h,0t,0r`
}

// Verificado em 10/12/2026 no GeoPortal: o SIGLO desenha só contornos (transparente), então o satélite
// continua visível. As camadas SIGEF vêm do GeoServer com estilo padrão de preenchimento cinza OPACO
// (o link não consegue trocar o estilo), e cobrem o mosaico: parece "mapa cinza sem polígonos".
// O ícone de filtro e o "(-)" são normais: filtros só existem para usuário logado. Por isso a
// predefinição padrão usa só satélite + SIGLO; o SIGEF fica como opção avulsa, com aviso.
export const PREDEFINICOES_GEOPORTAL = [
  { id: "siglo", rotulo: "Satélite Google + SIGLO (recomendado)", camadas: [CAMADAS_GEOPORTAL.googleSatelite, CAMADAS_GEOPORTAL.siglo] },
  { id: "siglo-hibrido", rotulo: "Híbrido Google + SIGLO", camadas: [CAMADAS_GEOPORTAL.googleHibrido, CAMADAS_GEOPORTAL.siglo] },
  { id: "sigef", rotulo: "Satélite + SIGEF (cinza opaco cobre o satélite)", camadas: [CAMADAS_GEOPORTAL.googleSatelite, CAMADAS_GEOPORTAL.sigefPrivado, CAMADAS_GEOPORTAL.sigefPublico] },
] as const
