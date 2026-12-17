// Regiões atendidas: fusos UTM, órgão fundiário e se há base fundiária estadual integrada.
// RO tem base (SIGLO/SEDAM + SIGEF). MT e PA: fuso e avisos corretos; encaixe automático de lote ainda não existe
// (INTERMAT e ITERPA não publicam camada por lote/gleba): o usuário informa o ponto ou a coordenada.
export type UfAtendida = "RO" | "MT" | "PA"
/** Qualquer UF do Brasil: a regra de fuso/datum é dado (tabela abaixo), não código por estado. */
export type UfBrasil = keyof typeof EXTENSAO_UF

export interface Regiao {
  uf: UfAtendida
  nome: string
  /** Fusos UTM (hemisfério sul, SIRGAS 2000) que o estado atravessa. Meridiano central = 6 × fuso − 183. */
  fusos: number[]
  /** Fuso mais comum, usado só como sugestão (nunca em silêncio). */
  fusoComum: number
  orgaoFundiario: string
  /** Centro do mapa [lat, lon]. */
  centro: [number, number]
  baseFundiaria: boolean
}

export const REGIOES: Record<UfAtendida, Regiao> = {
  RO: { uf: "RO", nome: "Rondônia", fusos: [20], fusoComum: 20, orgaoFundiario: "INCRA/SEDAM (SIGLO)", centro: [-10.9, -62.9], baseFundiaria: true },
  MT: { uf: "MT", nome: "Mato Grosso", fusos: [20, 21, 22], fusoComum: 21, orgaoFundiario: "INTERMAT e INCRA (SIGEF)", centro: [-13.0, -56.0], baseFundiaria: false },
  PA: { uf: "PA", nome: "Pará", fusos: [21, 22, 23], fusoComum: 22, orgaoFundiario: "ITERPA e INCRA (SIGEF)", centro: [-4.5, -52.0], baseFundiaria: false },
}

export const meridianoCentral = (fuso: number) => 6 * fuso - 183
export const fusoDaLongitude = (lon: number) => Math.floor((lon + 180) / 6) + 1

export function regiaoDaUf(uf?: string | null): Regiao | undefined {
  const k = (uf ?? "").trim().toUpperCase()
  return k in REGIOES ? REGIOES[k as UfAtendida] : undefined
}

/** Fuso sugerido quando o memorial não declara: o do estado se for único, senão o mais comum (com aviso à parte). */
export function fusoSugerido(uf: string | null | undefined, padrao: number): number {
  return fusoComumDaUf(uf) ?? padrao
}

/** Avisos sobre o fuso: estado com mais de um fuso sem declaração, ou fuso declarado fora do estado. */
export function avisosDeFuso(uf: string | null | undefined, fuso: number, declarado: boolean): string[] {
  const fusos = fusosDaUf(uf)
  if (!fusos.length) return []
  const k = (uf ?? "").trim().toUpperCase()
  const nome = EXTENSAO_UF[k as UfBrasil].nome
  if (!fusos.includes(fuso)) {
    return [`O fuso ${fuso} (meridiano central ${meridianoCentral(fuso)}°) não é o usual em ${nome} (fusos ${fusos.join(", ")}): confira.`]
  }
  if (!declarado && fusos.length > 1) {
    const mc = fusos.map((f) => `${f} (${meridianoCentral(f)}°)`).join(", ")
    return [`${nome} atravessa os fusos ${mc}. Usado o ${fuso}, o mais comum; confirme pelo município ou pela coordenada.`]
  }
  return []
}

/** A base fundiária integrada cobre este estado? UF desconhecida: tenta (comportamento anterior). */
export function baseCobreUf(uf?: string | null): boolean {
  const r = regiaoDaUf(uf)
  if (r) return r.baseFundiaria
  return !(uf ?? "").trim()
}

export function motivoSemBase(uf: string): string {
  const r = regiaoDaUf(uf)
  const orgao = r?.orgaoFundiario ?? "o órgão fundiário do estado"
  return `Ainda não há base fundiária integrada para ${r?.nome ?? uf} (${orgao}). O encaixe automático por número de lote só existe em Rondônia; no mapa, ative as linhas SIGEF (INCRA) para conferir as parcelas certificadas. Informe o ponto no mapa ou a coordenada UTM de um vértice.`
}

