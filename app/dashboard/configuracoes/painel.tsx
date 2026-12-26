"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { useClerk } from "@clerk/nextjs"
import { useTheme } from "next-themes"
import { Download, KeyRound, Monitor, Moon, RotateCcw, Sun } from "lucide-react"
import { cn } from "@/lib/utils"

type Tema = "light" | "dark" | "system"
type Formato = "xlsx" | "dxf" | "kml"

const TEMAS: { id: Tema; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Claro", icon: Sun },
  { id: "dark", label: "Escuro", icon: Moon },
  { id: "system", label: "Sistema", icon: Monitor },
]
const FORMATOS: { id: Formato; label: string; hint: string }[] = [
  { id: "xlsx", label: "XLSX", hint: "Planilha com vértices e UTM" },
  { id: "dxf", label: "DXF", hint: "Desenho para AutoCAD" },
  { id: "kml", label: "KML", hint: "Google Earth" },
]

function Secao({ titulo, descricao, children }: { titulo: string; descricao: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold tracking-tight">{titulo}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Opcao({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={cn(
        "flex flex-1 items-center gap-2 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ativo ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-accent",
      )}
    >
      {children}
    </button>
  )
}

export function ConfiguracoesPainel({ inicial, email, nome, plano }: { inicial: { theme: Tema; formato_export: Formato }; email: string | null; nome: string | null; plano: string }) {
  const { setTheme } = useTheme()
  const { openUserProfile } = useClerk()
  const [tema, setTemaLocal] = useState<Tema>(inicial.theme)
  const [formato, setFormato] = useState<Formato>(inicial.formato_export)
  const [aviso, setAviso] = useState<string | null>(null)

  async function salvar(parcial: { theme?: Tema; formato_export?: Formato }) {
    setAviso(null)
    try {
      const r = await fetch("/api/configuracoes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parcial) })
      setAviso(r.ok ? "Preferência salva." : "Não foi possível salvar agora. Tente de novo.")
    } catch {
      setAviso("Sem conexão. Tente de novo.")
    }
  }

  function escolherTema(t: Tema) {
    setTemaLocal(t)
    setTheme(t)
    void salvar({ theme: t })
  }
  function escolherFormato(f: Formato) {
    setFormato(f)
    void salvar({ formato_export: f })
  }
  function restaurar() {
    setTemaLocal("dark")
    setTheme("dark")
    setFormato("xlsx")
    void salvar({ theme: "dark", formato_export: "xlsx" })
  }

  return (
    <div className="grid max-w-3xl gap-5">
      <Secao titulo="Aparência" descricao="Tema do app neste e nos seus outros aparelhos. Sistema segue o claro/escuro do seu dispositivo.">
        <div className="flex flex-col gap-2 sm:flex-row" role="group" aria-label="Tema">
          {TEMAS.map(({ id, label, icon: Icon }) => (
            <Opcao key={id} ativo={tema === id} onClick={() => escolherTema(id)}>
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Opcao>
          ))}
        </div>
      </Secao>

      <Secao titulo="Exportação" descricao="O formato preferido aparece em destaque na tela do projeto. Os demais continuam disponíveis.">
        <div className="flex flex-col gap-2 sm:flex-row" role="group" aria-label="Formato de exportação preferido">
          {FORMATOS.map((f) => (
            <Opcao key={f.id} ativo={formato === f.id} onClick={() => escolherFormato(f.id)}>
              <span>
                <span className="block font-medium text-foreground">{f.label}</span>
                <span className="block text-xs text-muted-foreground">{f.hint}</span>
              </span>
            </Opcao>
          ))}
        </div>
      </Secao>

      <Secao titulo="Segurança" descricao="Senha, e-mails, verificação em duas etapas e aparelhos conectados ficam no perfil seguro da sua conta.">
        <button
          type="button"
          onClick={() => openUserProfile()}
          className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          Alterar senha e segurança
        </button>
      </Secao>

      <Secao titulo="Conta e plano" descricao="Dados da sua conta e do plano atual.">
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-muted-foreground">Nome</dt><dd className="font-medium">{nome ?? "—"}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">E-mail</dt><dd className="truncate font-medium">{email ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">Plano</dt><dd className="font-medium">{plano}</dd></div>
        </dl>
        <Link href="/dashboard/planos" className="mt-4 inline-block text-sm text-primary underline-offset-4 hover:underline">Ver ou mudar de plano</Link>
      </Secao>

      <Secao titulo="Avançado" descricao="Seus dados e redefinição das preferências.">
        <div className="flex flex-wrap gap-2">
          <a href="/api/configuracoes/dados" download className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Download className="h-4 w-4" aria-hidden="true" />
            Baixar meus dados (JSON)
          </a>
          <button type="button" onClick={restaurar} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Restaurar preferências
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Para excluir a conta, fale com o suporte pelo chat do app.</p>
      </Secao>

      <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">{aviso}</p>
    </div>
  )
}
