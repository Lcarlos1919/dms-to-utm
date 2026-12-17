// Regras puras do Escritório (sem banco): papéis, permissões e escopo por cliente.
export type Papel = "owner" | "editor" | "reader"
export type Acao = "view" | "edit" | "export" | "laudo" | "delete"
export type Membro = {
  role: Papel
  status: "pending" | "active" | "removed"
  can_view: boolean
  can_edit: boolean
  can_export: boolean
  can_laudo: boolean
  can_delete: boolean
  clients: string[] | null
}
export type Permissoes = Pick<Membro, "can_view" | "can_edit" | "can_export" | "can_laudo" | "can_delete">

/** Permissões iniciais por papel; o dono ajusta por pessoa depois. */
export function permissoesDoPapel(papel: Papel): Permissoes {
  if (papel === "owner") return { can_view: true, can_edit: true, can_export: true, can_laudo: true, can_delete: true }
  if (papel === "editor") return { can_view: true, can_edit: true, can_export: true, can_laudo: false, can_delete: false }
  return { can_view: true, can_edit: false, can_export: false, can_laudo: false, can_delete: false }
}

export const ESCOPO_TODOS = null

function norm(s: string | null | undefined) {
  return (s ?? "").trim().toLocaleLowerCase("pt-BR")
}

/** O membro pode fazer a ação neste projeto (cliente = client_name do projeto)? Dono pode tudo. */
export function podeAgir(membro: Membro | null | undefined, acao: Acao, cliente: string | null | undefined): boolean {
  if (!membro || membro.status !== "active") return false
  if (membro.role === "owner") return true
  const ok = { view: membro.can_view, edit: membro.can_edit && membro.can_view, export: membro.can_export && membro.can_view, laudo: membro.can_laudo && membro.can_view, delete: membro.can_delete && membro.can_view }[acao]
  if (!ok) return false
  if (membro.clients === null) return true
  const c = norm(cliente)
  return c !== "" && membro.clients.some((x) => norm(x) === c)
}

/** Limpa a lista de clientes vinda do cliente HTTP: null = todos. */
export function limparClientes(valor: unknown): string[] | null {
  if (valor === null || valor === undefined) return null
  if (!Array.isArray(valor)) return []
  const lista = valor.filter((v): v is string => typeof v === "string").map((v) => v.replace(/\s+/g, " ").trim().slice(0, 120)).filter(Boolean)
  return [...new Set(lista)].slice(0, 100)
}

export function gerarCodigoConvite(bytes: Uint8Array): string {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // sem 0/O/1/I
  let s = ""
  for (let i = 0; i < 12; i++) s += alfabeto[bytes[i] % alfabeto.length]
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`
}

export function normalizarCodigo(c: string): string {
  return c.toUpperCase().replace(/[^A-Z0-9]/g, "")
}
