/** Regras puras do limite por usuário (sem banco), para poder testar. */
export type Limite = { porHora: number; porDia: number }

/** Rotas que gastam OCR (Azure, Gemini, Vision). */
export const LIMITE_OCR: Limite = { porHora: 15, porDia: 60 }
/** Mapa da base fundiária: cada arrastar/zoom faz uma consulta; teto folgado, só barra raspagem. */
export const LIMITE_BASE_FUNDIARIA: Limite = { porHora: 300, porDia: 2000 }
/** Geração de link de checkout (chama a Cakto). */
export const LIMITE_CHECKOUT: Limite = { porHora: 20, porDia: 60 }
/** Exportações (DXF/XLSX/KML/laudo PDF/ZIP) gastam CPU e leem o banco. */
export const LIMITE_EXPORTAR: Limite = { porHora: 120, porDia: 600 }

export type ResultadoLimite = { ok: true } | { ok: false; mensagem: string; retryAfter: number }

/** Decide com base nas contagens já feitas (a tentativa atual ainda não está incluída). */
export function decidirLimite(hora: number, dia: number, limite: Limite): ResultadoLimite {
  if (hora >= limite.porHora) {
    return { ok: false, retryAfter: 3600, mensagem: "Muitas consultas em pouco tempo. Aguarde cerca de uma hora e tente de novo." }
  }
  if (dia >= limite.porDia) {
    return { ok: false, retryAfter: 86400, mensagem: "Você atingiu o limite diário de uso desta função. Tente novamente amanhã ou fale com o suporte." }
  }
  return { ok: true }
}