// ---------------------------------------------------------------------------------------------------------------------
// Brasil inteiro como DADO. Extensão em longitude de cada UF (graus, aproximada, IBGE): o conjunto de fusos UTM sai daqui,
// então entrar em um estado novo não exige código. Fuso n cobre de 6n−186 a 6n−180 (meridiano central 6n−183).
// Conferir com o IBGE antes de afirmar "fuso único" ao usuário; o sistema só SUGERE e pergunta quando há mais de um.
// ---------------------------------------------------------------------------------------------------------------------
export const EXTENSAO_UF = {
  AC: { nome: "Acre", lonMin: -73.99, lonMax: -66.62 }, AL: { nome: "Alagoas", lonMin: -38.24, lonMax: -35.15 },
  AP: { nome: "Amapá", lonMin: -54.88, lonMax: -49.88 }, AM: { nome: "Amazonas", lonMin: -73.8, lonMax: -56.1 },
  BA: { nome: "Bahia", lonMin: -46.62, lonMax: -37.34 }, CE: { nome: "Ceará", lonMin: -41.42, lonMax: -37.25 },
  DF: { nome: "Distrito Federal", lonMin: -48.29, lonMax: -47.31 }, ES: { nome: "Espírito Santo", lonMin: -41.88, lonMax: -39.68 },
  GO: { nome: "Goiás", lonMin: -53.25, lonMax: -45.91 }, MA: { nome: "Maranhão", lonMin: -48.75, lonMax: -41.8 },
  MT: { nome: "Mato Grosso", lonMin: -61.63, lonMax: -50.22 }, MS: { nome: "Mato Grosso do Sul", lonMin: -58.17, lonMax: -50.92 },
  MG: { nome: "Minas Gerais", lonMin: -51.05, lonMax: -39.86 }, PA: { nome: "Pará", lonMin: -58.9, lonMax: -46.06 },
  PB: { nome: "Paraíba", lonMin: -38.77, lonMax: -34.79 }, PR: { nome: "Paraná", lonMin: -54.62, lonMax: -48.02 },
  PE: { nome: "Pernambuco", lonMin: -41.36, lonMax: -32.39 }, PI: { nome: "Piauí", lonMin: -45.99, lonMax: -40.37 },
  RJ: { nome: "Rio de Janeiro", lonMin: -44.89, lonMax: -40.96 }, RN: { nome: "Rio Grande do Norte", lonMin: -38.58, lonMax: -34.97 },
  RS: { nome: "Rio Grande do Sul", lonMin: -57.64, lonMax: -49.69 }, RO: { nome: "Rondônia", lonMin: -66.81, lonMax: -59.77 },
  RR: { nome: "Roraima", lonMin: -64.82, lonMax: -58.89 }, SC: { nome: "Santa Catarina", lonMin: -53.84, lonMax: -48.36 },
  SP: { nome: "São Paulo", lonMin: -53.11, lonMax: -44.16 }, SE: { nome: "Sergipe", lonMin: -38.25, lonMax: -36.39 },
  TO: { nome: "Tocantins", lonMin: -50.74, lonMax: -45.7 },
} as const

/** Fusos que a extensão da UF toca (ordem crescente). RO usa só os fusos de uso real (as pontas em 19 e 21 são marginais). */
export function fusosDaUf(uf?: string | null): number[] {
  const k = (uf ?? "").trim().toUpperCase()
  if (!(k in EXTENSAO_UF)) return []
  if (k in REGIOES) return REGIOES[k as UfAtendida].fusos
  const e = EXTENSAO_UF[k as UfBrasil]
  const out: number[] = []
  for (let f = fusoDaLongitude(e.lonMin); f <= fusoDaLongitude(e.lonMax); f++) out.push(f)
  return out
}

/** Fuso mais provável: o do meio da extensão da UF (só sugestão). */
export function fusoComumDaUf(uf?: string | null): number | undefined {
  const k = (uf ?? "").trim().toUpperCase()
  if (k in REGIOES) return REGIOES[k as UfAtendida].fusoComum
  if (!(k in EXTENSAO_UF)) return undefined
  const e = EXTENSAO_UF[k as UfBrasil]
  return fusoDaLongitude((e.lonMin + e.lonMax) / 2)
}
