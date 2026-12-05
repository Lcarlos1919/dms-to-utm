// Camadas de mapa (Leaflet). A principal é o Google Híbrido (satélite + nomes), a mesma usada pelo Geoportal SEDAM.
// O Esri fica como reserva: o componente troca para ele se os tiles do Google falharem.
export const TILE_GOOGLE_HIBRIDO = "https://mt1.google.com/vt/lyrs=s,h&x={x}&y={y}&z={z}"
export const TILE_GOOGLE_SATELITE = "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
export const TILE_ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
export const TILE_OSM = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"

export const ATTR_GOOGLE = "Imagens &copy; Google"
export const ATTR_ESRI = "Imagens &copy; Esri"
export const ATTR_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
