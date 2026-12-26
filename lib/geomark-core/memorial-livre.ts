// Leitura de memoriais em texto corrido fora do modelo "azimute de A e distância de D até o vértice ID".
// Percorre os ângulos do texto; para cada azimute procura a distância (depois ou antes dele) e o vértice de chegada.
// Toda busca é feita em trechos de tamanho limitado, então o tempo cresce linearmente com o texto.
import { DMS_SRC, dmsToDeg, fatorParaMetros, norm360, num, rumoToAzimute } from './angulos';
import type { Segmento } from './memorial';

export interface LadosLivres { segmentos: Segmento[]; inicio?: string; avisos: string[] }

interface Angulo { ini: number; fim: number; graus: number; texto: string; valido: boolean; temSegundos: boolean; tipo: Segmento['tipo'] }
interface Lado {
  ini: number; fim: number;         // trecho do texto ocupado pelo lado, até o vértice de chegada
  angulo: Angulo; distancia: number;
  para?: string; voltaAoInicio: boolean;
  confrontante?: string;
  emMilimetros: boolean;            // "146,99 mm": erro de digitação do documento
  continuaSemMedida: boolean;       // depois da distância segue por limite ou margem até o vértice
}

const MAX_ANTES = 120;              // caracteres examinados antes do azimute (distância que vem primeiro)
const MAX_DEPOIS = 700;             // e depois dele (distância, confrontante e vértice de chegada)
const MAX_ABERTURA = 1_500;         // trecho antes do primeiro lado em que se procura o ponto inicial
const MAX_ENTRE_LADOS = 1_000;
/** Nenhum lado de imóvel chega a isso; coordenada UTM (E ≥ 100.000, N em milhões) sempre passa. */
const MAX_LADO_M = 100_000;

/** Aceita milhar com espaço ("1 520,02") e pula o número de linha do PDF que cai antes do valor ("6 52,78 m"). */
const DISTANCIA = String.raw`(?:\d{1,2}\s+(?=\d{1,2},\d+\s*m))?(\d{1,3}(?:\s\d{3})+,\d+|\d[\d.,]*\d|\d)(?!\d|[.,]\d|\s*°|\s*(?:da?m|hm)\b|\s*(?:bra[çc]a|vara|l[ée]gua|p[ée]s))\s*(?:(mm|km|quil[ôo]metros?|cm|cent[íi]metros?|m(?:etros?)?)(?![a-zà-ú]))?`;
const DIST_DEPOIS = new RegExp(String.raw`^(\s*[,;]?\s*(?:(?:e|-|–)\s+)?(?:(?:por|com|uma|a|na)\s+){0,3}(?:(?:\d{1,2}\s+)?(?:dist[âa]ncia|extens[ãa]o)\s*(?:\(m\)\s*)?(?:(?:\d{1,2}\s+)?de\s+)?)?)${DISTANCIA}`, 'i');
/** "azimute A, confrontando com X, numa distância de D": a distância só aparece depois do confrontante. */
const DIST_LONGE = new RegExp(String.raw`(?:dist[âa]ncia|extens[ãa]o)\s+de\s+${DISTANCIA}`, 'i');
const DIST_ANTES = new RegExp(String.raw`[^\d.,]${DISTANCIA}\s*,?\s*(?:e\s+(?:com\s+)?|com\s+)(?:o\s+)?azimute(?:\s+plano)?(?:\s+de)?\s*$`, 'i');

