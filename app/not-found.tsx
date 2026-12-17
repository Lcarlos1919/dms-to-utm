import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="app-backdrop flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
      <Logo href="/dashboard" />
      <p className="font-display text-7xl font-semibold text-primary">404</p>
      <h1 className="font-display text-2xl font-semibold">Página não encontrada</h1>
      <p className="max-w-sm text-muted-foreground">O endereço que você acessou não existe ou foi removido.</p>
      <Button asChild className="mt-2"><Link href="/dashboard">Ir para os projetos</Link></Button>
    </main>
  )
}
