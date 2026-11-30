import type React from "react"
import Link from "next/link"
import { SignOutButton } from "@clerk/nextjs"
import { LogOut } from "lucide-react"
import { SideNav } from "@/components/app-shell/side-nav"

function Marca({ href }: { href: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 ring-1 ring-primary/30 transition-colors group-hover:bg-primary/25" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="size-4 text-primary" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 5l8 14 8-14" />
          <path d="M8 5h8" opacity=".5" />
        </svg>
      </span>
      <span className="font-display text-lg font-semibold tracking-tight text-zinc-100">Vertix</span>
    </Link>
  )
}

export function AppShell({
  variant,
  topbarExtra,
  sidebarFooter,
  adminPermissions,
  adminRole,
  createProjectDisabledReason,
  children,
}: {
  variant: "dashboard" | "admin"
  topbarExtra?: React.ReactNode
  sidebarFooter?: React.ReactNode
  adminPermissions?: string[]
  adminRole?: string
  createProjectDisabledReason?: string
  children: React.ReactNode
}) {
  const home = variant === "admin" ? "/admin" : "/dashboard"
  return (
    <div className="app-bg min-h-screen md:flex">
      <aside className="flex flex-col border-b border-white/5 bg-black/20 backdrop-blur-xl md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex h-14 items-center gap-2 px-5 md:h-16">
          <Marca href={home} />
          {variant === "admin" && (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">Admin</span>
          )}
        </div>
        <nav aria-label="Navegação principal" className="flex-1 px-3 pb-3 md:py-2">
          <SideNav variant={variant} adminPermissions={adminPermissions} adminRole={adminRole} createProjectDisabledReason={createProjectDisabledReason} />
        </nav>
        {sidebarFooter && <div className="hidden border-t border-white/5 p-3 md:block">{sidebarFooter}</div>}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-3 border-b border-white/5 bg-black/30 px-4 backdrop-blur-xl md:h-16 md:px-8">
          {topbarExtra}
          <SignOutButton redirectUrl="/sign-in">
            <button type="button" className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
              <LogOut className="size-4" aria-hidden="true" />
              Sair
            </button>
          </SignOutButton>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-x-clip p-4 md:p-8">{children}</main>
        {sidebarFooter && <div className="border-t border-white/5 p-4 md:hidden">{sidebarFooter}</div>}
      </div>
    </div>
  )
}
