"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Building2, Check, Clock, Copy, Crown, Eye, Link2, MailCheck, Pencil, Send, UserPlus, Users, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"

type Membro = { id: string; user_id: string; nome?: string; email?: string | null; role: string; status: string; can_edit: boolean; can_export: boolean; can_laudo: boolean; can_delete: boolean; clients: string[] | null }
type Evento = { id: number; actor_id: string; nome?: string; action: string; created_at: string }
type Convite = { id: string; email: string | null; papel: string; status: "pendente" | "aceito" | "recusado" | "expirado" | "revogado"; criado: string; quem: string | null }
const ROTULO_STATUS: Record<Convite["status"], string> = { pendente: "Pendente", aceito: "Aceito", recusado: "Recusado", expirado: "Expirado", revogado: "Revogado" }
type Estado = { assentos?: { total: number; ocupados: number; livres: number }; convites?: Convite[]; sala: { id: string; name: string } | null; dono?: boolean; eu?: { user_id: string }; membros?: Membro[]; eventos?: Evento[]; minhaSituacao?: string }
type Previa = { sala: string; convidadoPor: string; papel: "editor" | "reader"; permissoes: { editar: boolean; exportar: boolean; laudo: boolean; excluir: boolean }; entraDireto: boolean }

const FLAGS = [
  ["can_edit", "Editar"],
  ["can_export", "Exportar"],
  ["can_laudo", "Laudo"],
  ["can_delete", "Excluir"],
] as const

const PAPEL: Record<string, string> = { owner: "Dono", editor: "Editor", reader: "Leitor" }
const ACOES: Record<string, string> = {
  "sala.criada": "criou a sala",
  "convite.criado": "criou um convite",
  "convite.recusado": "recusou um convite",
  "membro.entrou": "entrou na sala",
  "membro.pediu_entrada": "pediu para entrar",
  "membro.aprovado": "aprovou uma entrada",
  "membro.permissoes": "mudou permissões de alguém",
  "membro.removido": "removeu uma pessoa (ou saiu da sala)",
  "convite.revogado": "revogou um convite",
  "projeto.view": "abriu um projeto",
  "projeto.edit": "editou um projeto",
  "projeto.export": "exportou um projeto",
  "projeto.laudo": "baixou um laudo",
  "projeto.delete": "excluiu um projeto",
}

