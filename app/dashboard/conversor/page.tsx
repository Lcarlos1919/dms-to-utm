import type { Metadata } from "next"
import { PageHeader } from "@/components/app-shell/page-header"
import { ConversorForm } from "@/components/dashboard/conversor-form"
import { requireUser } from "@/lib/auth"

export const metadata: Metadata = { title: "Conversor de arquivos — GeoMarkBR" }

export default async function ConversorPage() {
  await requireUser()
  return (
    <div className="space-y-6">
      <PageHeader title="Conversor de arquivos" description="Converta KML, KMZ, GeoJSON, CSV ou DXF para XLSX, DXF, KML e outros formatos. Recurso em Beta." />
      <ConversorForm />
    </div>
  )
}
