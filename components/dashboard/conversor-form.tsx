"use client"

import { useState, type FormEvent } from "react"
import { AlertCircle, Download, Loader2, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const SAIDAS = [
  { v: "xlsx", l: "XLSX" }, { v: "dxf", l: "DXF" }, { v: "kml", l: "KML" },
  { v: "shp", l: "Shapefile (Max)" }, { v: "geojson", l: "GeoJSON (Max)" }, { v: "csv", l: "CSV (Max)" }, { v: "docx", l: "Memorial DOCX (Max)" },
]

export function ConversorForm() {
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [saida, setSaida] = useState("xlsx")
  const [fuso, setFuso] = useState("")
  const [hem, setHem] = useState("")
  const [estado, setEstado] = useState<"parado" | "convertendo">("parado")
  const [erro, setErro] = useState("")
  const [avisos, setAvisos] = useState("")

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!arquivo) return setErro("Escolha um arquivo para converter.")
    setErro(""); setAvisos(""); setEstado("convertendo")
    const f = new FormData()
    f.set("arquivo", arquivo); f.set("saida", saida)
    if (fuso) f.set("fuso", fuso)
    if (hem) f.set("hemisferio", hem)
    try {
      const r = await fetch("/api/conversor", { method: "POST", body: f })
      if (!r.ok) {
        const j = await r.json().catch(() => null)
        setErro(j?.erro?.mensagem ?? "Não foi possível converter este arquivo.")
        return
      }
      setAvisos(decodeURIComponent(r.headers.get("X-GeoMarkBR-Avisos") ?? ""))
      const nome = r.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "conversao"
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement("a")
      a.href = url; a.download = nome; a.click()
      URL.revokeObjectURL(url)
    } catch {
      setErro("Falha de conexão. Tente de novo.")
    } finally {
      setEstado("parado")
    }
  }

  return (
    <form onSubmit={enviar} className="max-w-2xl space-y-5 rounded-xl border border-border bg-card/60 p-6">
      <div className="flex items-center gap-2">
        <Badge variant="secondary">Beta</Badge>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" aria-hidden /> O arquivo é só lido como texto: nada é executado. Limite de 10 MB.</p>
      </div>
      <div className="space-y-2">
        <label htmlFor="arquivo" className="text-sm font-medium">Arquivo de entrada (KML, KMZ, GeoJSON, CSV ou DXF)</label>
        <Input id="arquivo" type="file" accept=".kml,.kmz,.geojson,.json,.csv,.txt,.dxf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
      </div>
      <div className="space-y-2">
        <label htmlFor="saida" className="text-sm font-medium">Converter para</label>
        <select id="saida" value={saida} onChange={(e) => setSaida(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
          {SAIDAS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
        </select>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Coordenadas em UTM (CSV ou DXF)</legend>
        <p className="text-xs text-muted-foreground">KML, KMZ e GeoJSON já vêm em graus e dispensam estes campos. Datum assumido: SIRGAS 2000.</p>
        <div className="flex gap-3">
          <Input aria-label="Fuso UTM" inputMode="numeric" placeholder="Fuso (ex.: 21)" value={fuso} onChange={(e) => setFuso(e.target.value)} className="max-w-40" />
          <select aria-label="Hemisfério" value={hem} onChange={(e) => setHem(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
            <option value="">Hemisfério</option><option value="S">Sul (S)</option><option value="N">Norte (N)</option>
          </select>
        </div>
      </fieldset>
      {erro && <p role="alert" className="flex items-start gap-2 text-sm text-destructive"><AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />{erro}</p>}
      {avisos && <p role="status" className="text-xs text-muted-foreground">{avisos}</p>}
      <Button type="submit" disabled={estado === "convertendo"}>
        {estado === "convertendo" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
        Converter e baixar
      </Button>
    </form>
  )
}