async function chamar(url: string, metodo: string, corpo?: unknown) {
  const r = await fetch(url, { method: metodo, headers: { "content-type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({}))
  return { ok: r.ok, j }
}

const iniciais = (nome?: string) => (nome ?? "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"

function Secao({ icone: Icone, titulo, descricao, children }: { icone: typeof Users; titulo: string; descricao?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card/40 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icone className="size-4" aria-hidden="true" /></span>
        <div>
          <h3 className="font-medium leading-tight">{titulo}</h3>
          {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

export function EscritorioPainel({ conviteInicial = "" }: { conviteInicial?: string }) {
  const router = useRouter()
  const [e, setE] = useState<Estado | null>(null)
  const [msg, setMsg] = useState("")
  const [nome, setNome] = useState("")
  const [codigo, setCodigo] = useState("")
  const [email, setEmail] = useState("")
  const [novo, setNovo] = useState<{ codigo: string; link: string } | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [conviteErro, setConviteErro] = useState("")
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    const { ok, j } = await chamar("/api/escritorio", "GET")
    setE(ok ? j : { sala: null })
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  // Link de convite: mostra direto o cartão de aceitar ou recusar.
  useEffect(() => {
    if (!conviteInicial) return
    void chamar("/api/escritorio/convites/previa", "POST", { codigo: conviteInicial }).then(({ ok, j }) => {
      if (ok) setPrevia(j)
      else setConviteErro(j.erro?.mensagem ?? "Convite inválido ou expirado.")
    })
  }, [conviteInicial])

  const limparLink = () => router.replace("/dashboard/escritorio")

  const decidir = async (aceitar: boolean) => {
    setOcupado(true)
    const { ok, j } = await chamar(aceitar ? "/api/escritorio/entrar" : "/api/escritorio/convites/recusar", "POST", { codigo: conviteInicial })
    setOcupado(false)
    if (!ok) { setConviteErro(j.erro?.mensagem ?? "Não foi possível concluir."); setPrevia(null); return }
    setPrevia(null)
    setConviteErro("")
    limparLink()
    setMsg(aceitar ? "" : "Convite recusado.")
    await carregar()
  }

  const acao = async (fn: () => Promise<{ ok: boolean; j: { erro?: { mensagem?: string } } }>) => {
    const { ok, j } = await fn()
    setMsg(ok ? "" : j.erro?.mensagem ?? "Não foi possível concluir.")
    await carregar()
  }

  const convidar = async (papel: "editor" | "reader", emailAlvo?: string | null) => {
    const { ok, j } = await chamar("/api/escritorio/convites", "POST", { papel, email: (emailAlvo ?? email).trim() || null })
    if (!ok) { setNovo(null); setMsg(j.erro?.mensagem ?? "Erro."); return }
    setMsg("")
    setCopiado(false)
    setNovo({ codigo: j.codigo, link: `${window.location.origin}/dashboard/escritorio?convite=${encodeURIComponent(j.codigo)}` })
    await carregar()
  }

  const copiar = async (texto: string) => {
    await navigator.clipboard.writeText(texto).catch(() => undefined)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2000)
  }

  if (!e) return <p className="text-sm text-muted-foreground">Carregando…</p>

  const cartaoConvite = (previa || conviteErro) && (
    <section role="region" aria-label="Convite para o Escritório" className="space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-5 shadow-sm">
      {previa ? (
        <>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"><MailCheck className="size-5" aria-hidden="true" /></span>
            <div>
              <h2 className="text-lg font-medium leading-tight">{previa.convidadoPor} convidou você para “{previa.sala}”</h2>
              <p className="text-sm text-muted-foreground">
                Papel: <strong>{PAPEL[previa.papel]}</strong>.{" "}
                {previa.entraDireto ? "Ao aceitar, você entra na hora." : "Ao aceitar, o dono precisa aprovar a sua entrada."}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="secondary"><Eye /> Ver projetos</Badge>
            {previa.permissoes.editar && <Badge variant="secondary"><Pencil /> Editar</Badge>}
            {previa.permissoes.exportar && <Badge variant="secondary">Exportar</Badge>}
            {previa.permissoes.laudo && <Badge variant="secondary">Laudo</Badge>}
            {previa.permissoes.excluir && <Badge variant="secondary">Excluir</Badge>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={ocupado} onClick={() => decidir(true)}><Check /> Aceitar</Button>
            <Button disabled={ocupado} variant="outline" onClick={() => decidir(false)}><X /> Recusar</Button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p role="alert" className="text-sm text-destructive">{conviteErro}</p>
          <Button size="sm" variant="outline" onClick={() => { setConviteErro(""); limparLink() }}>Fechar</Button>
        </div>
      )}
    </section>
  )

  if (!e.sala)
    return (
      <div className="space-y-6">
        {cartaoConvite}
        <div className="grid gap-6 md:grid-cols-2">
          <Secao icone={Building2} titulo="Criar sala" descricao="Você vira o dono e decide o que cada pessoa pode fazer.">
            <Input value={nome} onChange={(ev) => setNome(ev.target.value)} placeholder="Nome do escritório" maxLength={80} />
            <Button disabled={!nome.trim()} onClick={() => acao(() => chamar("/api/escritorio", "POST", { nome }))}>Criar sala</Button>
          </Secao>
          <Secao icone={Link2} titulo="Entrar com código" descricao="Recebeu um código? Cole aqui. Se recebeu um link, basta abri-lo.">
            <Input value={codigo} onChange={(ev) => setCodigo(ev.target.value)} placeholder="XXXX-XXXX-XXXX" maxLength={20} />
            <Button disabled={codigo.trim().length < 8} onClick={() => acao(() => chamar("/api/escritorio/entrar", "POST", { codigo }))}>Entrar</Button>
            <p className="text-xs text-muted-foreground">Convites por código entram após a aprovação do dono.</p>
          </Secao>
        </div>
        {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
      </div>
    )

  if (e.minhaSituacao === "pending")
    return (
      <Secao icone={Clock} titulo={`Aguardando aprovação em “${e.sala.name}”`} descricao="O dono da sala precisa aprovar a sua entrada. Volte aqui depois." >
        <p className="text-sm text-muted-foreground">Nada a fazer por enquanto.</p>
      </Secao>
    )

  const membros = e.membros ?? []
  const pendentes = membros.filter((m) => m.status === "pending")

  return (
    <div className="space-y-6">
      {cartaoConvite}
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" aria-hidden="true" /></span>
        <div>
          <h2 className="text-xl font-semibold leading-tight">{e.sala.name}</h2>
          <p className="text-sm text-muted-foreground">{membros.filter((m) => m.status === "active").length} pessoa(s) ativa(s){pendentes.length ? ` · ${pendentes.length} aguardando aprovação` : ""}{e.assentos ? ` · ${e.assentos.ocupados} de ${e.assentos.total} assentos em uso` : ""}</p>
        </div>
        {e.dono ? <Badge className="ml-auto"><Crown /> Você é o dono</Badge> : (
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => { const meu = membros.find((m) => m.role !== "owner" && m.status === "active" && m.user_id === e.eu?.user_id); if (meu && window.confirm("Sair desta sala? Seus projetos compartilhados ficam com a sala.")) void acao(() => chamar(`/api/escritorio/membros/${meu.id}`, "DELETE")) }}>Sair da sala</Button>
        )}
      </div>
      {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}

      {e.dono && e.assentos && e.assentos.livres === 0 && (
        <p role="status" className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">Todos os {e.assentos.total} assentos estão em uso. Revogue um convite ou remova alguém para convidar outra pessoa.</p>
      )}

      {e.dono && (
        <Secao icone={UserPlus} titulo="Convidar" descricao="Gere um link para enviar. Quem abrir vê o convite e escolhe Aceitar ou Recusar.">
          <div className="flex flex-wrap gap-2">
            <Input className="max-w-sm" value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="E-mail da pessoa (opcional)" />
            <Button variant="outline" onClick={() => convidar("editor")}><Pencil /> Convidar editor</Button>
            <Button variant="outline" onClick={() => convidar("reader")}><Eye /> Convidar leitor</Button>
          </div>
          <p className="text-xs text-muted-foreground">Com e-mail, só essa pessoa consegue aceitar e entra na hora. Sem e-mail, qualquer um com o link pede entrada e você aprova.</p>
          {novo && (
            <div className="space-y-2 rounded-xl border border-dashed p-3 text-sm">
              <p className="font-medium">Link do convite (vale 7 dias e só aparece agora):</p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="max-w-full break-all rounded bg-muted px-2 py-1 font-mono text-xs">{novo.link}</code>
                <Button size="sm" onClick={() => copiar(novo.link)}>{copiado ? <Check /> : <Copy />} {copiado ? "Copiado" : "Copiar link"}</Button>
                <Button size="sm" variant="outline" asChild>
                  <a href={`https://wa.me/?text=${encodeURIComponent(`Convite para o Escritório "${e.sala.name}" no GeoMark: ${novo.link}`)}`} target="_blank" rel="noreferrer"><Send /> WhatsApp</a>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Ou envie só o código: <code className="font-mono">{novo.codigo}</code></p>
            </div>
          )}
        </Secao>
      )}

      {e.dono && (
        <Secao icone={MailCheck} titulo="Convites" descricao="Convites enviados e a situação de cada um. O código só aparece na criação; para reenviar, gere um novo.">
          {(e.convites ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum convite enviado ainda.</p>}
          <div className="divide-y">
            {(e.convites ?? []).map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <div className="min-w-48">
                  <p className="font-medium leading-tight">{c.email ?? "Por link (sem e-mail)"}</p>
                  <p className="text-xs text-muted-foreground">{PAPEL[c.papel] ?? c.papel} · {new Date(c.criado).toLocaleDateString("pt-BR")}{c.quem ? ` · ${c.quem}` : ""}</p>
                </div>
                <Badge variant={c.status === "pendente" ? "outline" : c.status === "aceito" ? "default" : "secondary"}>{ROTULO_STATUS[c.status]}</Badge>
                <div className="ml-auto flex gap-2">
                  {c.status === "pendente" && <Button size="sm" variant="outline" onClick={() => acao(() => chamar(`/api/escritorio/convites/${c.id}`, "DELETE"))}>Revogar</Button>}
                  {c.status !== "aceito" && c.status !== "pendente" && (
                    <Button size="sm" variant="outline" onClick={() => convidar(c.papel === "editor" ? "editor" : "reader", c.email ?? "")}><Link2 /> Gerar novo link</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Secao>
      )}

      <Secao icone={Users} titulo="Pessoas">
        <div className="divide-y">
          {membros.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <span className="grid size-9 place-items-center rounded-full bg-muted text-xs font-medium">{iniciais(m.nome)}</span>
              <div className="min-w-40">
                <p className="font-medium leading-tight">{m.nome ?? "Pessoa"}{m.email && <span className="text-xs font-normal text-muted-foreground"> · {m.email}</span>}</p>
                <div className="mt-0.5 flex gap-1.5">
                  <Badge variant={m.role === "owner" ? "default" : "secondary"}>{PAPEL[m.role] ?? m.role}</Badge>
                  {m.status === "pending" && <Badge variant="outline"><Clock /> Pendente</Badge>}
                </div>
              </div>
              {e.dono && m.role !== "owner" && (
                <div className="ml-auto flex flex-wrap items-center gap-4">
                  {m.status === "pending" && <Button size="sm" onClick={() => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "PATCH", { aprovar: true }))}><Check /> Aprovar</Button>}
                  {FLAGS.map(([k, rotulo]) => (
                    <label key={k} className="flex items-center gap-1.5 text-xs">
                      <Switch checked={m[k]} onCheckedChange={(v) => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "PATCH", { [k]: v }))} aria-label={`${rotulo}: ${m.nome ?? "pessoa"}`} />
                      {rotulo}
                    </label>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => acao(() => chamar(`/api/escritorio/membros/${m.id}`, "DELETE"))}>Remover</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Secao>

      {e.dono && (
        <Secao icone={Clock} titulo="Atividade">
          <ul className="max-h-64 space-y-1.5 overflow-auto text-sm">
            {(e.eventos ?? []).map((v) => (
              <li key={v.id} className="flex flex-wrap gap-x-2 text-muted-foreground">
                <time className="text-xs tabular-nums">{new Date(v.created_at).toLocaleString("pt-BR")}</time>
                <span><strong className="font-medium text-foreground">{v.nome ?? "Pessoa"}</strong> {ACOES[v.action] ?? v.action}</span>
              </li>
            ))}
          </ul>
        </Secao>
      )}
    </div>
  )
}
