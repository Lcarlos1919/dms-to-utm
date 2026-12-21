import type React from "react"
import { SignOutButton } from "@clerk/nextjs"
import { LogOut } from "lucide-react"
import { Logo } from "@/components/brand/logo"
import { SideNav } from "@/components/app-shell/side-nav"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  const home = "/dashboard"
  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex h-10 items-center gap-2 px-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <div className="flex min-w-0 flex-1 items-center gap-2 group-data-[collapsible=icon]:hidden">
              <Logo href={home} />
              {variant === "admin" && <Badge>Admin</Badge>}
            </div>
            <SidebarTrigger aria-label="Recolher ou expandir o menu" className="shrink-0" />
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SideNav variant={variant} adminPermissions={adminPermissions} adminRole={adminRole} createProjectDisabledReason={createProjectDisabledReason} escritorioAtivo={process.env.ESCRITORIO_ATIVO === "1"} />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        {sidebarFooter && <SidebarFooter className="group-data-[collapsible=icon]:hidden">{sidebarFooter}</SidebarFooter>}
      </Sidebar>
      <SidebarInset className="app-backdrop min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger aria-label="Abrir o menu" className="md:hidden" />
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
