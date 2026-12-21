import { AdminLinkRow } from "@/components/admin/linha-clicavel"
import Link from "next/link"
import { clerkClient } from "@clerk/nextjs/server"
import { AdminPage } from "@/components/admin/admin-page"
import { ClerkSyncButton } from "@/components/admin/clerk-sync-button"
import { UserPermissionControls } from "@/components/admin/user-permission-controls"
import { Badge } from "@/components/ui/badge"
import { AdminCell, AdminDataTable, AdminFilters, AdminPager, FilterField, FilterSelect, FilterSubmit, StatusPill } from "@/components/admin/admin-ui"
import { ADMIN_PERMISSIONS, requirePermission } from "@/lib/admin-auth"
import { currentMonth } from "@/lib/usage"
import { formatDate } from "@/lib/format"
import { createAdminClient } from "@/lib/supabase/server"

const PAGE_SIZE = 50
const rotuloPlano = (p?: { plan: string; plan_tier?: string | null }) => (p?.plan === "pro" ? (p.plan_tier === "max" ? "Max" : "Pro") : "Grátis")
const CLERK_BATCH_SIZE = 500

type SearchParams = Promise<{ page?: string | string[]; email?: string | string[]; plan?: string | string[] }>
type UserProfile = {
  user_id: string
  email: string | null
  full_name: string | null
  plan: string
  plan_tier?: string | null
  plan_expires_at?: string | null
  role: string
  bonus_credits: number
  can_create_memorials: boolean
  can_delete_memorials: boolean
}

export const dynamic = "force-dynamic"