const MARCO = String.raw`(?:ponto|v[ée]rtice|marco|esta[çc][ãa]o)`;
/** "D18-P-0039", "BGH-M-CU36", "D3D-M0163", "Pt 1630", "MC358", "M-442" ou só o número "69". Não pega o começo de uma coordenada. */
const ID = String.raw`["']?((?!(?:de|do|da|e|em|com|na|no)\s)(?:[A-Z][A-Z0-9]{1,5}-\s?(?:[A-Z]{1,2}-\s?)?[A-Z]{0,2}\d{1,6}[A-Z]?|[A-Z]{1,4}\s?[-–—~]?\s?\d{1,6}[A-Z]?(?:-\d+)?|\d{1,5}|[A-Z](?![A-Za-zÀ-ú]|\s*[=:]))(?!\d|[.,]\d|\s*°))`;
const CHEGADA = new RegExp(String.raw`(?:at[ée]\s+(?:(?:encontrar|atingir|chegar)\s+)?|chega(?:-?se)?\s+)(?:(?:o|a|no|na|ao)\s+)?${MARCO}[\s.]*(?:(?:inicial\s+)?${ID})?`, 'i');
/** "segue até o ponto 2 com azimute de A e distância de D": o vértice de chegada vem antes do lado. */
const COM_AZIMUTE = /^\s*,?\s*com\s+(?:o\s+)?azimute/i;
const CHEGADA_ANTES = new RegExp(CHEGADA.source + String.raw`\s*,?\s*com\s+(?:o\s+)?azimute\s+(?:de\s+)?$`, 'i');
const MARCO_COM_ID = new RegExp(String.raw`${MARCO}\s+(?:denominad[oa]\s+)?${ID}`, 'gi');
const INICIAL = /^[^;]{0,80}?(?:inicial|in[íi]cio)/i;

const FIM_PERIMETRO = /onde\s+(?:teve|deu)\s+in[íi]cio|(?:ponto|v[ée]rtice|marco)\s+inicial|in[íi]cio\s+d[ae]|\binicia(?:-se|ndo)?\b/i;
/** O OCR perdeu o símbolo de minutos ("154°1256’"): o ângulo lido estaria truncado no grau. */
const ANGULO_TRUNCADO = /^\s?[\dlIO~]/;
const SEM_MEDIDA = /segu(?:e|indo)\s+pel[oa]\s+(?:limite|margem|divisa)/i;
/** "até encontrar o vértice 9, através dos seguintes azimutes e distâncias:" só anuncia os lados que vêm a seguir. */
const ANUNCIO = /at[ée]\s[^;]{1,120}?d[oa]s\s+seguintes\s+azimutes?/gi;
const CURVA = /\bem\s+curva\b|\bdesenvolvimento\s+de\b/i;
const CONFRONTANTE = /(?:confrontando|confinando|confronta)(?:\s+neste\s+trecho|\s+nesta\s+linha)?\s+com\s+([^;]{1,200}?)(?=\s*[,;]|\s+(?:com\s+(?:os?\s+)?(?:seguintes?\s+)?azimute|seguindo|segue)|\s*$)/i;

/** Letra solta só é nome de vértice em maiúscula: "vértice A", não "até o ponto e". */
const idLido = (s: string | undefined) => (s && !/^[a-z]$/.test(s) ? limpaId(s) : undefined);
/** "MC-02" e "MC02", "XO1" (OCR) e "X01", "01" e "1" são o mesmo marco. */
const chave = (id: string) => id.replace(/-/g, '').replace(/O(?=\d)/g, '0').replace(/(^|[A-Z])0+(?=\d)/g, '$1');
const mesmoMarco = (a?: string, b?: string) => a !== undefined && b !== undefined && chave(a) === chave(b);

/** Unifica as aspas que a extração de PDF devolve para minutos e segundos (‟ ‘ ’ ´ ″ ”). */
const normalizaAspas = (t: string) => t.replace(/[‘’‛‟′´]/g, "'").replace(/[“”″¨]/g, '"').replace(/[º˚]/g, '°')
  .replace(/((?:dist[âa]ncia|extens[ãa]o) de \d{1,4}) ?, ?(?=\d{2,3}\s*m)/gi, '$1,'); // "15, 07 metros" (OCR)

function limpaId(s: string): string {
  return s.replace(/\s+/g, '').replace(/[–—~]/g, '-').toUpperCase();
}

