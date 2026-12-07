"use client"

import { useRouter } from "next/navigation"
import type { ComponentProps, MouseEvent } from "react"
import { TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Linha de tabela inteira clicável. Botões, links e campos dentro dela continuam funcionando sozinhos. */
export function AdminLinkRow({ href, className, onClick, ...props }: { href: string } & ComponentProps<typeof TableRow>) {
  const router = useRouter()
  function aoClicar(e: MouseEvent<HTMLTableRowElement>) {
    onClick?.(e)
    if (e.defaultPrevented) return
    if ((e.target as HTMLElement).closest("a,button,input,select,textarea,label,[role=button],[role=dialog]")) return
    if (window.getSelection()?.toString()) return
    if (e.metaKey || e.ctrlKey) window.open(href, "_blank")
    else router.push(href)
  }
  return <TableRow {...props} onClick={aoClicar} className={cn("cursor-pointer", className)} />
}
