"use client"

import { useState } from "react"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"

type ExportFormat = "pdf" | "planta" | "xlsx" | "dxf"

const labels: Record<ExportFormat, string> = {
  pdf: "PDF original (memorial)",
  planta: "planta",
  xlsx: "XLSX",
  dxf: "DXF",
}

export function AdminProjectDownloads({
  projectId,
  hasPdf,
  hasPlanta = false,
  canExport,
}: {
  projectId: string
  hasPdf: boolean
  hasPlanta?: boolean
  canExport: boolean
}) {
  const [pending, setPending] = useState<ExportFormat | null>(null)
  const [message, setMessage] = useState("")

  async function download(format: ExportFormat) {
    setPending(format)
    setMessage("")
    try {
      const response = await fetch("/api/admin/project-download", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, format }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok || typeof result?.url !== "string") {
        setMessage(result?.error ?? "Não foi possível preparar o download.")
        return
      }
      window.location.assign(result.url)
    } catch {
      setMessage("Não foi possível preparar o download.")
    } finally {
      setPending(null)
    }
  }

  const formats: ExportFormat[] = hasPlanta ? ["pdf", "planta", "xlsx", "dxf"] : ["pdf", "xlsx", "dxf"]

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card/60 p-5" aria-label="Downloads do projeto">
      <div>
        <h2 className="font-medium text-foreground">Arquivos do projeto</h2>
        <p className="mt-1 text-sm text-muted-foreground">Os links de download expiram após 60 segundos.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {formats.map((format) => {
          const unavailable = format === "pdf" ? !hasPdf : format === "planta" ? !hasPlanta : !canExport
          const reason = format === "pdf" ? "O PDF original não está disponível." : "Processe o projeto antes de exportar."
          return (
            <span key={format} title={unavailable ? reason : undefined}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={unavailable || pending !== null}
                aria-busy={pending === format}
                onClick={() => void download(format)}
              >
                <Download data-icon="inline-start" aria-hidden="true" />
                {pending === format ? "Preparando…" : `Baixar ${labels[format]}`}
              </Button>
            </span>
          )
        })}
      </div>
      <p className="min-h-5 text-sm text-destructive" role="status" aria-live="polite">{message}</p>
    </section>
  )
}
