"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { GeoJSON, useMap, useMapEvents } from "react-leaflet"

import { rotuloFonte, type FonteBase } from "@/lib/geomark-core/base-uf"

const ZOOM_MINIMO = 13

type Feicao = { properties?: { id?: string } | null }
type Dados = { type: "FeatureCollection"; features: Feicao[]; truncado?: boolean; fonte?: FonteBase }

/** Linhas (contornos) dos lotes da base fundiária (SIGLO/SIGEF no Supabase) na área visível. Só contorno, sem preenchimento. */
export function BaseLinhas() {
  const map = useMap()
  const [ligado, setLigado] = useState(true)
  const [dados, setDados] = useState<Dados | null>(null)
  const [fonteAtual, setFonteAtual] = useState<FonteBase>("siglo")
  const [aviso, setAviso] = useState<string | null>(null)
  const [zoom, setZoom] = useState(map.getZoom())
  const ctrl = useRef<AbortController | null>(null)

  const carregar = useCallback(async () => {
    ctrl.current?.abort()
    if (!ligado || map.getZoom() < ZOOM_MINIMO) { setDados(null); setAviso(null); return }
    const c = new AbortController()
    ctrl.current = c
    const b = map.getBounds()
    const q = new URLSearchParams({ minLon: String(b.getWest()), minLat: String(b.getSouth()), maxLon: String(b.getEast()), maxLat: String(b.getNorth()) })
    try {
      const r = await fetch(`/api/base-fundiaria?${q}`, { signal: c.signal })
      if (!r.ok) { setDados(null); setAviso("Base indisponível."); return }
      const j = (await r.json()) as Dados
      setDados(j)
      if (j.fonte) setFonteAtual(j.fonte)
      setAviso(j.features.length === 0 ? j.fonte === "sigef" ? "Sem parcelas SIGEF nesta área." : "Sem lotes da base nesta área." : j.truncado ? "Muitos lotes: aproxime o mapa." : null)
    } catch (e) {
      if ((e as Error).name !== "AbortError") setAviso("Base indisponível.")
    }
  }, [ligado, map])

  useMapEvents({ moveend: () => { setZoom(map.getZoom()); void carregar() } })
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void carregar(); return () => ctrl.current?.abort() }, [carregar])

  return (
    <>
      <div className="leaflet-bottom leaflet-left" style={{ pointerEvents: "none" }}>
        <div className="leaflet-control mb-2 ml-2 rounded-md border border-border bg-card/95 px-2 py-1 text-xs shadow" style={{ pointerEvents: "auto" }}>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={ligado} onChange={(e) => setLigado(e.target.checked)} />
            {rotuloFonte(dados?.fonte ?? fonteAtual)}
          </label>
          {ligado && zoom < ZOOM_MINIMO && <p className="text-muted-foreground">Aproxime o mapa para ver.</p>}
          {ligado && zoom >= ZOOM_MINIMO && aviso && <p className="text-muted-foreground">{aviso}</p>}
        </div>
      </div>
      {ligado && dados && dados.features.length > 0 && (
        <GeoJSON
          key={dados.features.map((f) => f.properties?.id).join("|")}
          data={dados as unknown as GeoJSON.GeoJsonObject}
          interactive={false}
          style={{ color: "#facc15", weight: 1.5, fill: false, opacity: 0.9 }}
        />
      )}
    </>
  )
}
