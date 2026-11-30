import { Skeleton } from "@/components/ui/skeleton"

export default function DashboardLoading() {
  return (
    <div className="space-y-8" aria-busy="true">
      <span className="sr-only">Carregando...</span>
      <div className="space-y-2">
        <Skeleton className="h-9 w-48 bg-white/5" />
        <Skeleton className="h-4 w-72 bg-white/5" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="surface relative h-28 overflow-hidden rounded-2xl">
            <div className="shimmer absolute inset-0" />
          </div>
        ))}
      </div>
      <div className="surface relative h-40 max-w-xl overflow-hidden rounded-2xl">
        <div className="shimmer absolute inset-0" />
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="surface relative h-16 overflow-hidden rounded-2xl">
            <div className="shimmer absolute inset-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
