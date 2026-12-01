"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useConfirm } from "@/components/ui/confirm-dialog"

type PendingAction = "credits" | "usage" | "suspension" | null

export function UserAccountActions({
  userId,
  initialSuspended,
  initialBonusCredits,
  canManageUsers,
  canManageUsage,
}: {
  userId: string
  initialSuspended: boolean
  initialBonusCredits: number
  canManageUsers: boolean
  canManageUsage: boolean
}) {
  const router = useRouter()
  const [suspended, setSuspended] = useState(initialSuspended)
  const [bonusCredits, setBonusCredits] = useState(initialBonusCredits)
  const [amount, setAmount] = useState("1")
  const [pending, setPending] = useState<PendingAction>(null)
  const [message, setMessage] = useState("")
  const { confirm, dialog } = useConfirm()

  async function addCredits() {
    const parsedAmount = Number(amount)
    if (!Number.isInteger(parsedAmount) || parsedAmount < 1 || parsedAmount > 1000) {
      setMessage("Informe um valor inteiro entre 1 e 1.000.")
      return
    }

    setPending("credits")
    setMessage("")
    try {
      const response = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId, amount: parsedAmount }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setMessage(result?.error ?? "Não foi possível adicionar créditos.")
        return
      }
      setBonusCredits(Number(result.bonusCredits ?? bonusCredits + parsedAmount))
      setAmount("1")
      setMessage("Créditos bônus adicionados.")
      router.refresh()
    } catch {
      setMessage("Não foi possível adicionar créditos.")
    } finally {
      setPending(null)
    }
  }

  async function runUserAction(action: "reset_usage" | "suspend" | "reactivate") {
    const confirmation = action === "reset_usage"
      ? { title: "Zerar o uso do mês?", description: "O uso de memoriais deste mês será zerado para este usuário.", confirmLabel: "Zerar uso", destructive: false }
      : action === "suspend"
        ? { title: "Suspender esta conta?", description: "O usuário perderá as sessões ativas e não poderá entrar até ser reativado.", confirmLabel: "Suspender", destructive: true }
        : { title: "Reativar esta conta?", description: "O usuário poderá entrar novamente.", confirmLabel: "Reativar", destructive: false }

    if (!(await confirm(confirmation))) return

    const pendingAction = action === "reset_usage" ? "usage" : "suspension"
    setPending(pendingAction)
    setMessage("")
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, userId }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) {
        setMessage(result?.error ?? "Não foi possível concluir a ação.")
        return
      }
      if (action !== "reset_usage") setSuspended(Boolean(result.suspended))
      setMessage(action === "reset_usage" ? "Uso do mês zerado." : result.suspended ? "Conta suspensa." : "Conta reativada.")
      router.refresh()
    } catch {
      setMessage("Não foi possível concluir a ação.")
    } finally {
      setPending(null)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card/60 p-5" aria-label="Ações da conta">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-medium text-foreground">Conta e uso</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Créditos bônus: <span className="text-foreground">{bonusCredits}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            Estado: <span className="text-foreground">{suspended ? "Suspensa" : "Ativa"}</span>
          </p>
        </div>
        {canManageUsers && (
          <Button
            type="button"
            size="sm"
            variant={suspended ? "secondary" : "destructive"}
            disabled={pending !== null}
            onClick={() => void runUserAction(suspended ? "reactivate" : "suspend")}
          >
            {pending === "suspension" ? "Salvando…" : suspended ? "Reativar conta" : "Suspender conta"}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        {canManageUsers && (
          <div className="flex items-end gap-2">
            <label className="flex flex-col gap-1 text-xs text-muted-foreground">
              Créditos a adicionar
              <Input
                type="number"
                min={1}
                max={1000}
                step={1}
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                disabled={pending !== null}
                className="w-36"
                aria-label="Quantidade de créditos bônus"
              />
            </label>
            <Button type="button" size="sm" variant="outline" disabled={pending !== null} onClick={() => void addCredits()}>
              {pending === "credits" ? "Adicionando…" : "Adicionar créditos"}
            </Button>
          </div>
        )}
        {canManageUsage && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending !== null}
            onClick={() => void runUserAction("reset_usage")}
          >
            {pending === "usage" ? "Zerando…" : "Zerar uso do mês"}
          </Button>
        )}
      </div>
      <p className="min-h-5 text-sm text-muted-foreground" role="status" aria-live="polite">{message}</p>
      {dialog}
    </section>
  )
}
