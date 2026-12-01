import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function AdminNotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-display text-6xl font-semibold text-primary">404</p>
      <h1 className="font-display text-2xl font-semibold">Registro não encontrado</h1>
      <p className="max-w-sm text-muted-foreground">O usuário ou recurso administrativo não existe.</p>
      <Button asChild><Link href="/admin">Voltar ao painel</Link></Button>
    </main>
  )
}
