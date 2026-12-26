"use client"

import { useState } from "react"
import { Download, Loader2 } from "lucide-react"

type ExportFormat = "xlsx" | "dxf" | "kml" | "laudo" | "geojson" | "csv" | "shp" | "docx"

function fileNameFrom(disposition: string | null, fallback: string) {
  const match = disposition?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)
  return match ? decodeURIComponent(match[1]) : fallback
}

/** Baixa o arquivo exportado do projeto. Devolve true se o download começou. */
export async function baixarExportacao(
  projectId: string,
  format: ExportFormat,
  onError: (message: string | null) => void,
  parte?: number | "todas",
): Promise<boolean> {
  onError(null)
  try {
    const response = await fetch(`/api/projetos/${projectId}/exportar?formato=${format}${parte ? `&parte=${parte}` : ""}`)
    if (!response.ok) {
      const body = await response.json().catch(() => null)
      onError(body?.erro?.mensagem ?? "Não foi possível exportar o arquivo.")
      return false
    }
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = fileNameFrom(response.headers.get("Content-Disposition"), `projeto.${parte === "todas" || format === "shp" ? "zip" : format === "laudo" ? "pdf" : format}`)
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    return true
  } catch {
    onError("Não foi possível exportar o arquivo. Verifique sua conexão.")
    return false
  }
}

export function ExportButton({
  projectId,
  format,
  disabled,
  disabledReason,
  onError,
  parte,
  destaque,
}: {
  projectId: string
  format: ExportFormat
  disabled?: boolean
  disabledReason?: string
  onError: (message: string | null) => void
  /** Memorial com várias partes: número da parte ou "todas" (ZIP). */
  parte?: number | "todas"
  /** Formato preferido do usuário (Configurações): botão em destaque. */
  destaque?: boolean
}) {
  const [isLoading, setIsLoading] = useState(false)
  const label = format === "laudo" ? "Laudo PDF" : format === "docx" ? "Memorial DOCX" : format === "shp" ? "Shapefile" : format === "geojson" ? "GeoJSON" : `Exportar ${format.toUpperCase()}`
  const sufixo = parte === "todas" ? " (todas, ZIP)" : parte ? ` (parte ${parte})` : ""
  const title = disabled ? disabledReason ?? "Processe o memorial antes de exportar." : undefined

  async function download() {
    setIsLoading(true)
    try {
      await baixarExportacao(projectId, format, onError, parte)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <span className="inline-flex" title={title}>
      <button
        type="button"
        onClick={download}
        disabled={disabled || isLoading}
        aria-label={`${label}${sufixo}`}
        className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${destaque ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "border-border text-muted-foreground hover:bg-accent"}`}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <Download className="h-4 w-4" aria-hidden="true" />
        )}
        {isLoading ? "Gerando..." : label}
      </button>
    </span>
  )
}
