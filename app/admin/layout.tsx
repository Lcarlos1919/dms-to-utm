import type React from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { auth } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { AppShell } from "@/components/app-shell/app-shell"
import { getStaffPermissions } from "@/lib/admin-auth"
import { getStaffAccess, isStaffRole } from "@/lib/staff"

export const dynamic = "force-dynamic"

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect("/sign-in")

  const staff = await getStaffAccess()
  if (!staff.isStaff || !isStaffRole(staff.role)) redirect("/dashboard")

  const sidebarFooter = (
    <Link
      href="/dashboard"
      prefetch={false}
      className="flex w-full items-center gap-3 rounded-xl border border-border bg-card/60 px-3 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Voltar ao app</span>
    </Link>
  )

  return (
    <AppShell
      variant="admin"
      sidebarFooter={sidebarFooter}
      adminPermissions={getStaffPermissions(staff.role)}
      adminRole={staff.role}
    >
      {children}
    </AppShell>
  )
}
