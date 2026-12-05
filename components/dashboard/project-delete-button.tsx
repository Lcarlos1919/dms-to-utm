"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useConfirm } from "@/components/ui/confirm-dialog"

/** Exclui o projeto do usuário. `compacto` mostra só o ícone (lista); senão, botão com texto. */
export function ProjectDeleteButton({
  projectId,
  projectName,
  compacto = false,
  redirectTo,
}: {
  projectId: string
  projectName: string
  compacto?: boolean
  redirectTo?: string
}) {
  const router = useRouter()
  const { confirm, dialog } = useConfirm()
  const [pending, setPending] = useState(false)
  const [erro, setErro] = useState("")

  async function excluir() {
    if (!(await confirm({ title: `Excluir “${projectName}”?`, description: "O projeto e os arquivos enviados serão removidos. Essa ação não pode ser desfeita.", confirmLabel: "Excluir", destructive: true }))) return
    setPending(true)
    setErro("")
    try {
      const resposta = await fetch(`/api/projetos/${projectId}`, { method: "DELETE" })
      const corpo = (await resposta.json().catch(() => null)) as { erro?: { mensagem?: string } } | null
      if (!resposta.ok) {
        setErro(corpo?.erro?.mensagem ?? "Não foi possível excluir o projeto.")
        return
      }
      if (redirectTo) router.push(redirectTo)
      router.refresh()
    } catch {
      setErro("Não foi possível excluir o projeto.")
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={compacto ? "ghost" : "destructive"}
        size={compacto ? "icon" : "sm"}
        onClick={excluir}
        disabled={pending}
        aria-busy={pending}
        aria-label={compacto ? `Excluir ${projectName}` : undefined}
        title="Excluir projeto"
        className={compacto ? "text-muted-foreground hover:text-red-400" : undefined}
      >
        <Trash2 aria-hidden="true" />
        {!compacto && (pending ? "Excluindo…" : "Excluir projeto")}
      </Button>
      {erro && <span role="alert" className="text-xs text-red-400">{erro}</span>}
      {dialog}
    </>
  )
}
