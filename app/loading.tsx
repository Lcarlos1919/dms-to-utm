import { Spinner } from "@/components/ui/spinner"

export default function Loading() {
  return (
    <div className="min-h-screen app-backdrop flex items-center justify-center" aria-live="polite">
      <Spinner className="size-6 text-primary" />
      <span className="sr-only">Carregando...</span>
    </div>
  )
}
