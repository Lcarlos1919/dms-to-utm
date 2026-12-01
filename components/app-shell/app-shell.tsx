import type React from "react"
import Link from "next/link"
import { SignOutButton } from "@clerk/nextjs"
import { LogOut } from "lucide-react"
import { SideNav } from "@/components/app-shell/side-nav"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader, SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"

/** Estrutura do painel com o Sidebar do shadcn/ui (recolhe no desktop e vira gaveta no celular). */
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
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex h-10 items-center gap-2 px-2">
            <Link href={home} className="font-display text-lg font-semibold tracking-tight group-data-[collapsible=icon]:hidden">Vertix</Link>
            {variant === "admin" && <Badge className="group-data-[collapsible=icon]:hidden">Admin</Badge>}
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SideNav variant={variant} adminPermissions={adminPermissions} adminRole={adminRole} createProjectDisabledReason={createProjectDisabledReason} />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        {sidebarFooter && <SidebarFooter className="group-data-[collapsible=icon]:hidden">{sidebarFooter}</SidebarFooter>}
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger aria-label="Abrir ou recolher o menu" />
          <Separator orientation="vertical" className="mr-1 h-5" />
          <div className="ml-auto flex items-center gap-3">
            {topbarExtra}
            <SignOutButton redirectUrl="/sign-in">
              <Button variant="ghost" size="sm"><LogOut aria-hidden="true" />Sair</Button>
            </SignOutButton>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 overflow-x-clip p-4 md:p-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
