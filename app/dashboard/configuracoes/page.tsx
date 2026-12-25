import type { Metadata } from "next"
import { currentUser } from "@clerk/nextjs/server"
import { PageHeader } from "@/components/app-shell/page-header"
import { requireUser } from "@/lib/auth"
import { isSupabaseAdminConfigured } from "@/lib/supabase/server"
import { getUsageStatus } from "@/lib/usage"
import { getUserSettings } from "@/lib/user-settings"
import { ConfiguracoesPainel } from "./painel"

export const metadata: Metadata = { title: "Configurações — GeoMark" }

export default async function ConfiguracoesPage() {
  const userId = await requireUser()
  const [settings, usuario, usage] = await Promise.all([
    getUserSettings(userId),
    currentUser(),
    isSupabaseAdminConfigured() ? getUsageStatus(userId).catch(() => null) : Promise.resolve(null),
  ])
  const nivel = usage?.nivel ?? "gratis"
  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Aparência, segurança da conta e preferências de exportação." />
      <ConfiguracoesPainel
        inicial={settings}
        email={usuario?.primaryEmailAddress?.emailAddress ?? null}
        nome={usuario?.fullName ?? null}
        plano={nivel === "max" ? "Max" : nivel === "pro" ? "Pro" : "Grátis"}
      />
    </div>
  )
}
