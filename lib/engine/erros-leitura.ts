import "server-only"

import { createHash } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/server"
import type { Diagnostico } from "@/lib/engine/diagnostico"
import { sanitizarContagens } from "@/lib/engine/erros-leitura-resumo"
import { LEITOR_ATUALIZADO_EM } from "@/lib/projects/leitor-versao"

/**
 * Registra na base de erros (tabela erros_leitura) um memorial que falhou, sem dados pessoais:
 * sem user_id, nome de arquivo ou texto; só código, etapa, contagens numéricas e versão do leitor.
 * Nunca derruba o processamento: se a tabela (migração 020) não existir, só registra no log.
 */
export async function registrarErroLeitura(projectId: string, memorialType: string | null, codigo: string, diagnostico: Diagnostico) {
  try {
    const eventosErro = diagnostico.eventos.filter((e) => e.nivel === "erro" && e.etapa !== "erro")
    const ultimo = eventosErro.at(-1)
    const contagens = sanitizarContagens(eventosErro.map((e) => e.dados?.contagens).filter(Boolean).at(-1))
    const projetoRef = createHash("sha256").update(projectId).digest("hex").slice(0, 16)
    const { error } = await createAdminClient().from("erros_leitura").upsert(
      {
        projeto_ref: projetoRef,
        memorial_type: memorialType,
        codigo,
        etapa: ultimo?.etapa ?? null,
        contagens,
        leitor_versao: LEITOR_ATUALIZADO_EM,
      },
      { onConflict: "projeto_ref,codigo" },
    )
    if (error) console.error("[erros_leitura] falha ao gravar", JSON.stringify({ erro: error.message }))
  } catch (erro) {
    console.error("[erros_leitura] exceção ao gravar", JSON.stringify({ erro: String(erro) }))
  }
}
