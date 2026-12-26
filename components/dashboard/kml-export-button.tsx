"use client"

import { useState } from "react"
import { Info, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { baixarExportacao, ExportButton } from "@/components/dashboard/export-button"

type Dados = { proprietario: string; municipio: string }

/**
 * Exportar KML com proprietário e município. Quando faltam, um card flutuante explica a regra
 * (esses campos só existem se o usuário informar ou se o memorial trouxer) e pergunta se quer preencher agora.
 */
export function KmlExportButton({
  projectId,
  dados,
  disabled,
  disabledReason,
  onError,
  parte,
}: {
  projectId: string
  dados: Dados
  disabled?: boolean
  disabledReason?: string
  onError: (message: string | null) => void
  parte?: number | "todas"
}) {
  const [atual, setAtual] = useState<Dados>(dados)
  const [etapa, setEtapa] = useState<"fechado" | "pergunta" | "form">("fechado")
  const [p, setP] = useState(dados.proprietario)
  const [m, setM] = useState(dados.municipio)
  const [pendente, setPendente] = useState(false)
  const [msg, setMsg] = useState("")
  const faltando = [!atual.proprietario && "proprietário", !atual.municipio && "município"].filter(Boolean) as string[]

  async function exportar() {
    setPendente(true)
    try {
      await baixarExportacao(projectId, "kml", onError, parte)
    } finally {
      setPendente(false)
    }
  }

  async function salvar(e: React.FormEvent, exportarDepois: boolean) {
    e.preventDefault()
    setPendente(true)
    setMsg("")
    try {
      const r = await fetch(`/api/projetos/${projectId}/imovel`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proprietario: p, municipio: m }),
      })
      const corpo = (await r.json().catch(() => null)) as { erro?: { mensagem?: string }; proprietario?: string; municipio?: string } | null
      if (!r.ok) {
        setMsg(corpo?.erro?.mensagem ?? "Não foi possível salvar.")
        return
      }
      setAtual({ proprietario: corpo?.proprietario ?? p, municipio: corpo?.municipio ?? m })
      setEtapa("fechado")
      if (exportarDepois) await baixarExportacao(projectId, "kml", onError, parte)
    } catch {
      setMsg("Não foi possível salvar. Verifique sua conexão.")
    } finally {
      setPendente(false)
    }
  }

  const botaoAcao = faltando.length > 0 && !disabled

  return (
    <span className="inline-flex items-center gap-1">
      {botaoAcao ? (
        <span className="inline-flex" title={undefined}>
          <button
            type="button"
            onClick={() => setEtapa("pergunta")}
            disabled={pendente}
            aria-label="Exportar KML"
            className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-accent disabled:opacity-50"
          >
            {pendente ? "Gerando..." : "Exportar KML"}
          </button>
        </span>
      ) : (
        <ExportButton parte={parte} projectId={projectId} format="kml" disabled={disabled} disabledReason={disabledReason} onError={onError} />
      )}
      {!disabled && (
        <button
          type="button"
          onClick={() => { setP(atual.proprietario); setM(atual.municipio); setMsg(""); setEtapa("form") }}
          aria-label="Editar proprietário e município do KML"
          title="Editar proprietário e município do KML"
          className="rounded-full border border-border p-2 text-muted-foreground hover:bg-accent"
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
      )}

      {etapa !== "fechado" && (
        <div
          role="dialog"
          aria-label="Dados do KML"
          className="fixed bottom-4 right-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-4 shadow-2xl"
        >
          <button type="button" onClick={() => setEtapa("fechado")} aria-label="Fechar" className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-accent">
            <X className="size-4" aria-hidden="true" />
          </button>
          {etapa === "pergunta" ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-2 pr-6 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <p>
                  O KML leva <strong>proprietário</strong> e <strong>município</strong> nas informações do polígono, mas o memorial nem sempre traz
                  esses dados de forma confiável, então o GeoMark não os inventa. Faltando: <strong>{faltando.join(" e ")}</strong>.
                  Quer preencher agora?
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={pendente} onClick={async () => { setEtapa("fechado"); await exportar() }}>
                  Não, exportar assim
                </Button>
                <Button type="button" onClick={() => { setP(atual.proprietario); setM(atual.municipio); setEtapa("form") }}>Sim, preencher</Button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => salvar(e, true)} className="flex flex-col gap-3">
              <p className="pr-6 text-sm font-medium">Dados do imóvel para o KML</p>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Proprietário
                <Input value={p} onChange={(e) => setP(e.target.value)} maxLength={120} placeholder="Nome do proprietário" />
              </label>
              <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                Município
                <Input value={m} onChange={(e) => setM(e.target.value)} maxLength={80} placeholder="Ex.: Guajará-Mirim/RO" />
              </label>
              <p className="text-xs text-muted-foreground">Não informe CPF ou CNPJ. Fica salvo no projeto.</p>
              {msg && <p role="alert" className="text-xs text-red-400">{msg}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={pendente} onClick={(e) => salvar(e as unknown as React.FormEvent, false)}>Só salvar</Button>
                <Button type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar e exportar"}</Button>
              </div>
            </form>
          )}
        </div>
      )}
    </span>
  )
}
