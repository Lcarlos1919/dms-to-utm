import type { Metadata } from "next"
import { SignIn } from "@clerk/nextjs"
import { AuthShell } from "@/components/brand/auth-shell"
import { clerkAppearance } from "@/lib/clerk-appearance"

export const metadata: Metadata = { title: "Entrar — GeoMarkBR" }

export default function SignInPage() {
  return (
    <AuthShell>
      <SignIn routing="path" path="/sign-in" fallbackRedirectUrl="/dashboard" appearance={clerkAppearance} />
    </AuthShell>
  )
}
