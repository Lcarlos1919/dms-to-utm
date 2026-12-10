"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FolderTree } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/** Cliente e matrícula do projeto (plano Max): usados para organizar e buscar na lista. */
export function ProjetoPasta({ projectId, cliente, matricula }: { projectId: string; cliente: string; matricula: string }) {
  const router = useRouter()
  const [c, setC] = useState(cliente)
  const [m, setM] = useState(matricula)
  const [pendente, setPendente] = useState(false)
  const [msg, setMsg] = useState("")

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setPendente(true)
    setMsg("")
    try {
      const r = await fetch(`/api/projetos/${projectId}/pasta`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cliente: c, matricula: m }) })
      const corpo = (await r.json().catch(() => null)) as { erro?: { mensagem?: string } } | null
      setMsg(r.ok ? "Salvo." : corpo?.erro?.mensagem ?? "Não foi possível salvar.")
      if (r.ok) router.refresh()
    } catch {
      setMsg("Não foi possível salvar. Verifique sua conexão.")
    } finally {
      setPendente(false)
    }
  }

  return (
    <form onSubmit={salvar} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-medium"><FolderTree className="size-4 text-primary" aria-hidden="true" />Pasta</div>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-xs text-muted-foreground">
        Cliente
        <Input value={c} onChange={(e) => setC(e.target.value)} maxLength={120} placeholder="Ex.: Fazenda Boa Vista" />
      </label>
      <label className="flex min-w-40 flex-col gap-1 text-xs text-muted-foreground">
        Matrícula
        <Input value={m} onChange={(e) => setM(e.target.value)} maxLength={60} placeholder="Ex.: 12.345" />
      </label>
      <Button type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar"}</Button>
      {msg && <span role="status" className="text-xs text-muted-foreground">{msg}</span>}
    </form>
  )
}
