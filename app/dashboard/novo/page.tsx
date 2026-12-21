import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { requireUser } from "@/lib/auth"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { getUsageStatus } from "@/lib/usage"
import { verificarCota } from "@/lib/plano"
import { PageHeader } from "@/components/app-shell/page-header"
import { UploadDropzone } from "@/components/dashboard/upload-dropzone"
import { SetupNotice } from "@/components/setup-notice"

export const metadata: Metadata = { title: "Novo projeto — GeoMarkBR" }

export default async function NovoProjetoPage() {
  const userId = await requireUser()

  if (!isSupabaseConfigured()) {
    return (
      <div className="space-y-6">
        <PageHeader title="Novo projeto" />
        <SetupNotice variables={["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]} />
      </div>
    )
  }

  const [usage, cotaAzimute] = await Promise.all([
    getUsageStatus(userId),
    verificarCota(userId, "azimute"),
  ])
  const canUseAzimute = cotaAzimute.ok
  if (!usage.canCreateMemorials) {
    return (
      <div className="max-w-2xl rounded-xl border border-border bg-card/60 p-6">
        <h1 className="font-display text-2xl font-semibold">Criação bloqueada</h1>
        <p role="alert" className="mt-2 text-sm text-muted-foreground">
          A criação de memoriais está bloqueada para esta conta. Contate o suporte para solicitar a liberação.
        </p>
        <Link href="/dashboard" className="mt-5 inline-flex rounded-full border border-border px-4 py-2 text-sm text-foreground hover:bg-accent">
          Voltar aos projetos
        </Link>
      </div>
    )
  }
  if (!usage.canCreate) redirect("/dashboard/planos?limite=1")

  return (
    <div className="space-y-6">
      <PageHeader
        title="Novo projeto"
        description={usage.plano === "gratis" ? `Plano Grátis: ${usage.totalUsado} de ${usage.totalLimite} memoriais usados.` : "Envie o memorial descritivo em PDF para converter."}
      />
      <UploadDropzone canUseAzimute={canUseAzimute} canCreateCoordinates={usage.canCreate} />
    </div>
  )
}
