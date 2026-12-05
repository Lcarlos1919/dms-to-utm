import { clerkClient } from "@clerk/nextjs/server"
import { AdminPage } from "@/components/admin/admin-page"
import { AdminCell, AdminDataTable, AdminRow, AdminSection, StatusPill } from "@/components/admin/admin-ui"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Forbidden } from "@/components/admin/forbidden"
import { ADMIN_PERMISSIONS, getStaffContext, requirePermission } from "@/lib/admin-auth"
import { inviteStaffMember, changeStaffRole, removeStaffMember, revokeStaffInvitation } from "./actions"

const roles = ["org:admin", "org:support", "org:finance", "org:viewer"] as const
const permissionMatrix = [
  ["org:admin", "Acesso total, equipe e configurações"],
  ["org:support", "Gerencia usuários e projetos"],
  ["org:finance", "Consulta assinaturas e uso"],
  ["org:viewer", "Leitura em usuários, projetos, planos, assinaturas, uso e auditoria"],
]

export default async function StaffPage() {
  const staff = await getStaffContext()
  if (!staff) return <Forbidden />
  try {
    await requirePermission(ADMIN_PERMISSIONS.staffManage)
  } catch {
    return <Forbidden />
  }

  const client = await clerkClient()
  const [memberships, invitations] = await Promise.all([
    client.organizations.getOrganizationMembershipList({ organizationId: staff.orgId, limit: 100 }),
    client.organizations.getOrganizationInvitationList({ organizationId: staff.orgId, status: ["pending"], limit: 100 }),
  ])

  const campo = "h-9 rounded-md border border-input bg-transparent px-3 text-sm text-foreground shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
  return (
    <AdminPage title="Equipe" description="Convide e administre os colaboradores da organização Staff.">
      <AdminSection title="Convidar colaborador">
        <form action={inviteStaffMember} className="grid gap-3 md:grid-cols-[1fr_180px_auto]">
          <Input name="email" type="email" required placeholder="colaborador@empresa.com" />
          <select name="role" defaultValue="org:viewer" aria-label="Função" className={campo}>
            {roles.map((role) => <option key={role} value={role}>{role}</option>)}
          </select>
          <Button type="submit">Enviar convite</Button>
        </form>
      </AdminSection>

      <AdminDataTable caption="Colaboradores da equipe" headers={["Colaborador", "E-mail", "Função", "Entrada", "Ações"]} empty={memberships.data.length === 0}>
        {memberships.data.map((membership) => {
          const user = membership.publicUserData
          const userId = user?.userId ?? ""
          const canEditRole = roles.some((role) => role === membership.role)
          return (
            <AdminRow key={membership.id}>
              <AdminCell className="pl-4 font-medium text-foreground">{[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "Sem nome"}</AdminCell>
              <AdminCell className="text-muted-foreground">{user?.identifier || "—"}</AdminCell>
              <AdminCell><StatusPill tom={membership.role === "org:admin" ? "ok" : "neutro"}>{membership.role}</StatusPill></AdminCell>
              <AdminCell className="text-muted-foreground">{membership.createdAt ? new Date(membership.createdAt).toLocaleDateString("pt-BR") : "—"}</AdminCell>
              <AdminCell>
                {userId === staff.userId ? <span className="text-xs text-muted-foreground">Sua conta</span> : (
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={changeStaffRole} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={userId} />
                      <select name="role" defaultValue={canEditRole ? membership.role : ""} required aria-label={`Função de ${user?.identifier || userId}`} className={campo}>
                        {!canEditRole && <option value="" disabled>Selecione uma função</option>}
                        {roles.map((role) => <option key={role} value={role}>{role}</option>)}
                      </select>
                      <Button type="submit" variant="outline" size="sm">Salvar</Button>
                    </form>
                    <form action={removeStaffMember}>
                      <input type="hidden" name="userId" value={userId} />
                      <Button type="submit" variant="ghost" size="sm" className="text-destructive hover:text-destructive">Remover</Button>
                    </form>
                  </div>
                )}
              </AdminCell>
            </AdminRow>
          )
        })}
      </AdminDataTable>

      <AdminSection title="Convites pendentes">
        <div className="flex flex-col gap-2">
          {invitations.data.length ? invitations.data.map((invitation) => (
            <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
              <span className="text-muted-foreground">{invitation.emailAddress} · {invitation.role}</span>
              <form action={revokeStaffInvitation}>
                <input type="hidden" name="invitationId" value={invitation.id} />
                <Button type="submit" variant="ghost" size="sm" className="text-destructive hover:text-destructive">Revogar</Button>
              </form>
            </div>
          )) : <p className="text-sm text-muted-foreground">Nenhum convite pendente.</p>}
        </div>
      </AdminSection>

      <AdminSection title="Matriz de permissões">
        <AdminDataTable caption="Permissões por função" headers={["Função", "Acesso"]}>
          {permissionMatrix.map(([role, permissions]) => (
            <AdminRow key={role}><AdminCell className="pl-4 font-medium text-foreground">{role}</AdminCell><AdminCell className="text-muted-foreground">{permissions}</AdminCell></AdminRow>
          ))}
        </AdminDataTable>
      </AdminSection>
    </AdminPage>
  )
}
