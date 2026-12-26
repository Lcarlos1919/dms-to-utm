import type React from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { UserButton } from "@clerk/nextjs"
import { ShieldCheck } from "lucide-react"
import { AppShell } from "@/components/app-shell/app-shell"
import { requireUser } from "@/lib/auth"
import { ensureProfile, getMemorialPermissions } from "@/lib/profiles"
import { isSupabaseAdminConfigured } from "@/lib/supabase/server"
import { getStaffAccess } from "@/lib/staff"
import { getUsageStatus } from "@/lib/usage"
import { PlanoCard } from "@/components/app-shell/plano-card"
import { ThemeSync } from "@/components/theme-sync"
import { getUserSettings } from "@/lib/user-settings"
import { SuporteChat } from "@/components/suporte/suporte-chat"

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUser()
  let createProjectDisabledReason: string | undefined

  if (isSupabaseAdminConfigured()) {
    await ensureProfile(userId)
    try {
      const permissions = await getMemorialPermissions(userId)
      if (!permissions.canCreateMemorials) {
        createProjectDisabledReason = "A criação de memoriais está bloqueada para esta conta. Contate o suporte para solicitar a liberação."
      }
    } catch {
      createProjectDisabledReason = "Não foi possível verificar a permissão de criação. Tente novamente mais tarde."
    }
  }

  // Cartão do plano na navbar: mostra o que importa agora (dias do Pro, ou o que falta no Grátis).
  let planoCard: React.ReactNode = null
  if (isSupabaseAdminConfigured()) {
    try {
      planoCard = <PlanoCard usage={await getUsageStatus(userId)} />
    } catch {
      planoCard = null
    }
  }

  const settings = await getUserSettings(userId)
  const staff = await getStaffAccess()
  const adminCard = staff.isStaff ? (
    <Link
      href="/admin"
      prefetch={false}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-card/60 px-3 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Painel admin</span>
    </Link>
  ) : null
  const sidebarFooter = planoCard || adminCard ? (
    <div className="space-y-2">
      {planoCard}
      {adminCard}
    </div>
  ) : undefined

  return (
    <AppShell
      variant="dashboard"
      sidebarFooter={sidebarFooter}
      createProjectDisabledReason={createProjectDisabledReason}
      topbarExtra={
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-visible">
          <UserButton
            appearance={{
              elements: {
                avatarBox: "!h-9 !w-9",
                userButtonTrigger: "!h-9 !w-9",
              },
            }}
          />
        </div>
      }
    >
      <ThemeSync tema={settings.theme} />
      {children}
      <SuporteChat />
    </AppShell>
  )
}
