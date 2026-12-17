import { Badge } from "@/components/ui/badge"
import { formatDateTime } from "@/lib/format"
import type { EventoDiagnostico } from "@/lib/engine/diagnostico"
import { BaixarRelatorio } from "@/components/admin/baixar-relatorio"
import type { ProjetoRelatorio } from "@/lib/relatorio-diagnostico"

const NIVEL = {
  info: { rotulo: "OK", classe: "border-emerald-500/40 text-emerald-400" },
  aviso: { rotulo: "Atenção", classe: "border-amber-500/40 text-amber-400" },
  erro: { rotulo: "Erro", classe: "border-destructive/50 text-destructive" },
} as const

/** Linha do tempo da leitura de um projeto: provedor de OCR, contagens, fallbacks, erros e tempos. Só para admin. */
export function DiagnosticoLeitura({ projectId, status, eventos, projeto }: { projectId: string; status?: string; eventos: EventoDiagnostico[]; projeto?: Omit<ProjetoRelatorio, "eventos"> }) {
  const lista = [...eventos].reverse()
  return (
    <section className="rounded-xl border border-border bg-card p-4" aria-label="Diagnóstico da leitura">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium text-foreground">Diagnóstico da leitura</h2>
        <span className="text-xs text-muted-foreground">{eventos.length} eventos · mais recente primeiro{status ? ` · status ${status}` : ""}</span>
      </div>
      {projeto && eventos.length > 0 && <div className="mt-3"><BaixarRelatorio projeto={{ ...projeto, eventos }} /></div>}
      {lista.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nenhuma leitura registrada ainda. Use “Ler novamente” para gerar o registro.</p>
      ) : (
        <ol className="mt-3 flex flex-col gap-2">
          {lista.map((e, i) => {
            const n = NIVEL[e.nivel] ?? NIVEL.info
            return (
              <li key={`${e.hora}-${i}`} className="rounded-lg border border-border/60 bg-background/40 p-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="outline" className={n.classe}>{n.rotulo}</Badge>
                  <span className="font-mono text-muted-foreground">{e.etapa}</span>
                  <span className="text-muted-foreground">{formatDateTime(e.hora)}</span>
                  {typeof e.dados?.ms === "number" && <span className="text-muted-foreground">+{(e.dados.ms / 1000).toFixed(1)} s</span>}
                </div>
                <p className="mt-1 text-sm text-foreground">{e.mensagem}</p>
                {e.dados && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-muted-foreground">detalhes</summary>
                    <pre data-lenis-prevent className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded bg-black/40 p-2 font-mono text-[11px] text-muted-foreground">{JSON.stringify(e.dados, null, 2)}</pre>
                  </details>
                )}
              </li>
            )
          })}
        </ol>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">Projeto {projectId}. Não guarda chaves nem o PDF.</p>
    </section>
  )
}
