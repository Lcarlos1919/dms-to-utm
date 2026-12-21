import { PageHeader } from "@/components/app-shell/page-header"
import type { Metadata } from "next"
import { LimiteAtingido } from "@/components/dashboard/limite-atingido"
import { PricingSection } from "@/components/sections/pricing-section"
import { SetupNotice } from "@/components/setup-notice"
import { requireUser } from "@/lib/auth"
import { isSupabaseConfigured } from "@/lib/supabase/config"
import { getUsageStatus } from "@/lib/usage"

export const metadata: Metadata = {
  title: "Planos — GeoMarkBR",
  description: "Compare os planos Grátis, Pro e Max do GeoMarkBR.",
}

export default async function DashboardPlanosPage({ searchParams }: { searchParams: Promise<{ limite?: string }> }) {
  const { limite } = await searchParams
  const userId = await requireUser()

  if (!isSupabaseConfigured()) {
    return <SetupNotice variables={["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]} />
  }

  const usage = await getUsageStatus(userId)

  return (
    <div className="space-y-8">
      <PageHeader title="Planos" description="Compare os recursos de cada plano." />
      {(limite === "1" || !usage.canCreate) && usage.plano === "gratis" && <LimiteAtingido usado={usage.totalUsado} total={usage.totalLimite ?? 0} />}
      {usage.plano === "pro" && !usage.canCreate && usage.canCreateMemorials && (
        <p role="status" className="rounded-xl border border-primary/40 bg-card p-4 text-sm">Você chegou ao limite de {usage.limiteMes} memoriais deste mês. Ele renova no dia 1º. Seus projetos continuam acessíveis; para mais volume, assine o Max.</p>
      )}
      <PricingSection compact currentPlan={usage.nivel === "gratis" ? "free" : usage.nivel} vitalicio={usage.vitalicio} />
    </div>
  )
}
