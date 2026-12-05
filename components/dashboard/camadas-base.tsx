"use client"

import { useRef, useState } from "react"
import { LayersControl, TileLayer } from "react-leaflet"
import {
  ATTR_ESRI, ATTR_GOOGLE, ATTR_OSM,
  TILE_ESRI, TILE_GOOGLE_HIBRIDO, TILE_GOOGLE_SATELITE, TILE_OSM,
} from "@/lib/map-tiles"

const ERROS_PARA_TROCAR = 4

/**
 * Camadas base do mapa. Padrão: Google Híbrido. Se os tiles do Google falharem repetidas vezes,
 * a camada padrão passa a ser o Esri (reserva). O usuário também escolhe pelo seletor.
 */
export function CamadasBase({ posicao = "topright" }: { posicao?: "topright" | "topleft" }) {
  const [reserva, setReserva] = useState(false)
  const erros = useRef(0)
  const aoFalhar = () => {
    erros.current += 1
    if (erros.current >= ERROS_PARA_TROCAR) setReserva(true)
  }

  return (
    <LayersControl key={reserva ? "reserva" : "google"} position={posicao}>
      <LayersControl.BaseLayer checked={!reserva} name="Satélite híbrido (Google)">
        <TileLayer url={TILE_GOOGLE_HIBRIDO} attribution={ATTR_GOOGLE} maxZoom={20} eventHandlers={{ tileerror: aoFalhar }} />
      </LayersControl.BaseLayer>
      <LayersControl.BaseLayer name="Satélite (Google)">
        <TileLayer url={TILE_GOOGLE_SATELITE} attribution={ATTR_GOOGLE} maxZoom={20} />
      </LayersControl.BaseLayer>
      <LayersControl.BaseLayer checked={reserva} name="Satélite (Esri)">
        <TileLayer url={TILE_ESRI} attribution={ATTR_ESRI} maxZoom={19} />
      </LayersControl.BaseLayer>
      <LayersControl.BaseLayer name="Mapa">
        <TileLayer url={TILE_OSM} attribution={ATTR_OSM} />
      </LayersControl.BaseLayer>
    </LayersControl>
  )
}
