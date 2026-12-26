import "server-only"

import { createAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/server"

export const TEMAS = ["light", "dark", "system"] as const
export const FORMATOS_EXPORT = ["xlsx", "dxf", "kml"] as const
export type Tema = (typeof TEMAS)[number]
export type FormatoExport = (typeof FORMATOS_EXPORT)[number]
export type UserSettings = { theme: Tema; formato_export: FormatoExport }

export const SETTINGS_PADRAO: UserSettings = { theme: "dark", formato_export: "xlsx" }

/** Preferências do usuário; se a tabela não existir ou o banco falhar, devolve o padrão. */
export async function getUserSettings(userId: string): Promise<UserSettings> {
  if (!isSupabaseAdminConfigured()) return SETTINGS_PADRAO
  try {
    const { data } = await createAdminClient().from("user_settings").select("theme,formato_export").eq("user_id", userId).maybeSingle()
    return {
      theme: (TEMAS as readonly string[]).includes(data?.theme) ? data!.theme : SETTINGS_PADRAO.theme,
      formato_export: (FORMATOS_EXPORT as readonly string[]).includes(data?.formato_export) ? data!.formato_export : SETTINGS_PADRAO.formato_export,
    }
  } catch {
    return SETTINGS_PADRAO
  }
}

export async function saveUserSettings(userId: string, parcial: Partial<UserSettings>) {
  // Só as colunas enviadas entram no upsert: gravações simultâneas não sobrescrevem uma à outra
  // e, na primeira vez, as demais colunas usam o padrão da tabela.
  const { error } = await createAdminClient()
    .from("user_settings")
    .upsert({ user_id: userId, ...parcial, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
  return !error
}
