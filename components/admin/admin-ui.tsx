import type { ComponentProps, ReactNode } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** Peças compartilhadas do painel admin: filtros, tabela, status e paginação. Só tokens do tema (neutros, verde, azul). */

export function AdminFilters({ action, children }: { action: string; children: ReactNode }) {
  return (
    <Card className="gap-0 py-0">
      <form action={action} method="get" className="flex flex-wrap items-end gap-3 p-4">
        {children}
      </form>
    </Card>
  )
}

export function FilterField({ label, className, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <label className={cn("flex min-w-48 flex-col gap-1.5 text-xs font-medium text-muted-foreground", className)}>
      {label}
      <Input {...props} />
    </label>
  )
}

export function FilterSelect({ label, children, className, ...props }: { label: string } & ComponentProps<"select">) {
  return (
    <label className={cn("flex min-w-40 flex-col gap-1.5 text-xs font-medium text-muted-foreground", className)}>
      {label}
      <select
        {...props}
        className="h-9 rounded-md border border-input bg-transparent px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {children}
      </select>
    </label>
  )
}

export function FilterSubmit({ children = "Filtrar" }: { children?: ReactNode }) {
  return <Button type="submit">{children}</Button>
}

export function AdminDataTable({ caption, headers, children, empty, colSpan }: { caption: string; headers: string[]; children: ReactNode; empty?: boolean; colSpan?: number }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {headers.map((h, i) => <TableHead key={h} className={cn("h-11 text-xs uppercase tracking-wide", i === 0 && "pl-4")}>{h}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {children}
          {empty && <TableRow><TableCell colSpan={colSpan ?? headers.length} className="py-12 text-center text-muted-foreground">Nenhum registro encontrado.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </Card>
  )
}

export { TableRow as AdminRow, TableCell as AdminCell }

const tons = {
  ok: "border-primary/30 bg-primary/10 text-primary",
  info: "border-brand-blue/30 bg-brand-blue/10 text-brand-blue",
  erro: "border-destructive/40 bg-destructive/10 text-destructive",
  neutro: "border-border bg-muted text-muted-foreground",
} as const

/** Etiqueta de estado: verde (ok), azul (em andamento), vermelho (erro), cinza (neutro). */
export function StatusPill({ tom = "neutro", children }: { tom?: keyof typeof tons; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", tons[tom])}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}

export function AdminSection({ title, description, children, className }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <Card className={cn("gap-4 p-5", className)}>
      <div>
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </Card>
  )
}

export function AdminPager({ page, totalPages, total, label, href }: { page: number; totalPages: number; total: number; label: string; href: (page: number) => string }) {
  return (
    <nav aria-label={`Paginação de ${label}`} className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground">Página {page} de {totalPages} · {total} {label}</p>
      <div className="flex items-center gap-2">
        {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={href(page - 1)}>Anterior</Link></Button> : <Button variant="outline" size="sm" disabled>Anterior</Button>}
        {page < totalPages ? <Button asChild variant="outline" size="sm"><Link href={href(page + 1)}>Próxima</Link></Button> : <Button variant="outline" size="sm" disabled>Próxima</Button>}
      </div>
    </nav>
  )
}
