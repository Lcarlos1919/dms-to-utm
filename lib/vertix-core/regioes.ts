// Regiões atendidas: fusos UTM, órgão fundiário e se há base fundiária estadual integrada.
// RO tem base (SIGLO/SEDAM + SIGEF). MT e PA: fuso e avisos corretos; encaixe automático de lote ainda não existe
// (INTERMAT e ITERPA não publicam camada por lote/gleba): o usuário informa o ponto ou a coordenada.
export type UfAtendida = "RO" | "MT" | "PA"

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
  return regiaoDaUf(uf)?.fusoComum ?? padrao
}

/** Avisos sobre o fuso: estado com mais de um fuso sem declaração, ou fuso declarado fora do estado. */
export function avisosDeFuso(uf: string | null | undefined, fuso: number, declarado: boolean): string[] {
  const r = regiaoDaUf(uf)
  if (!r) return []
  if (!r.fusos.includes(fuso)) {
    return [`O fuso ${fuso} (meridiano central ${meridianoCentral(fuso)}°) não é o usual em ${r.nome} (fusos ${r.fusos.join(", ")}): confira.`]
  }
  if (!declarado && r.fusos.length > 1) {
    const mc = r.fusos.map((f) => `${f} (${meridianoCentral(f)}°)`).join(", ")
    return [`${r.nome} atravessa os fusos ${mc}. Usado o ${fuso}, o mais comum; confirme pelo município ou pela coordenada.`]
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
  return `Ainda não há base fundiária integrada para ${r?.nome ?? uf} (${orgao}). Informe o ponto no mapa ou a coordenada UTM de um vértice.`
}
