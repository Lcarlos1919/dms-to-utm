"use client"

import { useMemo } from "react"
import { ExternalLink, Globe2 } from "lucide-react"
import { baixarExportacao } from "@/components/dashboard/export-button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { enquadrar, PREDEFINICOES_GEOPORTAL, urlGeoportal, urlGoogleEarth } from "@/lib/export/abrir-mapa"

interface PontoComLonLat { lon: number; lat: number }

export function AbrirNoMapa({
  projectId,
  vertices,
  disabled,
  kmlDisponivel,
  onError,
}: {
  projectId: string
  vertices: PontoComLonLat[]
  disabled?: boolean
  kmlDisponivel: boolean
  onError: (message: string | null) => void
}) {
  const quadro = useMemo(() => enquadrar(vertices), [vertices])
  const indisponivel = disabled || !quadro

  function abrirGeoportal(camadas: readonly string[]) {
    if (!quadro) return
    window.open(urlGeoportal(quadro, camadas), "_blank", "noopener")
  }

  // O Google Earth Web não carrega KML por link: abre no lote e baixa o KML para importar
  // (Projetos > Abrir > Importar arquivo KML). No Earth Pro (desktop), basta abrir o KML baixado.
  async function abrirEarth() {
    if (!quadro) return
    window.open(urlGoogleEarth(quadro), "_blank", "noopener")
    if (kmlDisponivel) await baixarExportacao(projectId, "kml", onError)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={indisponivel}
          title={indisponivel ? "Processe o memorial para abrir no mapa." : undefined}
          className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Globe2 className="h-4 w-4" aria-hidden="true" />
          Abrir no mapa
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} collisionPadding={16} className="z-[70] w-80 max-w-[calc(100vw-2rem)]">
        <DropdownMenuLabel>GeoPortal SEDAM/RO (já no seu lote)</DropdownMenuLabel>
        {PREDEFINICOES_GEOPORTAL.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => abrirGeoportal(p.camadas)}>
            <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
            {p.rotulo}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Google Earth</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void abrirEarth()}>
          <ExternalLink className="mr-2 h-4 w-4" aria-hidden="true" />
          {kmlDisponivel ? "Abrir no lote e baixar o KML" : "Abrir no lote (KML indisponível)"}
        </DropdownMenuItem>
        <p className="px-2 py-1.5 text-xs text-muted-foreground">
          O desenho do seu polígono vem do KML: no Earth, use Projetos &gt; Abrir &gt; Importar KML. O GeoPortal não importa arquivos por link.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
