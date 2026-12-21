import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PageHeader } from "@/components/app-shell/page-header"
import { requireUser } from "@/lib/auth"
import { escritorioAtivo } from "@/lib/escritorio/servidor"
import { EscritorioPainel } from "./painel"

export const metadata: Metadata = { title: "Escritório — GeoMarkBR" }

export default async function EscritorioPage({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  const { convite } = await searchParams
  await requireUser()
  if (!escritorioAtivo()) notFound()
  return (
    <div className="space-y-6">
      <PageHeader title="Escritório" description="Sala compartilhada: convide pessoas e defina o que cada uma pode fazer." />
      <EscritorioPainel conviteInicial={typeof convite === "string" ? convite.slice(0, 20) : ""} />
    </div>
  )
}
