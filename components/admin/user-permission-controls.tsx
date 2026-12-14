"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

type User = {
  user_id: string
  email: string | null
  plan: string
  plan_tier?: string | null
  plan_expires_at?: string | null
  role: string
  can_create_memorials: boolean
  can_delete_memorials: boolean
}

function textoValidade(iso?: string | null) {
  if (!iso) return "vitalício"
  const d = new Date(iso)
  if (d.getUTCFullYear() >= 2100) return "vitalício"
  const dias = Math.ceil((d.getTime() - Date.now()) / 86_400_000)
  return dias > 0 ? `até ${d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })} (${dias} d)` : "expirado"
}

export function UserPermissionControls({
  user,
  canManageUsers,
  canManagePlan,
}: {
  user: User
  canManageUsers: boolean
  canManagePlan: boolean
}) {
  const router = useRouter()
  const [value, setValue] = useState({
    plan: user.plan === "pro" ? (user.plan_tier === "max" ? "max" : "pro") : "free",
    create: user.can_create_memorials,
    remove: user.can_delete_memorials,
  })
  const [duracao, setDuracao] = useState("30")
  const [diasPersonalizados, setDiasPersonalizados] = useState("")
  const [pending, setPending] = useState(false)
  const [status, setStatus] = useState("")
  const [pendingSelect, setPendingSelect] = useState(user.plan === "pro" ? (user.plan_tier === "max" ? "max" : "pro") : "free")

  async function save(changes: Record<string, unknown>) {
    if (pending) return
    setPending(true)
    setStatus("Salvando…")

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: user.user_id, ...changes }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setStatus(result?.error ?? "Não foi possível salvar a alteração.")
        return false
      }
      setStatus("Alteração salva.")
      router.refresh()
      return true
    } catch {
      setStatus("Não foi possível salvar a alteração.")
      return false
    } finally {
      setPending(false)
    }
  }

  async function updatePermission(field: "create" | "remove", next: boolean) {
    const previous = value[field]
    setValue((current) => ({ ...current, [field]: next }))
    const saved = await save(field === "create" ? { canCreateMemorials: next } : { canDeleteMemorials: next })
    if (!saved) setValue((current) => ({ ...current, [field]: previous }))
  }

  async function updatePlan(next: string) {
    if (next === "pro" || next === "max") return // o Pro/Max só é aplicado com a duração escolhida, no botão "Aplicar"
    const previous = value.plan
    setValue((current) => ({ ...current, plan: next }))
    const saved = await save({ plan: next })
    if (!saved) setValue((current) => ({ ...current, plan: previous }))
  }

  async function concederPro() {
    let planDays: number | "vitalicio"
    if (duracao === "vitalicio") planDays = "vitalicio"
    else if (duracao === "custom") {
      const n = Number(diasPersonalizados)
      if (!Number.isInteger(n) || n < 1 || n > 3650) {
        setStatus("Informe de 1 a 3650 dias.")
        return
      }
      planDays = n
    } else planDays = Number(duracao)
    const saved = await save({ plan: "pro", tier: pendingSelect === "max" ? "max" : "pro", planDays })
    if (saved) setValue((current) => ({ ...current, plan: pendingSelect === "max" ? "max" : "pro" }))
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      {canManageUsers ? (
        <>
          <label className="flex items-center gap-2 text-muted-foreground">
            <input
              type="checkbox"
              checked={value.create}
              disabled={pending}
              onChange={(event) => void updatePermission("create", event.target.checked)}
            />
            criar
          </label>
          <label className="flex items-center gap-2 text-muted-foreground">
            <input
              type="checkbox"
              checked={value.remove}
              disabled={pending}
              onChange={(event) => void updatePermission("remove", event.target.checked)}
            />
            excluir
          </label>
        </>
      ) : (
        <span className="text-muted-foreground">Criação: {value.create ? "permitida" : "bloqueada"} · Exclusão: {value.remove ? "permitida" : "bloqueada"}</span>
      )}
      {canManagePlan ? (
        <>
          <select
            value={pendingSelect}
            disabled={pending}
            onChange={(event) => {
              setPendingSelect(event.target.value)
              void updatePlan(event.target.value)
            }}
            className="h-8 rounded-md border border-input bg-transparent px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
            aria-label={`Plano de ${user.email ?? user.user_id}`}
          >
            <option value="free">Grátis</option>
            <option value="pro">Pro</option>
            <option value="max">Max</option>
          </select>
          {(pendingSelect === "pro" || pendingSelect === "max") && (
            <>
              <select
                value={duracao}
                disabled={pending}
                onChange={(event) => setDuracao(event.target.value)}
                className="h-8 rounded-md border border-input bg-transparent px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                aria-label="Duração do plano"
              >
                <option value="30">30 dias</option>
                <option value="180">6 meses</option>
                <option value="365">1 ano</option>
                <option value="vitalicio">Vitalício</option>
                <option value="custom">Outro (dias)…</option>
              </select>
              {duracao === "custom" && (
                <input
                  type="number"
                  min={1}
                  max={3650}
                  inputMode="numeric"
                  value={diasPersonalizados}
                  disabled={pending}
                  onChange={(event) => setDiasPersonalizados(event.target.value)}
                  placeholder="dias"
                  aria-label="Número de dias do Pro"
                  className="w-20 h-8 rounded-md border border-input bg-transparent px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
                />
              )}
              <button
                type="button"
                disabled={pending}
                onClick={() => void concederPro()}
                className="h-8 rounded-md bg-primary px-3 font-medium transition-colors hover:bg-primary/90 text-primary-foreground disabled:opacity-50"
              >
                {value.plan === pendingSelect ? "Aplicar nova duração" : pendingSelect === "max" ? "Conceder Max" : "Conceder Pro"}
              </button>
            </>
          )}
          {value.plan !== "free" && <span className="text-muted-foreground">{textoValidade(user.plan_expires_at)}</span>}
        </>
      ) : (
        <span className="text-muted-foreground">Plano: {value.plan === "max" ? "Max" : value.plan === "pro" ? "Pro" : "Grátis"}</span>
      )}
      <span className="text-muted-foreground" aria-live="polite">{status}</span>
    </div>
  )
}