export default async function AdminUsersPage({ searchParams }: { searchParams: SearchParams }) {
  const access = await requirePermission(ADMIN_PERMISSIONS.usersRead)
  const params = await searchParams
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email
  const rawPlan = Array.isArray(params.plan) ? params.plan[0] : params.plan
  const parsedPage = Number.parseInt(rawPage ?? "1", 10)
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const emailSearch = rawEmail?.trim().slice(0, 120) ?? ""
  const selectedPlan = rawPlan === "free" || rawPlan === "pro" || rawPlan === "max" ? rawPlan : "all"
  const clerk = await clerkClient()
  const supabase = createAdminClient()
  type ClerkUser = Awaited<ReturnType<typeof clerk.users.getUser>>

  const profiles = new Map<string, UserProfile>()
  async function loadProfiles(userIds: string[]) {
    for (let index = 0; index < userIds.length; index += CLERK_BATCH_SIZE) {
      const batch = userIds.slice(index, index + CLERK_BATCH_SIZE)
      if (batch.length === 0) continue
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id,email,full_name,plan,plan_tier,plan_expires_at,role,bonus_credits,can_create_memorials,can_delete_memorials")
        .in("user_id", batch)
      if (error) throw new Error("Falha ao carregar os dados dos usuários.")
      for (const profile of data ?? []) profiles.set(profile.user_id, profile as UserProfile)
    }
  }

  let users: ClerkUser[] = []
  let page = requestedPage
  let totalCount = 0
  let totalPages = 1

  if (selectedPlan === "all") {
    let result = await clerk.users.getUserList({
      limit: PAGE_SIZE,
      offset: (requestedPage - 1) * PAGE_SIZE,
      query: emailSearch || undefined,
    })
    totalCount = result.totalCount ?? 0
    totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
    page = Math.min(requestedPage, totalPages)
    if (page !== requestedPage) {
      result = await clerk.users.getUserList({
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
        query: emailSearch || undefined,
      })
    }
    users = result.data
  } else {
    const matchingUsers: ClerkUser[] = []
    let offset = 0
    let clerkTotal = 0
    while (true) {
      const result = await clerk.users.getUserList({
        limit: CLERK_BATCH_SIZE,
        offset,
        query: emailSearch || undefined,
      })
      matchingUsers.push(...result.data)
      clerkTotal = result.totalCount ?? matchingUsers.length
      offset += result.data.length
      if (result.data.length === 0 || offset >= clerkTotal) break
    }

    await loadProfiles(matchingUsers.map((user) => user.id))
    const filteredUsers = matchingUsers.filter((user) => {
      const profile = profiles.get(user.id)
      return (profile?.plan === "pro" ? (profile.plan_tier === "max" ? "max" : "pro") : "free") === selectedPlan
    })
    totalCount = filteredUsers.length
    totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
    page = Math.min(requestedPage, totalPages)
    users = filteredUsers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  }

  const userIds = users.map((user) => user.id)
  await loadProfiles(userIds.filter((userId) => !profiles.has(userId)))

  const usageByUser = new Map<string, number>()
  if (userIds.length > 0) {
    const { data, error } = await supabase
      .from("usage")
      .select("user_id,memorials_used")
      .eq("month", currentMonth())
      .in("user_id", userIds)
    if (error) throw new Error("Falha ao carregar o uso dos usuários.")
    for (const usage of data ?? []) usageByUser.set(usage.user_id, Number(usage.memorials_used ?? 0))
  }

  const canManageUsers = access.permissions.includes(ADMIN_PERMISSIONS.usersManage)
  const canManagePlan = access.permissions.includes(ADMIN_PERMISSIONS.plansManage)
  const canSync = access.orgRole === "org:admin"

  function pageUrl(nextPage: number) {
    const query = new URLSearchParams()
    if (emailSearch) query.set("email", emailSearch)
    if (selectedPlan !== "all") query.set("plan", selectedPlan)
    query.set("page", String(nextPage))
    return `/admin/usuarios?${query.toString()}`
  }

  return (
    <AdminPage title="Usuários" description="Contas do Clerk, plano, uso mensal e permissões individuais.">
      {canSync && <ClerkSyncButton />}

      <AdminFilters action="/admin/usuarios">
        <FilterField label="Buscar por e-mail" type="search" name="email" defaultValue={emailSearch} maxLength={120} placeholder="nome@dominio.com" className="min-w-64" />
        <FilterSelect label="Plano" name="plan" defaultValue={selectedPlan}>
          <option value="all">Todos os planos</option>
          <option value="free">Grátis</option>
          <option value="pro">Pro</option>
          <option value="max">Max</option>
        </FilterSelect>
        <FilterSubmit />
      </AdminFilters>

      <AdminDataTable caption="Usuários do Clerk e seus dados do GeoMarkBR" headers={["Nome", "E-mail", "Plano", "Perfil", "Uso no mês", "Permissões", "Cadastro"]} empty={users.length === 0}>
        {users.map((user) => {
          const profile = profiles.get(user.id)
          const email = profile?.email ?? user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null
          const fullName = profile?.full_name || user.fullName || [user.firstName, user.lastName].filter(Boolean).join(" ")

          return (
            <AdminLinkRow key={user.id} href={`/admin/usuarios/${user.id}`}>
              <AdminCell className="pl-4">
                <Link href={`/admin/usuarios/${user.id}`} className="font-medium text-foreground hover:underline">{fullName || "Sem nome"}</Link>
              </AdminCell>
              <AdminCell className="text-muted-foreground">{email ?? "—"}</AdminCell>
              <AdminCell><StatusPill tom={profile?.plan === "pro" ? "ok" : "neutro"}>{rotuloPlano(profile)}</StatusPill></AdminCell>
              <AdminCell className="text-muted-foreground">
                <span>{profile?.role === "admin" ? "Admin" : "Usuário"}</span>
                {user.banned && <Badge variant="destructive" className="ml-2">Suspenso</Badge>}
              </AdminCell>
              <AdminCell className="tabular-nums text-muted-foreground">{usageByUser.get(user.id) ?? 0}</AdminCell>
              <AdminCell className="whitespace-normal">
                <UserPermissionControls
                  user={{
                    user_id: user.id,
                    email,
                    plan: profile?.plan ?? "free",
                    plan_tier: profile?.plan_tier ?? null,
                    plan_expires_at: profile?.plan_expires_at ?? null,
                    role: profile?.role ?? "user",
                    can_create_memorials: profile?.can_create_memorials ?? true,
                    can_delete_memorials: profile?.can_delete_memorials ?? true,
                  }}
                  canManageUsers={canManageUsers}
                  canManagePlan={canManagePlan}
                />
              </AdminCell>
              <AdminCell className="text-muted-foreground">{formatDate(new Date(user.createdAt).toISOString())}</AdminCell>
            </AdminLinkRow>
          )
        })}
      </AdminDataTable>

      <AdminPager page={page} totalPages={totalPages} total={totalCount} label="usuário(s)" href={pageUrl} />
    </AdminPage>
  )
}
