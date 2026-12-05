import "server-only"

import { clerkClient } from "@clerk/nextjs/server"
import { createAdminClient } from "@/lib/supabase/server"
import { resgatarCompraPendente } from "@/lib/plano"

export async function ensureProfile(userId: string) {
  const supabase = createAdminClient()
  const { data: profile, error: lookupError } = await supabase
    .from("profiles")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle()

  if (lookupError) throw new Error("Não foi possível verificar o perfil da conta.")
  if (profile) return

  const clerk = await clerkClient()
  const user = await clerk.users.getUser(userId)
  const email = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null
  const fullName = user.fullName || [user.firstName, user.lastName].filter(Boolean).join(" ") || null

  const { error: upsertError } = await supabase.from("profiles").upsert(
    {
      user_id: user.id,
      email,
      full_name: fullName,
      can_create_memorials: true,
      can_delete_memorials: false,
    },
    { onConflict: "user_id", ignoreDuplicates: true },
  )

  if (upsertError) throw new Error("Não foi possível criar o perfil da conta.")

  // Quem comprou pelo checkout direto antes de se cadastrar recebe o Pro no primeiro acesso.
  try {
    await resgatarCompraPendente(user.id, email)
  } catch {
    // Não bloqueia o cadastro; o suporte pode liberar pelo admin.
  }
}

export async function getMemorialPermissions(userId: string) {
  const { data: profile, error } = await createAdminClient()
    .from("profiles")
    .select("can_create_memorials,can_delete_memorials,plan")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) throw new Error("Não foi possível verificar as permissões da conta.")

  return {
    canCreateMemorials: profile?.can_create_memorials ?? true,
    canDeleteMemorials: profile?.can_delete_memorials === true || profile?.plan === "pro",
  }
}
