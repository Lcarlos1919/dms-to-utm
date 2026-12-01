import type { ReactNode } from "react"
import { PageHeader } from "@/components/app-shell/page-header"
import { Card } from "@/components/ui/card"
import SpotlightCard from "@/components/react-bits/SpotlightCard"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export function AdminPage({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />
      {children}
    </div>
  )
}

export function AdminStatGrid({ stats }: { stats: { label: string; value: string; detail?: string }[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <SpotlightCard key={stat.label} className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">{stat.label}</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{stat.value}</p>
          {stat.detail && <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>}
        </SpotlightCard>
      ))}
    </div>
  )
}

export function AdminTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table>
        <TableHeader>
          <TableRow>
            {headers.map((header, i) => <TableHead key={header} className={i === 0 ? "pl-4" : undefined}>{header}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length ? (
            rows.map((row, index) => (
              <TableRow key={index}>
                {row.map((cell, cellIndex) => <TableCell key={cellIndex} className={cellIndex === 0 ? "pl-4" : "text-muted-foreground"}>{cell}</TableCell>)}
              </TableRow>
            ))
          ) : (
            <TableRow><TableCell colSpan={headers.length} className="py-10 text-center text-muted-foreground">Nenhum registro encontrado.</TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </Card>
  )
}
