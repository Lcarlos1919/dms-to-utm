"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FileDown, Map as MapIcon, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** Baixar o memorial PDF original (e a planta, se houver) e renomear o projeto. */
export function ProjectActions({ projectId, name, pdfHref, plantaHref }: { projectId: string; name: string; pdfHref?: string | null; plantaHref?: string | null }) {
  const router = useRouter()
  const [aberto, setAberto] = useState(false)
  const [valor, setValor] = useState(name)
  const [pendente, setPendente] = useState(false)
  const [erro, setErro] = useState("")

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    const novo = valor.replace(/\s+/g, " ").trim()
    if (!novo || novo.length > 120) return setErro("Informe um nome de 1 a 120 caracteres.")
    if (novo === name) return setAberto(false)
    setPendente(true)
    setErro("")
    try {
      const r = await fetch(`/api/projetos/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: novo }) })
      const corpo = (await r.json().catch(() => null)) as { erro?: { mensagem?: string } } | null
      if (!r.ok) return setErro(corpo?.erro?.mensagem ?? "Não foi possível renomear.")
      setAberto(false)
      router.refresh()
    } catch {
      setErro("Não foi possível renomear.")
    } finally {
      setPendente(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => { setValor(name); setErro(""); setAberto(true) }}>
        <Pencil aria-hidden="true" />
        Renomear
      </Button>
      {pdfHref && (
        <Button asChild variant="outline" size="sm">
          <a href={pdfHref} download><FileDown aria-hidden="true" />Memorial PDF</a>
        </Button>
      )}
      {plantaHref && (
        <Button asChild variant="outline" size="sm">
          <a href={plantaHref} download><MapIcon aria-hidden="true" />Planta</a>
        </Button>
      )}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <form onSubmit={salvar} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Renomear projeto</DialogTitle>
              <DialogDescription>O novo nome vale para a lista e para o nome dos arquivos exportados.</DialogDescription>
            </DialogHeader>
            <Input value={valor} onChange={(e) => setValor(e.target.value)} maxLength={120} autoFocus aria-label="Nome do projeto" aria-invalid={Boolean(erro)} />
            {erro && <p role="alert" className="text-sm text-red-400">{erro}</p>}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
              <Button type="submit" disabled={pendente} aria-busy={pendente}>{pendente ? "Salvando…" : "Salvar"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
