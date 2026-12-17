// Correlação município/estado × UF: descobre de qual UF é o memorial pelo que o texto cita (nome do estado, "Cidade-UF" ou só o
// município), sem rede: os 5.571 municípios do IBGE são dado (municipios-dados.ts). Nome de município que existe em mais de
// uma UF só conta como pista fraca para a UF que outras pistas já indicam.
import { EXTENSAO_UF, type UfBrasil } from './regioes';
import { MUNICIPIOS_POR_UF } from './municipios-dados';

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/['’´`]/g, '');

let INDICE: Map<string, string[]> | undefined;
function indice(): Map<string, string[]> {
  if (INDICE) return INDICE;
  const m = new Map<string, string[]>();
  for (const [uf, lista] of Object.entries(MUNICIPIOS_POR_UF)) {
    for (const nome of lista.split('|')) {
      const ufs = m.get(nome);
      if (ufs) ufs.push(uf); else m.set(nome, [uf]);
    }
  }
  return (INDICE = m);
}

export interface PistaUf { uf: UfBrasil; peso: number; pistas: string[] }

const CONTEXTO_MUNICIPIO = /^(MUNICIPIO|MUNICIPIOS|CIDADE|PREFEITURA|COMARCA|DISTRITO|SUBAREA|BAIRRO)$/;

/** UFs que o texto indica, da mais provável para a menos: estado por extenso, "Cidade-UF" e município (IBGE). */
export function ufsCitadas(texto: string): PistaUf[] {
  const T = sem(texto).replace(/\s+/g, ' ');
  const pontos = new Map<UfBrasil, PistaUf>();
  const somar = (uf: string, peso: number, pista: string) => {
    const k = uf as UfBrasil;
    const p = pontos.get(k) ?? { uf: k, peso: 0, pistas: [] };
    p.peso += peso;
    if (p.pistas.length < 4 && !p.pistas.includes(pista)) p.pistas.push(pista);
    pontos.set(k, p);
  };

  // 1) estado por extenso e "CIDADE - UF"
  for (const uf of Object.keys(EXTENSAO_UF) as UfBrasil[]) {
    const nome = sem(EXTENSAO_UF[uf].nome);
    // "PARA" e "ACRE" são palavras comuns ("segue para o norte", "10 acres"): só valem com "Estado de/do/da" ou "Cidade-UF".
    const palavraComum = uf === 'PA' || uf === 'AC';
    const porNome = palavraComum ? 0 : (T.match(new RegExp(`\\b${nome}\\b`, 'g')) ?? []).length;
    const comEstado = (T.match(new RegExp(`\\bESTADO D[EOA] ${nome}\\b`, 'g')) ?? []).length;
    if (porNome || comEstado) somar(uf, porNome + 3 * comEstado, `estado ${EXTENSAO_UF[uf].nome}`);
    const porSigla = (T.match(new RegExp(`[A-Z]{3,}\\s*[-/]\\s*${uf}\\b`, 'g')) ?? []).length;
    if (porSigla) somar(uf, 2 * porSigla, `"…-${uf}"`);
  }

  // 2) municípios: n-gramas do texto contra o índice do IBGE
  const palavras = T.split(/[^A-Z0-9]+/).filter(Boolean);
  const idx = indice();
  const achados: { nome: string; ufs: string[]; contexto: boolean }[] = [];
  for (let i = 0; i < palavras.length; i++) {
    for (let n = 1; n <= 5 && i + n <= palavras.length; n++) {
      const nome = palavras.slice(i, i + n).join(' ');
      const ufs = idx.get(nome);
      if (!ufs) continue;
      const antes = palavras.slice(Math.max(0, i - 4), i);
      const contexto = antes.some((p) => CONTEXTO_MUNICIPIO.test(p));
      if (!contexto && nome.length < 7) continue; // nome curto e comum ("SALTO", "ALTO") só vale com "município de"
      achados.push({ nome, ufs, contexto });
    }
  }
  const explicitas = new Set(pontos.keys());
  for (const a of achados) {
    const base = a.contexto ? 3 : 1;
    if (a.ufs.length === 1) somar(a.ufs[0], base, `município ${a.nome}`);
    else {
      const doConhecido = a.ufs.filter((u) => explicitas.has(u as UfBrasil));
      if (doConhecido.length === 1) somar(doConhecido[0], base, `município ${a.nome}`);
    }
  }
  return [...pontos.values()].sort((a, b) => b.peso - a.peso);
}
