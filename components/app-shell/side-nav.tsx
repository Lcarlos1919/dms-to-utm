"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  FolderOpen,
  FilePlus2,
  CreditCard,
  FileInput,
  LayoutDashboard,
  Users,
  FolderKanban,
  Receipt,
  BarChart3,
  ScrollText,
  Settings,
  MessageCircle,
  Building2,
  type LucideIcon,
} from "lucide-react"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean; permission?: string; adminOnly?: boolean }

const navItems: Record<"dashboard" | "admin", NavItem[]> = {
  dashboard: [
    { href: "/dashboard", label: "Projetos", icon: FolderOpen, exact: true },
    { href: "/dashboard/novo", label: "Novo projeto", icon: FilePlus2 },
    { href: "/dashboard/conversor", label: "Conversor (Beta)", icon: FileInput },
    { href: "/dashboard/escritorio", label: "Escritório", icon: Building2 },
    { href: "/dashboard/planos", label: "Planos", icon: CreditCard },
    { href: "/dashboard/configuracoes", label: "Configurações", icon: Settings },
  ],
  admin: [
    { href: "/admin", label: "Visão geral", icon: LayoutDashboard, exact: true },
    { href: "/admin/usuarios", label: "Usuários", icon: Users, permission: "org:users:read" },
    { href: "/admin/staff", label: "Equipe", icon: Users, permission: "org:staff:manage", adminOnly: true },
    { href: "/admin/planos", label: "Planos", icon: CreditCard, permission: "org:plans:read" },
    { href: "/admin/projetos", label: "Projetos", icon: FolderKanban, permission: "org:projects:read" },
    { href: "/admin/assinaturas", label: "Assinaturas", icon: Receipt, permission: "org:billing:read" },
    { href: "/admin/uso", label: "Uso", icon: BarChart3, permission: "org:usage:read" },
    { href: "/admin/suporte", label: "Suporte", icon: MessageCircle, permission: "org:users:read" },
    { href: "/admin/leituras", label: "Leituras", icon: ScrollText, permission: "org:projects:read" },
    { href: "/admin/logs", label: "Logs", icon: ScrollText, permission: "org:audit:read" },
    { href: "/admin/configuracoes", label: "Configurações", icon: Settings, permission: "org:staff:manage", adminOnly: true },
  ],
}

export function SideNav({ variant, adminPermissions = [], adminRole, createProjectDisabledReason, escritorioAtivo = false }: { escritorioAtivo?: boolean; variant: "dashboard" | "admin"; adminPermissions?: string[]; adminRole?: string; createProjectDisabledReason?: string }) {
  const pathname = usePathname()
  const visibleItems = navItems[variant].filter((item) => item.href !== "/dashboard/escritorio" || escritorioAtivo).filter((item) => variant !== "admin" || (!item.adminOnly || adminRole === "org:admin") && (!item.permission || adminRole === "org:admin" || adminPermissions.includes(item.permission)))

  return (
    <SidebarMenu>
      {visibleItems.map((item) => {
        const Icon = item.icon
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
        const disabledReason = variant === "dashboard" && item.href === "/dashboard/novo"
          ? createProjectDisabledReason
          : undefined

        return (
          <SidebarMenuItem key={item.href}>
            {disabledReason ? (
              <SidebarMenuButton disabled aria-disabled="true" title={disabledReason} tooltip={disabledReason}>
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </SidebarMenuButton>
            ) : (
              <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                <Link href={item.href} aria-current={active ? "page" : undefined}>
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        )
      })}
    </SidebarMenu>
  )
}
