import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { processMemorial } from "@/lib/engine"
import { LEITOR_ATUALIZADO_EM } from "@/lib/projects/leitor-versao"

/**
 * Data da última melhoria na leitura dos memoriais. Projetos não prontos e não revisados pelo usuário, que não foram
 * tocados depois dela, são relidos sozinhos (cron diário ou botão do admin). Ao melhorar o leitor de novo, atualize esta data.
 */
export { LEITOR_ATUALIZADO_EM }

export interface ResultadoLote {
  candidatos: number
  tentados: number
  prontos: number
  revisao: number
  falhas: number
  /** Ainda sobram projetos para ler: rodar de novo. */
  restantes: number
}

interface Candidato {
  id: string
  user_id: string
  status: string
  azimute_dados: { revisadoEm?: string | null } | null
}

/**
 * Relê os memoriais que ficaram sem processar ou incompletos, sem pedir novo upload.
 * - Só projetos `draft` ou `error` (nunca `ready`, nunca `processing` em andamento).
 * - Pula os que o usuário já revisou e confirmou (`revisadoEm`), para não descartar edições.
 * - Sem `forcar`, pula os já relidos depois de LEITOR_ATUALIZADO_EM (evita pagar OCR toda noite pelo mesmo arquivo ruim).
 */
export async function reprocessarPendentes(opcoes: { limite?: number; tempoMs?: number; forcar?: boolean } = {}): Promise<ResultadoLote> {
  const limite = Math.min(Math.max(opcoes.limite ?? 8, 1), 50)
  const tempoMs = opcoes.tempoMs ?? 40_000
  const inicio = Date.now()

  let consulta = createAdminClient()
    .from("projects")
    .select("id,user_id,status,azimute_dados")
    .in("status", ["draft", "error"])
    .not("source_pdf_path", "is", null)
    .order("updated_at", { ascending: true })
    .limit(200)
  // Sem forçar: só o que não foi relido depois da melhoria. Forçando (admin): tudo, menos o que acabou de ser tentado neste lote.
  consulta = consulta.lt("updated_at", opcoes.forcar ? new Date(Date.now() - 90_000).toISOString() : LEITOR_ATUALIZADO_EM)
  const { data, error } = await consulta
  if (error) throw new Error("Não foi possível listar os projetos pendentes.")

  const fila = ((data ?? []) as Candidato[]).filter((p) => !p.azimute_dados?.revisadoEm)
  const r: ResultadoLote = { candidatos: fila.length, tentados: 0, prontos: 0, revisao: 0, falhas: 0, restantes: 0 }

  for (const p of fila) {
    if (r.tentados >= limite || Date.now() - inicio > tempoMs) break
    r.tentados++
    try {
      const x = await processMemorial(p.id, p.user_id)
      if (!x.ok) {
        r.falhas++
        await marcarTentativa(p.id)
      }
      else if ("azimute" in x ? x.etapa === "pronto" : true) r.prontos++
      else r.revisao++
    } catch {
      r.falhas++
      await marcarTentativa(p.id)
    }
  }
  r.restantes = Math.max(0, fila.length - r.tentados)
  return r
}

/** Falha antes de gravar nada: marca a tentativa para o projeto não travar o começo da fila. */
async function marcarTentativa(id: string) {
  await createAdminClient().from("projects").update({ updated_at: new Date().toISOString() }).eq("id", id)
}
