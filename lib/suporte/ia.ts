// Assistente de suporte: respostas prontas (FAQ) primeiro; Gemini só como segunda via, limitado ao texto do FAQ.
// Se não houver resposta segura, escala para a equipe. Nunca recebe dados de outras contas.

export const PREFIXO_IA = "🤖 Assistente GeoMark: "
export const MARCA_ESCALADO = "Encaminhei sua dúvida para a equipe"

export const MENSAGEM_ESCALADO =
  `${PREFIXO_IA}${MARCA_ESCALADO}. Você receberá a resposta aqui no chat em breve.`

type Faq = { id: string; palavras: RegExp[]; resposta: string }

const FAQ: Faq[] = [
  {
    id: "planos",
    palavras: [/\bplano/, /\bpro\b/, /\bmax\b/, /gratis|gratuito/, /\bpre[cç]o|valor|quanto custa|mensalidade/],
    resposta:
      "Temos 3 planos: Grátis (3 memoriais no total), Pro (100 memoriais por mês no mensal, 120 no trimestral e 160 no semestral; R$ 69,99/mês) e Max (500 memoriais por mês). Você assina ou muda de plano na página de planos dentro do app.",
  },
  {
    id: "limite",
    palavras: [/limite/, /acabou|esgot|atingi|cota/, /quantos memoriais/],
    resposta:
      "O plano Grátis permite 3 memoriais no total. Pro permite 100 por mês (120 no trimestral e 160 no semestral) e Max 500 por mês, com o contador zerando a cada mês. Para continuar depois de atingir o limite, mude de plano na página de planos.",
  },
  {
    id: "cobranca",
    palavras: [/cancel/, /reembolso|estorno/, /cobran[cç]a|cobrou|fatura|pagamento|assinatura|cart[aã]o|pix/],
    resposta:
      "A cobrança é feita pela Cakto. Para cancelar ou ver pagamentos, use o e-mail de compra da Cakto. Se o pagamento foi aprovado e o plano não liberou, aguarde alguns minutos e atualize a página.",
  },
  {
    id: "formatos",
    palavras: [/formato|exportar|baixar|download|xlsx|excel|dxf|autocad|kml|google earth/],
    resposta:
      "Cada memorial pronto pode ser baixado em XLSX (planilha com vértices e coordenadas), DXF (CAD) e KML (Google Earth). Abra o projeto e use os botões de download.",
  },
  {
    id: "leitura",
    palavras: [/pdf/, /memorial/, /enviar|upload|subir|anexar/, /ler|leitura|reconhec|n[aã]o leu|processando|rascunho|erro/],
    resposta:
      "Envie o memorial em PDF (SIGEF/INCRA, texto ou escaneado) na tela inicial. A leitura leva alguns instantes. Se ficar em rascunho ou com erro, revise os vértices no projeto ou aguarde: reprocessamos automaticamente. Se persistir, diga o nome do projeto e a equipe verifica.",
  },
  {
    id: "datum",
    palavras: [/datum|sirgas|sad ?69|fuso|utm|coordenada|azimute/],
    resposta:
      "Os memoriais por coordenadas são lidos com o datum e o fuso informados no documento. Em memoriais por azimute e distância, confirme o datum e o fuso na revisão do projeto, pois eles definem as coordenadas finais.",
  },
  {
    id: "conta",
    palavras: [/senha/, /login|entrar|acesso|conta|e-?mail/],
    resposta:
      "O login é feito pela tela de entrada com seu e-mail. Se esqueceu a senha, use 'Esqueci minha senha' nessa tela.",
  },
]

const normalizar = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")

/** Resposta pronta quando a mensagem casa claramente com um tema; senão null. */
export function respostaDoFaq(mensagem: string): string | null {
  const texto = normalizar(mensagem)
  let melhor: { faq: Faq; pontos: number } | null = null
  for (const faq of FAQ) {
    const pontos = faq.palavras.filter((p) => p.test(texto)).length
    if (pontos > 0 && (!melhor || pontos > melhor.pontos)) melhor = { faq, pontos }
  }
  // Pede humano explicitamente: não responde.
  if (/\b(atendente|humano|pessoa|falar com)\b/.test(texto)) return null
  return melhor ? PREFIXO_IA + melhor.faq.resposta : null
}

async function respostaGemini(mensagem: string): Promise<string | null> {
  const chave = process.env.GEMINI_API_KEY?.trim()
  if (!chave) return null
  const base = FAQ.map((f) => `- ${f.resposta}`).join("\n")
  const sistema =
    "Você é o suporte do GeoMark, app que transforma memorial descritivo em PDF em XLSX, DXF e KML. " +
    "Responda em português, em até 3 frases, usando SOMENTE a base abaixo. " +
    "Se a base não responder com segurança, ou o assunto for cobrança específica, bug, conta de alguém ou dado pessoal, responda exatamente: ESCALAR\n\nBase:\n" + base
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_SUPORTE_MODEL?.trim() || "gemini-flash-lite-latest"}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-goog-api-key": chave },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: [{ role: "user", parts: [{ text: mensagem.slice(0, 1000) }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 300, thinkingConfig: { thinkingBudget: 0 } },
        }),
        signal: AbortSignal.timeout(8000),
      },
    )
    if (!r.ok) return null
    const json = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
    const texto = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim()
    if (!texto || /ESCALAR/i.test(texto)) return null
    return PREFIXO_IA + texto.slice(0, 900)
  } catch {
    return null
  }
}

/** Devolve a resposta do assistente ou a mensagem de escalonamento. */
export async function responderSuporte(mensagem: string): Promise<{ texto: string; escalado: boolean }> {
  const pronta = respostaDoFaq(mensagem)
  if (pronta) return { texto: pronta, escalado: false }
  const ia = /\b(atendente|humano|pessoa)\b/.test(normalizar(mensagem)) ? null : await respostaGemini(mensagem)
  if (ia) return { texto: ia, escalado: false }
  return { texto: MENSAGEM_ESCALADO, escalado: true }
}

export const foiEscalado = (mensagem: string) => mensagem.includes(MARCA_ESCALADO)