/** Ângulos cuja última palavra-chave antes deles é "azimute" (descarta lat/long, ângulos internos, rumos e meridianos). */
function listarAzimutes(t: string): Angulo[] {
  const re = new RegExp(`${DMS_SRC}(?:\\s*([NS])([EWO])(?![A-Za-zÀ-ú]))?|(azimute)|rumo|[âa]ngulo|deflex|latitude|longitude|\\blat\\b|\\blong\\b|meridiano|converg[êe]ncia`, 'gi');
  const azimutes: Angulo[] = [];
  let emAzimute = false;
  for (const m of t.matchAll(re)) {
    if (m[1] === undefined) { emAzimute = m[6] !== undefined; continue; }
    if (!emAzimute) continue;
    const lido = dmsToDeg(m[1], m[2], m[3]);
    // "azimute de 53°05'24\" SW": o documento chama de azimute o que é rumo
    const graus = m[4] ? rumoToAzimute(m[4], lido, m[5]) : lido;
    // Segundos iguais a 60 são arredondamento do programa que gerou o memorial ("134°59'60.00''")
    const valido = lido <= (m[4] ? 90 : 360) && Number(m[2] ?? 0) < 60 && (!m[3] || num(m[3]) <= 60);
    azimutes.push({ ini: m.index, fim: m.index + m[0].length, graus, texto: m[0].trim(), valido, temSegundos: !!m[3], tipo: m[4] ? 'rumo' : 'azimute' });
  }
  return azimutes;
}

function lerLado(t: string, a: Angulo, proximo: number): Lado | undefined {
  const depois = t.slice(a.fim, Math.min(a.fim + MAX_DEPOIS, proximo));
  if (!a.temSegundos && ANGULO_TRUNCADO.test(depois)) return undefined;
  let ini = a.ini;
  let confrontanteAntes: string | undefined;
  let resto = 0; // posição em `depois` a partir da qual se procura o vértice de chegada
  let d = DIST_DEPOIS.exec(depois);
  let valor: string, unidade: string | undefined;
  // "90°00'00\" 737,28m": sem nada entre os dois, o número só é distância se trouxer a unidade
  if (d && (/\S/.test(d[1]) || d[3])) {
    [, , valor, unidade] = d;
    resto = d[0].length;
  } else {
    const base = Math.max(0, a.ini - MAX_ANTES);
    d = DIST_ANTES.exec(t.slice(base, a.ini));
    if (d) {
      [, valor, unidade] = d;
      ini = base + d.index + 1;
    } else {
      d = DIST_LONGE.exec(depois);
      const pulado = d ? depois.slice(0, d.index) : '';
      // Se já passou por um vértice ou por uma curva, a distância é de outro trecho
      if (!d || CHEGADA.test(pulado) || CURVA.test(pulado)) return undefined;
      [, valor, unidade] = d;
      confrontanteAntes = nomeConfrontante(pulado.replace(/[\s,]*(?:e|n?uma|na|com)?\s*$/i, ''));
      resto = d.index + d[0].length;
    }
  }
  // "1,234.56" (programa em inglês): a vírgula é milhar
  const distancia = num(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(valor) ? valor.replace(/,/g, '') : valor) * fatorParaMetros(unidade);
  if (!(distancia < MAX_LADO_M)) return undefined;
  const trecho = depois.slice(resto);
  const antes = CHEGADA_ANTES.exec(t.slice(Math.max(0, ini - MAX_ANTES), ini));
  const seguinte = antes ? null : CHEGADA.exec(trecho);
  // "...; deste segue até o ponto 3 com azimute": essa chegada é do próximo lado
  const c = seguinte && COM_AZIMUTE.test(trecho.slice(seguinte.index + seguinte[0].length)) ? null : seguinte;
  const fimChegada = c ? c.index + c[0].length : 0;
  return {
    ini, fim: a.fim + resto + fimChegada, angulo: a,
    emMilimetros: /^mm$/i.test(unidade ?? ''),
    distancia,
    para: idLido(antes?.[1] ?? c?.[1]),
    voltaAoInicio: !!c && !idLido(c[1]) && INICIAL.test(trecho.slice(fimChegada)),
    confrontante: confrontanteAntes ?? (c ? nomeConfrontante(trecho.slice(0, c.index)) : undefined),
    continuaSemMedida: !!c && SEM_MEDIDA.test(trecho.slice(0, c.index)),
  };
}

