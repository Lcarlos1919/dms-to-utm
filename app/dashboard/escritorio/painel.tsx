"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Membro = { id: string; user_id: string; role: string; status: string; can_edit: boolean; can_export: boolean; can_laudo: boolean; can_delete: boolean; clients: string[] | null }
type Evento = { id: number; actor_id: string; action: string; created_at: string }
type Estado = { sala: { id: string; name: string } | null; dono?: boolean; membros?: Membro[]; eventos?: Evento[]; minhaSituacao?: string }

const FLAGS = [
  ["can_edit", "Editar"],
  ["can_export", "Exportar"],
  ["can_laudo", "Laudo"],
  ["can_delete", "Excluir"],
] as const

async function chamar(url: string, metodo: string, corpo?: unknown) {
  const r = await fetch(url, { method: metodo, headers: { "content-type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({}))
  return { ok: r.ok, j }
}

export function EscritorioPainel() {
  const [e, setE] = useState<Estado | null>(null)
  const [msg, setMsg] = useState("")
  const [nome, setNome] = useState("")
  const [codigo, setCodigo] = useState("")
  const [email, setEmail] = useState("")
  const [novo, setNovo] = useState("")

  const carregar = useCallback(async () => {
    const { ok, j } = await chamar("/api/escritorio", "GET")
    setE(ok ? j : { sala: null })
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  const acao = async (fn: () => Promise<{ ok: boolean; j: { erro?: { mensagem?: string } } }>) => {
    const { ok, j } = await fn()
    setMsg(ok ? "" : j.erro?.mensagem ?? "Não foi possível concluir.")
    await carregar()
  }

  if (!e) return <p className="text-sm text-muted-foreground">Carregando…</p>

  if (!e.sala)
    return (
      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-xl border p-4">
          <h2 className="font-medium">Criar sala</h2>
          <Input value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Nome do escritório" maxLength={80} />
          <Button disabled={!nome.trim()} onClick={() => acao(() => chamar("/api/escritorio", "POST", { nome }))}>Criar</Button>
        </section>
        <section className="space-y-3 rounded-xl border p-4">
          <h2 className="font-medium">Entrar com código</h2>
          <Input value={codigo} onChange={(ev) => setCodigo(ev.target.value)} placeholder="XXXX-XXXX-XXXX" maxLength={20} />
          <Button disabled={codigo.trim().length < 8} onClick={() => acao(() => chamar("/api/escritorio/entrar", "POST", { codigo }))}>Entrar</Button>
          <p className="text-xs text-muted-foreground">Convites por código entram após a aprovação do dono.</p>
        </section>
        {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
      </div>
    )

  if (e.minhaSituacao === "pending") return <p className="rounded-xl border p-4 text-sm">Aguardando o dono de “{e.sala.name}” aprovar a sua entrada.</p>

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-medium">{e.sala.name}</h2>
      {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
      {e.dono && (
        <section className="space-y-3 rounded-xl border p-4">
          <h3 className="font-medium">Convidar</h3>
          <div className="flex flex-wrap gap-2">
            <Input className="max-w-xs" value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="E-mail (opcional; sem e-mail gera código)" />
            {(["editor", "reader"] as const).map((papel) => (
              <Button key={papel} variant="outline" onClick={async () => {
                const { ok, j } = await chamar("/api/escritorio/convites", "POST", { papel, email: email.trim() || null })
                setNovo(ok ? j.codigo : "")
                setMsg(ok ? "" : j.erro?.mensagem ?? "Erro.")
              }}>{papel === "editor" ? "Convidar editor" : "Convidar leitor"}</Button>
            ))}
          </div>
          {novo && <p className="text-sm">Código (aparece só agora, vale 7 dias): <code className="font-mono text-base">{novo}</code></p>}
        </section>
      )}
      <section className="space-y-2 rounded-xl border p-4">
        <h3 className="font-medium">Pessoas</h3>
        {(e.membros ?? []).map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-3 border-t py-2 text-sm first:border-t-0">
            <span className="min-w-40 font-mono text-xs">{m.user_id.slice(0, 14)}… · {m.role}{m.status === "pending" ? " · pendente" : ""}</span>
            {e.dono && m.role !== "owner" && (
              <>
                {m.status === "pending" && <Button size="sm" onClick={() => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "PATCH", { aprovar: true }))}>Aprovar</Button>}
                {FLAGS.map(([k, rotulo]) => (
                  <label key={k} className="flex items-center gap-1">
                    <input type="checkbox" checked={m[k]} onChange={(ev) => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "PATCH", { [k]: ev.target.checked }))} />
                    {rotulo}
                  </label>
                ))}
                <Button size="sm" variant="outline" onClick={() => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "DELETE"))}>Remover</Button>
              </>
            )}
          </div>
        ))}
      </section>
      {e.dono && (
        <section className="space-y-2 rounded-xl border p-4">
          <h3 className="font-medium">Atividade</h3>
          <ul className="max-h-64 space-y-1 overflow-auto text-xs text-muted-foreground">
            {(e.eventos ?? []).map((v) => <li key={v.id}>{new Date(v.created_at).toLocaleString("pt-BR")} · {v.actor_id.slice(0, 10)}… · {v.action}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
