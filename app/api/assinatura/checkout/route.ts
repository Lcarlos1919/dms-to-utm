import { identidadeApi, erroApi } from "@/lib/api/projetos"
import { LIMITE_CHECKOUT, respostaLimite, verificarLimite } from "@/lib/rate-limit"
import { criarLinkCheckout } from "@/lib/assinatura"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const userId = await identidadeApi()
  if (!userId) return erroApi(401, "NAO_AUTORIZADO", "Entre na sua conta.")
  const limite = await verificarLimite(userId, "checkout", LIMITE_CHECKOUT)
  if (!limite.ok) return respostaLimite(limite)
  try {
    const corpo = (await request.json().catch(() => null)) as { periodo?: unknown; nivel?: unknown } | null
    const url = await criarLinkCheckout(userId, (["trimestral", "semestral"] as const).find((p) => p === corpo?.periodo) ?? "mensal", corpo?.nivel === "max" ? "max" : "pro")
    if (!url) return erroApi(503, "PAGAMENTO_INDISPONIVEL", "O pagamento não está disponível agora. Fale com o suporte.")
    return Response.json({ url })
  } catch {
    return erroApi(500, "ERRO_PAGAMENTO", "Não foi possível iniciar o pagamento. Tente novamente em instantes.")
  }
}