function nomeConfrontante(trecho: string): string | undefined {
  const nome = CONFRONTANTE.exec(trecho)?.[1].replace(/^[\s,]+|[\s,;.]+$/g, '');
  return nome && !/^(?:os?\s+)?seguintes?\b/i.test(nome) ? nome : undefined;
}

/** Posição do "inicia-se" (ou "ponto inicial") que abre o perímetro, ou -1. */
function posicaoAbertura(t: string, primeiroLado: number): number {
  const base = Math.max(0, primeiroLado - MAX_ABERTURA);
  const inicia = t.slice(base, primeiroLado).search(/\binicia/i);
  return inicia < 0 ? -1 : base + inicia;
}

function acharInicio(t: string, primeiroLado: number): string | undefined {
  const inicia = posicaoAbertura(t, primeiroLado);
  const abertura = t.slice(inicia >= 0 ? inicia : Math.max(0, primeiroLado - MAX_ABERTURA), primeiroLado);
  const marcos = [...abertura.matchAll(MARCO_COM_ID)];
  // Com "inicia-se", vale o primeiro marco citado; sem ele, o último antes do lado ("Do vértice 68, segue...").
  const m = inicia >= 0 ? marcos[0] : marcos[marcos.length - 1];
  return m && idLido(m[1]);
}

/** O confrontante entre dois lados é do próximo ("deste, segue confrontando com X") ou do anterior ("..., confrontando com X, daí segue"). */
function confrontanteEntreLados(entre: string): { nome: string; doProximo: boolean } | undefined {
  const nome = nomeConfrontante(entre);
  if (!nome) return undefined;
  return { nome, doProximo: /dest[ea]|da[íi]\s|segue|seguindo/i.test(entre.slice(0, entre.search(CONFRONTANTE))) };
}

/** Vértice alcançado entre dois lados lidos: um trecho sem medidas (rio, curva, limite) ou um lado ilegível. */
function chegadaEntreLados(trecho: string): { para?: string; semMedida: boolean } | undefined {
  const entre = trecho.replace(ANUNCIO, '');
  const chegadas = [...entre.matchAll(new RegExp(CHEGADA.source, 'gi'))];
  const ultima = chegadas[chegadas.length - 1];
  if (!ultima) return undefined;
  if (COM_AZIMUTE.test(entre.slice(ultima.index + ultima[0].length))) return undefined;
  return { para: idLido(ultima[1]), semMedida: !/azimute/i.test(entre.slice(0, ultima.index)) };
}

/** Voltar ao nome do marco inicial só encerra o perímetro se a geometria também voltar (um "P-001" mal lido não encerra). */
const MAX_ERRO_RELATIVO_FECHO = 0.1;
function voltouAoInicio(lados: Lado[]): boolean {
  const soma = lados.reduce((s, l) => {
    const rad = (l.angulo.graus * Math.PI) / 180;
    return { x: s.x + l.distancia * Math.sin(rad), y: s.y + l.distancia * Math.cos(rad), per: s.per + l.distancia };
  }, { x: 0, y: 0, per: 0 });
  return Math.hypot(soma.x, soma.y) <= soma.per * MAX_ERRO_RELATIVO_FECHO;
}

/** Separa os lados do primeiro perímetro e diz onde ele acaba. */
function primeiroPerimetro(t: string, azimutes: Angulo[], inicioDe: (l: Lado) => string | undefined) {
  const lados: Lado[] = [];
  let inicio: string | undefined;
  for (let i = 0; i < azimutes.length; i++) {
    const lado = lerLado(t, azimutes[i], azimutes[i + 1]?.ini ?? t.length);
    if (!lado) continue;
    const anterior = lados[lados.length - 1];
    if (!anterior) inicio = inicioDe(lado);
    else {
      const fechou = anterior.voltaAoInicio || (mesmoMarco(anterior.para, inicio) && voltouAoInicio(lados));
      if (fechou || FIM_PERIMETRO.test(t.slice(anterior.fim, Math.min(lado.ini, anterior.fim + MAX_ENTRE_LADOS)).replace(ANUNCIO, '')))
        return { lados, inicio, fim: anterior.fim, haOutro: true };
    }
    lados.push(lado);
  }
  const ultimo = lados[lados.length - 1];
  const fechou = ultimo && (ultimo.voltaAoInicio || mesmoMarco(ultimo.para, inicio));
  return { lados, inicio, fim: fechou ? ultimo.fim : t.length, haOutro: false };
}

