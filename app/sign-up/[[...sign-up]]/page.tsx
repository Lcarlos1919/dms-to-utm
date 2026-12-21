import type { Metadata } from "next"
import { SignUp } from "@clerk/nextjs"
import { AuthShell } from "@/components/brand/auth-shell"
import { clerkAppearance } from "@/lib/clerk-appearance"

export const metadata: Metadata = { title: "Criar conta — GeoMarkBR" }

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path="/sign-up" fallbackRedirectUrl="/dashboard" appearance={clerkAppearance} />
    </AuthShell>
  )
}
