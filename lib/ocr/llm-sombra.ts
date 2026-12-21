// LLM em sombra (teste/registro): relê o texto do memorial e devolve o que o modelo extraiu + métricas.
// NUNCA altera a leitura do usuário. Desligado por padrão (LLM_SOMBRA=on liga).
//
// LGPD: planos gratuitos de LLM podem treinar com o que recebem. Por isso o texto só é enviado quando
// LLM_SOMBRA=on E (o dono do projeto está em LLM_SOMBRA_USUARIOS, lista de ids separados por vírgula).
// Provedores: "gemini" (padrão, usa GEMINI_API_KEY) ou "openai" (qualquer API compatível, ex.: freellmapi:
// LLM_SOMBRA_URL=http://host:3001/v1, LLM_SOMBRA_KEY, LLM_SOMBRA_MODEL).

import { lerRespostaLLM, montarPrompt, type LeituraLLM } from "@/lib/geomark-core/auditoria-llm"

const TEMPO_MS = 40_000

export interface ResultadoSombra {
  provedor: string
  modelo: string
  leitura: LeituraLLM | null
  tokensEntrada: number | null
  tokensSaida: number | null
  ms: number
  erro?: string
}

export function llmSombraAtivo(userId?: string | null): boolean {
  if (process.env.LLM_SOMBRA?.trim().toLowerCase() !== "on") return false
  const lista = (process.env.LLM_SOMBRA_USUARIOS ?? "").split(",").map((s) => s.trim()).filter(Boolean)
  return Boolean(userId) && lista.includes(userId as string)
}

function provedor() {
  return process.env.LLM_SOMBRA_PROVEDOR?.trim().toLowerCase() === "openai" ? "openai" : "gemini"
}

export async function lerComLLMSombra(texto: string): Promise<ResultadoSombra> {
  const prov = provedor()
  const modelo = process.env.LLM_SOMBRA_MODELO?.trim() || (prov === "gemini" ? "gemini-flash-lite-latest" : "auto")
  const ini = Date.now()
  const base = { provedor: prov, modelo, leitura: null, tokensEntrada: null, tokensSaida: null }
  try {
    const prompt = montarPrompt(texto)
    let resposta = ""
    let tin: number | null = null
    let tout: number | null = null
    if (prov === "gemini") {
      const chave = process.env.GEMINI_API_KEY?.trim()
      if (!chave) throw new Error("GEMINI_API_KEY ausente")
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-goog-api-key": chave },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 8192, responseMimeType: "application/json", thinkingConfig: { thinkingBudget: 0 } },
        }),
        signal: AbortSignal.timeout(TEMPO_MS),
      })
      if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`)
      const j = await r.json()
      resposta = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? ""
      tin = j?.usageMetadata?.promptTokenCount ?? null
      tout = j?.usageMetadata?.candidatesTokenCount ?? null
    } else {
      const url = process.env.LLM_SOMBRA_URL?.trim().replace(/\/$/, "")
      if (!url) throw new Error("LLM_SOMBRA_URL ausente")
      const chave = process.env.LLM_SOMBRA_KEY?.trim()
      const r = await fetch(`${url}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(chave ? { Authorization: `Bearer ${chave}` } : {}) },
        body: JSON.stringify({ model: modelo, temperature: 0, max_tokens: 8192, messages: [{ role: "user", content: prompt }] }),
        signal: AbortSignal.timeout(TEMPO_MS),
      })
      if (!r.ok) throw new Error(`LLM HTTP ${r.status}`)
      const j = await r.json()
      resposta = j?.choices?.[0]?.message?.content ?? ""
      tin = j?.usage?.prompt_tokens ?? null
      tout = j?.usage?.completion_tokens ?? null
    }
    const leitura = lerRespostaLLM(resposta)
    return { ...base, leitura, tokensEntrada: tin, tokensSaida: tout, ms: Date.now() - ini, ...(leitura ? {} : { erro: "resposta fora do formato JSON" }) }
  } catch (e) {
    return { ...base, ms: Date.now() - ini, erro: e instanceof Error ? e.message.slice(0, 200) : "falha" }
  }
}