export function lerLadosLivres(texto: string, maxSegmentos: number): LadosLivres {
  const t = normalizaAspas(texto);
  const azimutes = listarAzimutes(t).slice(0, maxSegmentos);
  const { lados, inicio, fim, haOutro } = primeiroPerimetro(t, azimutes, l => acharInicio(t, l.ini));
  const avisos: string[] = [];
  if (!lados.length) return { segmentos: [], avisos };

  const abertura = posicaoAbertura(t, lados[0].ini);
  const ini = abertura >= 0 ? abertura : lados[0].ini;
  const segmentos: Segmento[] = [];
  let semNome = 0, semMedida = 0, zeros = 0;
  let atual = inicio ?? '';
  lados.forEach((l, i) => {
    const entre = i ? t.slice(lados[i - 1].fim, l.ini) : t.slice(ini, l.ini);
    const salto = chegadaEntreLados(entre);
    if (salto?.para) atual = salto.para;
    if (l.continuaSemMedida || salto?.semMedida || (i && CURVA.test(entre))) semMedida++;
    const conf = confrontanteEntreLados(entre.slice(-MAX_ENTRE_LADOS));
    if (conf && !conf.doProximo && i) segmentos[i - 1] = { ...segmentos[i - 1], confrontante: segmentos[i - 1].confrontante ?? conf.nome };
    const para = mesmoMarco(l.para, inicio) ? inicio! : l.para ?? (l.voltaAoInicio && inicio ? inicio : `SEM-NOME-${++semNome}`);
    if (l.distancia === 0) zeros++;
    if (l.emMilimetros) avisos.push(`Segmento ${atual}→${para}: o memorial traz a distância em "mm"; lida como ${l.distancia} metros, conferir.`);
    if (!l.angulo.valido || !(l.distancia >= 0)) avisos.push(`Segmento ${atual}→${para}: valor suspeito (${l.angulo.texto}, ${l.distancia} m)`);
    segmentos.push({
      de: atual, para, azimute: norm360(l.angulo.graus), azimuteTexto: l.angulo.texto, tipo: l.angulo.tipo,
      distancia: l.distancia, confrontante: l.confrontante ?? (conf?.doProximo ? conf.nome : undefined),
    });
    atual = para;
  });

  // Conta também a palavra "azimute" (no singular): pega o lado cujo símbolo de grau se perdeu no OCR.
  const comAngulo = azimutes.filter(a => a.fim > ini && a.ini < fim).length;
  const palavras = (t.slice(ini, fim).match(/azimute(?!s)/gi) ?? []).length;
  const vistos = Math.max(comAngulo, palavras);
  if (vistos > segmentos.length) avisos.push(`Foram vistos ${vistos} azimutes no perímetro, mas lidos ${segmentos.length} lados: conferir a tabela.`);
  if (haOutro) avisos.push('O documento parece ter mais de um perímetro: só o primeiro foi lido.');
  if (semMedida) avisos.push(`Há ${semMedida} trecho(s) sem azimute e distância (curva, rio ou limite) que não entraram na tabela: o polígono fica incompleto.`);
  if (zeros) avisos.push(`${zeros} lado(s) com distância zero no memorial (vértices praticamente iguais).`);
  if (semNome) avisos.push(`${semNome} vértice(s) sem nome no memorial receberam um nome provisório (SEM-NOME-n).`);
  return { segmentos, inicio, avisos };
}
