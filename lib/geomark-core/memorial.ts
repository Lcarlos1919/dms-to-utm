import { DMS_SRC, dmsToDeg, norm360, num, rumoToAzimute } from './angulos';
import { conferirPoligonal, lerTabelaPerimetro, lerTabelaTolerante, sugerirCorrecaoDigito, type Conferencia } from './tabela';
import { normalizarOcr } from './ocr-normalizar';
import { lerDeflexoes } from './deflexao';
import { lerLadosLivres } from './memorial-livre';
import { refinarLeitura, type DiagnosticoLeitura } from './camadas';

export interface Segmento {
  de: string;
  para: string;
  azimute: number;       // graus decimais (0..360), já convertido de rumo se preciso
  azimuteTexto: string;  // como estava no memorial (para a tabela de revisão)
  tipo: 'azimute' | 'rumo';
  distancia: number;     // metros
  confrontante?: string;
}
export interface MemorialLido {
  imovel?: string; lote?: string; gleba?: string; nomeGleba?: string;
  municipio?: string; uf?: string;
  /** Município citado no carimbo "OBSERVAÇÃO: após a data X o imóvel passou a pertencer ao município de Y" (quando existe). */
  municipioCarimbo?: string;
  areaHa?: number; perimetroM?: number;
  inicio?: string;
  /** Coordenada geográfica (lat/lon) de cada vértice que o memorial declara. */
  coordenadas?: Record<string, { lat: number; lon: number }>;
  segmentos: Segmento[];
  /** Conferência da poligonal (fechamento, PER e área), quando há segmentos. */
  conferencia?: Conferencia;
  avisos: string[];
  /** Diagnóstico da leitura em camadas: formato detectado, camadas usadas e nível de confiança. */
  leitura?: DiagnosticoLeitura;
}

const ID = '([A-Za-z]{1,4}\\s?[-–—]?\\s?\\d{1,4}[A-Za-z]?(?:-\\d+)?)';
const limpaId = (s: string) => s.replace(/[–—]/g, '-').replace(/\s+/g, '').toUpperCase();
const ANG_AZ = DMS_SRC;
const ANG_RUMO = `([NS])\\s*${DMS_SRC}\\s*([EWLO])`;

const UFS: [string, string][] = [
  ['ACRE', 'AC'], ['ALAGOAS', 'AL'], ['AMAPA', 'AP'], ['AMAZONAS', 'AM'], ['BAHIA', 'BA'], ['CEARA', 'CE'], ['DISTRITO FEDERAL', 'DF'], ['ESPIRITO SANTO', 'ES'],
  ['GOIAS', 'GO'], ['MARANHAO', 'MA'], ['MATO GROSSO DO SUL', 'MS'], ['MATO GROSSO', 'MT'], ['MINAS GERAIS', 'MG'], ['PARA', 'PA'], ['PARAIBA', 'PB'], ['PARANA', 'PR'],
  ['PERNAMBUCO', 'PE'], ['PIAUI', 'PI'], ['RIO DE JANEIRO', 'RJ'], ['RIO GRANDE DO NORTE', 'RN'], ['RIO GRANDE DO SUL', 'RS'], ['RONDONIA', 'RO'], ['RORAIMA', 'RR'],
  ['SANTA CATARINA', 'SC'], ['SAO PAULO', 'SP'], ['SERGIPE', 'SE'], ['TOCANTINS', 'TO'],
];
/** "ESTADO DE RONDÔNIA" -> "RO". */
export function ufDoEstado(nome: string): string | undefined {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  return UFS.find(([estado]) => n === estado)?.[1];
}

export function normalizaTexto(t: string): string {
  return t.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
}

/** Lê o memorial: extratores (lerMemorialBase) + camadas de validação, reparo e confiança (camadas.ts). */
export function lerMemorial(textoBruto: string): MemorialLido {
  const base = lerMemorialBase(textoBruto);
  if (base.conferencia?.valido !== true && /defle(?:te|x[ãa]o)/i.test(textoBruto)) {
    // Extração por deflexões ("deflete à direita"): só quando os extratores por azimute/rumo/tabela não fecharam e ela lê mais.
    const defl = lerDeflexoes(normalizaTexto(normalizarOcr(textoBruto)));
    if (defl.length > base.segmentos.length) {
      base.avisos = [];
      base.segmentos = defl;
      base.inicio = defl[0].de;
      base.conferencia = conferirPoligonal(defl, { perimetroM: base.perimetroM, areaHa: base.areaHa });
      base.avisos.push('Descrição por deflexões: o azimute de cada lado foi calculado somando as deflexões ao azimute inicial. Confira no documento original.');
    }
  }
  if (base.conferencia?.valido !== true) usarFormatosLivres(textoBruto, base);
  return refinarLeitura(textoBruto, base);
}

const MAX_SEGMENTOS_LIVRES = 5_000;
/** Avisos da leitura descartada; os do cabeçalho (gleba deduzida, carimbo do município) continuam valendo. */
const AVISO_DA_TABELA = /^(?:Nenhum segmento|Conferência da tabela|Sugestão|Foram vistas|A descrição não volta|Ponto inicial|Segmento |Memorial lido por|Azimutes e distâncias lidos)/;

/**
 * Formatos fora do padrão "azimute de A por D até o vértice": distância antes do azimute, rótulo antes dos valores,
 * lista de pares, vértice só com número (memorial-livre.ts). Troca a leitura só se a nova fechar ou se não havia nenhum lado.
 */
function usarFormatosLivres(textoBruto: string, base: MemorialLido): void {
  const livre = lerLadosLivres(normalizaTexto(normalizarOcr(textoBruto)), MAX_SEGMENTOS_LIVRES);
  if (livre.segmentos.length < 3) return;
  const conferencia = conferirPoligonal(livre.segmentos, { perimetroM: base.perimetroM, areaHa: base.areaHa });
  if (!conferencia.valido && base.segmentos.length) return;
  base.segmentos = livre.segmentos;
  base.inicio = livre.inicio ?? livre.segmentos[0].de;
  base.conferencia = conferencia;
  base.avisos = [...base.avisos.filter(a => !AVISO_DA_TABELA.test(a)), 'Memorial lido por um formato alternativo: confira a tabela.', ...livre.avisos];
  if (!conferencia.valido) base.avisos.push(`Conferência da tabela falhou: ${conferencia.problemas.join('; ')}.`);
  if (!livre.inicio) base.avisos.push('Ponto inicial não identificado.');
}

function lerMemorialBase(textoBruto: string): MemorialLido {
  const avisos: string[] = [];
  const t = normalizaTexto(normalizarOcr(textoBruto));
  const out: MemorialLido = { segmentos: [], avisos };

  // Cabeçalho
  // Cabeçalho = até "LIMITES E CONFRONTAÇÕES": depois disso aparecem as glebas dos vizinhos (ex.: "Gleba 11").
  const cab = t.slice(0, /LIMITES\s*E\s*CONFRONTA/i.exec(t)?.index ?? t.length);
  const imv = /Im[óo]vel:\s*(.+?)(?=\s+Propriet|\s+Munic[íi]pio|$)/i.exec(cab);
  // Rótulos com dois pontos: "LOTE: 147" e "GLEBA: 05". "SETOR: LOTE 01" (sem dois pontos) é o nome do setor, não o lote.
  const loteRot = /\bLOTE\s*:\s*([0-9]+[A-Za-z]?(?:-[A-Za-z]+)?)/i.exec(cab);
  if (loteRot) out.lote = loteRot[1].toUpperCase();
  const glebaRot = /\bGLEBA\s*:\s*(\d{1,3}[A-Za-z]?)\b/i.exec(cab);
  if (glebaRot) out.gleba = glebaRot[1].toUpperCase();
  // Nome da gleba logo depois de "IMÓVEL:" (o OCR às vezes lê "Glebe"). Vale até o próximo rótulo.
  const nomeImovel = /IM[ÓO]V[EFL]{1,2}\s*:?\s*(Gleb[ae]\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{1,60}?)(?=\s+(?:SETOR|GLEBA\s*:|LOTE|[ÁA]REA|OBJETO|PROPRIET|MUNIC[ÍI]PIO|OBSERVA|PER\s*:|INSTRUMENTO)|\s*$)/i.exec(cab);
  if (nomeImovel) out.nomeGleba = nomeImovel[1].trim().replace(/^Glebe\b/i, 'Gleba');
  if (imv) {
    out.imovel = imv[1].trim();
    // "LOTE 07" / "GLEBA 05" (formato corrido), só quando o rótulo com dois pontos não apareceu
    if (out.lote === undefined) {
      const l = /(?<!SETOR\s*:?\s*)LOTE:?\s*([0-9]+[A-Za-z]*(?:-[A-Za-z]+)?)/i.exec(imv[1]);
      if (l) out.lote = l[1].toUpperCase();
    }
    if (out.gleba === undefined) {
      const g = /GLEBA:?\s*([0-9]+[A-Za-z]?)\b/i.exec(imv[1]);
      if (g) out.gleba = g[1].toUpperCase();
    }
    if (out.nomeGleba === undefined) {
      const ng = /GLEBA\s+(?!\d)([A-ZÀ-Ú][A-ZÀ-Ú ]+?)\s*$/i.exec(imv[1]);
      if (ng) out.nomeGleba = ng[1].trim();
    }
  }
  // Número da gleba no cabeçalho ("GLEBA: 05"), quando o texto do "Imóvel:" não existe.
  if (out.gleba === undefined) {
    // "GLEBA: 05" com rótulo, ou o número solto logo depois do PER ("PER: 4.623,040 05") no layout do OCR.
    const g = /\bGLEBA\s*:\s*(\d{1,3}[A-Za-z]?)\b/i.exec(cab) ?? /\bPER\s*:?\s*[\d.]+,\d+\s+(\d{1,3})\b/i.exec(cab);
    if (g) out.gleba = g[1].toUpperCase();
  }
  // Cabeçalho impresso em que o OCR separa o rótulo do valor: "IMÓVEL: SETOR: Gleba Rio Branco São Miguel GLEBA: LOTE: 07".
  if (out.nomeGleba === undefined) {
    const nomeSem = /IM[ÓO]VEL\s*:[\s\S]{0,40}?((?:GLEBA|Gleba)\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]{2,60}?)(?=\s+(?:GLEBA|Gleba|LOTE|Lote|[ÁA]REA|OBJETO|SETOR)\b|\s*$)/.exec(cab);
    if (nomeSem) out.nomeGleba = nomeSem[1].trim();
  }
  // Sem número de gleba no cabeçalho (OCR separou o valor do rótulo): os vizinhos do próprio lote costumam citar a mesma gleba
  // ("Lote nº 54 da Gleba 14", "Lotes 53 a 39 de Gleba 14"). Só vale se ao menos 2 citações trouxerem o mesmo número e nenhum
  // outro número aparecer mais vezes. Fica com aviso para o usuário conferir.
  if (out.gleba === undefined) {
    const ini = /LIMITES\s*E\s*CONFRONTA/i.exec(t)
    if (ini) {
      const resto = t.slice(ini.index)
      const fim = /DADOS\s*DO\s*PER[ÍI]METRO/i.exec(resto)?.index ?? resto.length
      const cont: Record<string, number> = {}
      for (const m of resto.slice(0, fim).matchAll(/\bd[ae]\s*Gleba\s*(?:N[º°o]\.?\s*)?(\d{1,3}[A-Za-z]?)\b/gi)) {
        const g = m[1].toUpperCase()
        cont[g] = (cont[g] ?? 0) + 1
      }
      const ord = Object.entries(cont).sort((a, b) => b[1] - a[1])
      if (ord.length && ord[0][1] >= 2 && (ord.length === 1 || ord[1][1] < ord[0][1])) {
        out.gleba = ord[0][0]
        avisos.push(`Gleba ${out.gleba} deduzida das confrontações do memorial (o cabeçalho não trouxe o número): confira.`)
      }
    }
  }
  const mun = /Munic[íi]pio:\s*(.+?)\s+U\.?F:?\s*([A-Z]{2})/i.exec(t);
  if (mun) { out.municipio = mun[1].trim(); out.uf = mun[2]; }
  else {
    // Cabeçalho do INCRA/CEER: "ESTADO DE RONDÔNIA   MUNICÍPIO: Costa Marques", sem campo UF.
    const m2 = /\bMUNIC[ÍI]PIO\s*:\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ' ]{1,50}?)(?=\s+(?:OBSERVA|IM[ÓO]V|SETOR|GLEBA|LOTE|[ÁA]REA|OBJETO|PROJETO|ESTADO|INSTRUMENTO|PER\b)|\s*$)/i.exec(cab);
    if (m2) out.municipio = m2[1].trim();
    const est = /\bESTADO\s+DE\s+([A-Za-zÀ-ÿ ]{2,25}?)(?=\s+(?:MUNIC|IM[ÓO]V|SETOR|GLEBA)|\s*$)/i.exec(cab);
    const uf = est ? ufDoEstado(est[1]) : undefined;
    if (uf) out.uf = uf;
  }
  // Carimbo "OBSERVAÇÃO: após a data X o imóvel passou a pertencer ao município de Y" (mudança de município depois do memorial).
  const carimbo = /PERTENCER\s+(?:AO|A)\s+MUNIC[ÍI]PIO\s+DE\s+((?:(?!IM[ÓO]V|SETOR|GLEBA|LOTE|OBJETO|LIMITES|MEMORIAL|ESTADO|PROJETO|[ÁA]REA|PER\b|DADOS)[A-ZÀ-ÚÇ][A-Za-zÀ-úç']*\s?){1,5})/.exec(cab);
  if (carimbo) {
    out.municipioCarimbo = carimbo[1].trim();
    const data = /DATA\s+DE\s+(\d{1,2}\s?[/-]\s?\d{1,2}\s?[/-]\s?\d{2,4})/i.exec(cab);
    avisos.push(`Carimbo no memorial: ${data ? `após ${data[1].replace(/\s/g, '')}, ` : ''}o imóvel passou a pertencer ao município de ${out.municipioCarimbo}${out.municipio ? ` (o cabeçalho ainda cita ${out.municipio})` : ''}. Confira qual município vale para o cadastro.`);
  }
  // Cabeçalho impresso do INCRA/CEER: "ÁREA: 209,3554 ha   PER: 6.953,942 m" (além de "Área (ha):" e "Perímetro (m):")
  const ar = /[ÁA]rea\s*\(ha\):\s*([\d.,]+)/i.exec(t) ?? /(?:^|\s)[ÁA]REA\s*:\s*([\d.,]+)\s*ha\b/.exec(t);
  if (ar) out.areaHa = num(ar[1]);
  // Cabeçalho sem rótulo (OCR): "ÁREA m 51,5297 ha. PER: 4.623,040".
  else {
    const areaSem = /[ÁA]REA[^\d]{0,20}([\d.]+,\d+)\s*ha\b/i.exec(t);
    if (areaSem) out.areaHa = num(areaSem[1]);
  }
  const pe = /Per[íi]metro\s*\(m\):\s*([\d.,]+)/i.exec(t) ?? /\bPER\s*:\s*([\d.,]+)\s*m\b/.exec(t);
  if (pe) out.perimetroM = num(pe[1]);
  else {
    const perSem = /\bPER\s*:?\s*([\d.]+,\d+)/i.exec(t);
    if (perSem) out.perimetroM = num(perSem[1]);
  }

  // Início
  const ini = new RegExp(`Inicia-se[^.]*?\\b(?:ponto|v[ée]rtice|marco)\\s+${ID}`, 'i').exec(t);
  if (ini) out.inicio = limpaId(ini[1]);

  // Segmentos: "[confrontando com X,] com azimute de A por uma distância de D m, até o ponto ID"
  const re = new RegExp(
    `(?:segue\\s+confrontando\\s+com\\s+(.+?),\\s*)?(?:com\\s+)?(azimute|rumo)\\s+(?:de\\s+)?(?:(${ANG_RUMO})|(${ANG_AZ}))\\s*,?\\s*por\\s+(?:uma\\s+)?(?:(?:dist[âa]ncia|extens[ãa]o|comprimento)\\s+)?(?:de\\s+)?(\\d[\\d.,]*)\\s*(?:m(?:etros)?\\b)?[^,]*?,?\\s*at[ée]\\s+(?:o\\s+)?(?:ponto|v[ée]rtice|marco)\\s+${ID}`,
    'gi',
  );
  let cur = out.inicio ?? '';
  let m: RegExpExecArray | null;
  const fim = t.search(/onde\s+teve\s+in[íi]cio/i);
  const corpo = fim > 0 ? t.slice(0, fim + 40) : t;
  while ((m = re.exec(corpo))) {
    const tipo = m[2].toLowerCase() as 'azimute' | 'rumo';
    let az: number; let txt: string;
    if (m[3]) { // rumo
      az = rumoToAzimute(m[4], dmsToDeg(m[5], m[6], m[7]), m[8]);
      txt = m[3].trim();
    } else {
      az = dmsToDeg(m[10], m[11], m[12]);
      txt = m[9].trim();
    }
    const dist = num(m[13]);
    const para = limpaId(m[14]);
    if (az >= 360 || !isFinite(dist) || dist <= 0) avisos.push(`Segmento ${cur}→${para}: valor suspeito (${txt}, ${m[13]} m)`);
    out.segmentos.push({ de: cur, para, azimute: norm360(az), azimuteTexto: txt, tipo, distancia: dist, confrontante: m[1]?.trim() });
    cur = para;
  }

  // Tabela LADOS / AZIMUTES / COMPRIMENTOS do perímetro (tentada antes dos formatos alternativos, que não conhecem
  // marcos como D-225 ou NF-373 nem o "º" lido como dígito).
  const cabConf = { perimetroM: out.perimetroM, areaHa: out.areaHa };
  const fecha = (x: ReturnType<typeof lerTabelaPerimetro>) => x.ok && conferirPoligonal(x.segmentos, cabConf).valido;
  let tab: ReturnType<typeof lerTabelaPerimetro> | undefined;
  if (!encadeado(out.segmentos, out.inicio)) {
    tab = lerTabelaPerimetro(t);
    if (!fecha(tab)) {
      // O "º" lido como dígito ("02908'26\"" = 2°08'26"): a leitura alternativa só vale se a poligonal fechar.
      const alt = lerTabelaPerimetro(t, { glifoComoDigito: true });
      if (fecha(alt)) {
        tab = { ...alt, avisos: [...(alt.avisos ?? []), 'O símbolo de grau (º) foi lido como dígito pelo OCR em alguns azimutes; a leitura corrigida fecha a poligonal. Confira os azimutes.'] };
      }
      if (!fecha(tab) && !fecha(alt)) {
        // OCR que perdeu símbolos e hifens: leitura linha a linha; só substitui se fechar (ou se a estrita não leu nada).
        const tol = lerTabelaTolerante(t, cabConf);
        if (tol.ok && (fecha(tol) || !tab.ok)) tab = tol;
      }
    }
  }
  const usarTabela = (x: ReturnType<typeof lerTabelaPerimetro>) => {
    out.segmentos = x.segmentos;
    out.inicio ??= x.segmentos[0].de;
    // A tabela já fecha no próprio ponto inicial: o aviso de "não volta ao ponto inicial" não se aplica.
    cur = x.segmentos[x.segmentos.length - 1].para;
    avisos.push('Azimutes e distâncias lidos da tabela do perímetro (LADOS / AZIMUTES / COMPRIMENTOS).');
    if (x.avisos) avisos.push(...x.avisos);
  };
  if (tab && fecha(tab)) usarTabela(tab);

  // Outros formatos (ordem invertida, tabela De/Para): usados quando o padrão principal e a tabela não resolveram.
  if (!encadeado(out.segmentos, out.inicio) && !(tab && fecha(tab))) {
    const alt = melhorAlternativa(corpo, out.inicio);
    if (alt && alt.length > out.segmentos.length) {
      out.segmentos = alt;
      cur = alt[alt.length - 1].para;
      if (!out.inicio) out.inicio = alt[0].de;
      avisos.push('Memorial lido por um formato alternativo: confira a tabela.');
    }
  }
  // Nenhuma leitura fechou: mantém a da tabela (para o usuário revisar), com a conferência apontando o problema.
  if (!out.segmentos.length) {
    if (tab?.ok) usarTabela(tab);
    else if (tab?.motivo) avisos.push(tab.motivo);
  }

  // Coordenadas geográficas por vértice: "vértice M - 07, de coordenadas de Lat: -11º40'49.537'' e Long: -62º42'36.440''"
  const GEO = `(-?)\\s*(\\d{1,3})\\s*[°º˚]\\s*(\\d{1,2})\\s*['′’´]\\s*(\\d{1,2}(?:[.,]\\d+)?)(?:\\s*(?:''|["″”′’´]))?(?:\\s*([NSLEOW])\\b)?`;
  const reCoord = new RegExp(`(?:ponto|v[ée]rtice|marco)\\s+${ID}\\s*,?\\s*de\\s+coordenadas?\\s+(?:de\\s+)?Lat(?:itude)?\\.?\\s*:?\\s*${GEO}[^A-Za-z\\d-]*(?:e\\s+)?Long(?:itude)?\\.?\\s*:?\\s*${GEO}`, 'gi');
  let c: RegExpExecArray | null;
  while ((c = reCoord.exec(corpo))) {
    // Hemisfério por letra (S/O/W negativos) vale quando o sinal "-" não está escrito.
    const grau = (sinal: string, d: string, mi: string, se: string, letra?: string) =>
      (sinal === '-' || /^[SOW]$/i.test(letra ?? '') ? -1 : 1) * (Number(d) + Number(mi) / 60 + parseFloat(se.replace(',', '.')) / 3600);
    const lat = grau(c[2], c[3], c[4], c[5], c[6]), lon = grau(c[7], c[8], c[9], c[10], c[11]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && Number(c[4]) < 60 && Number(c[9]) < 60) (out.coordenadas ??= {})[limpaId(c[1])] ??= { lat, lon };
  }

  if (out.segmentos.length >= 3) {
    out.conferencia = conferirPoligonal(out.segmentos, { perimetroM: out.perimetroM, areaHa: out.areaHa });
    if (!out.conferencia.valido) {
      avisos.push(`Conferência da tabela falhou: ${out.conferencia.problemas.join('; ')}.`);
      const sug = sugerirCorrecaoDigito(out.segmentos, { perimetroM: out.perimetroM });
      if (sug) {
        avisos.push(`Sugestão (confira no documento): lado ${sug.lado + 1} (${sug.de}→${sug.para}), ${sug.campo === 'azimute' ? 'azimute' : 'distância'} lido ${sug.lido}, talvez seja ${sug.sugerido}. Com essa troca de um dígito o erro de fechamento cai de ${sug.erroAntesM.toFixed(2)} m para ${sug.erroDepoisM.toFixed(2)} m.`);
      }
    }
  }
  if (!out.segmentos.length) avisos.push('Nenhum segmento reconhecido: preencha a tabela manualmente.');
  else {
    if (out.inicio && cur !== out.inicio) avisos.push(`A descrição não volta ao ponto inicial (${out.inicio}); último ponto: ${cur}.`);
    const nPalavras = (corpo.match(/\b(azimute|rumo)\b/gi) || []).length;
    if (nPalavras > 0 && nPalavras !== out.segmentos.length) avisos.push(`Foram vistas ${nPalavras} menções a azimute/rumo mas lidos ${out.segmentos.length} segmentos: conferir a tabela.`);
  }
  if (!out.inicio) avisos.push('Ponto inicial não identificado.');
  return out;
}

// ---------- formatos alternativos ----------
const ANG_QUALQUER = `(?:([NS])\\s*${DMS_SRC}\\s*([EWLO])|${DMS_SRC})`;
const DIST = '([\\d.]+(?:,\\d+)?|\\d+(?:\\.\\d+)?)\\s*m(?:etros)?\\b';
/** Trecho de até n caracteres que não atravessa o próximo "até o vértice". */
const GAP = (n: number) => `(?:(?!at[ée]\\s+(?:o\\s+|ao\\s+)?(?:ponto|v[ée]rtice|marco)\\b)[\\s\\S]){0,${n}}?`;

/** Converte os grupos de ANG_QUALQUER (a partir de `i`) em azimute. */
function anguloDeGrupos(m: RegExpExecArray, i: number): { az: number; tipo: 'azimute' | 'rumo'; txt: string } | undefined {
  if (m[i]) {
    const deg = dmsToDeg(m[i + 1], m[i + 2], m[i + 3]);
    if (deg > 90) return undefined;
    return { az: norm360(rumoToAzimute(m[i], deg, m[i + 4])), tipo: 'rumo', txt: `${m[i]} ${m[i + 1]}°${m[i + 2] ?? '00'}'${m[i + 3] ?? '00'}" ${m[i + 4]}` };
  }
  if (m[i + 5] === undefined) return undefined;
  const az = dmsToDeg(m[i + 5], m[i + 6], m[i + 7]);
  if (az >= 360) return undefined;
  return { az, tipo: 'azimute', txt: `${m[i + 5]}°${m[i + 6] ?? '00'}'${m[i + 7] ?? '00'}"` };
}

function encadeado(segs: Segmento[], inicio?: string): boolean {
  if (segs.length < 3) return false;
  for (let i = 1; i < segs.length; i++) if (segs[i].de !== segs[i - 1].para) return false;
  const ini = inicio ?? segs[0].de;
  return segs[segs.length - 1].para === ini;
}

/** "... até o vértice P2, com azimute de 92°33'41" e distância de 125,45 m ..." (ângulo DEPOIS do destino). */
function lerDestinoAntes(t: string, inicio?: string): Segmento[] {
  const re = new RegExp(
    `at[ée]\\s+(?:o\\s+|ao\\s+)?(?:ponto|v[ée]rtice|marco)\\s+${ID}${GAP(220)}(azimute|rumo|az\\.?)\\s*(?:de\\s+|plano\\s+de\\s+|=\\s*)?${ANG_QUALQUER}${GAP(80)}dist[âa]ncia\\s*(?:de\\s+|=\\s*)?${DIST}`,
    'gi',
  );
  const segs: Segmento[] = [];
  let cur = inicio ?? '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const ang = anguloDeGrupos(m, 3);
    const dist = num(m[11]);
    if (!ang || !(dist > 0)) continue;
    // Neste formato o ângulo/distância descrevem o lado que CHEGA ao destino citado.
    const para = limpaId(m[1]);
    segs.push({ de: cur, para, azimute: ang.az, azimuteTexto: ang.txt, tipo: ang.tipo, distancia: dist });
    cur = para;
  }
  if (segs.length && !segs[0].de) segs[0].de = segs[segs.length - 1].para;
  return segs;
}

/** "com azimute de X e distância de Y m, chega-se ao vértice P2" e variações sem "até o". */
function lerAnguloAntes(t: string, inicio?: string): Segmento[] {
  const re = new RegExp(
    `(azimute|rumo|az\\.?)\\s*(?:de\\s+|plano\\s+de\\s+|=\\s*)?${ANG_QUALQUER}${GAP(80)}(?:dist[âa]ncia\\s*(?:de\\s+|=\\s*)?)?${DIST}[\\s\\S]{0,80}?(?:ponto|v[ée]rtice|marco)\\s+${ID}`,
    'gi',
  );
  const segs: Segmento[] = [];
  let cur = inicio ?? '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const ang = anguloDeGrupos(m, 2);
    const dist = num(m[10]);
    if (!ang || !(dist > 0)) continue;
    const para = limpaId(m[11]);
    segs.push({ de: cur, para, azimute: ang.az, azimuteTexto: ang.txt, tipo: ang.tipo, distancia: dist });
    cur = para;
  }
  if (segs.length && !segs[0].de) segs[0].de = segs[segs.length - 1].para;
  return segs;
}

/** Tabela "De Para Azimute Distância" (ex.: "P1 P2 92°33'41,91" 125,45"). */
function lerTabela(t: string): Segmento[] {
  // Separador entre os vértices: espaço, travessão ou barra ("M - 44/M - 13").
  // A unidade "m" só conta se não for seguida de hífen: sem isso, o "M" de "M-1376" (próximo vértice)
  // era lido como unidade e a linha seguinte se perdia.
  const re = new RegExp(`${ID}(?:\\s*[/]\\s*|\\s+)(?:a\\s+|-\\s*|→\\s*)?${ID}\\s+${ANG_QUALQUER}\\s+([\\d.]+,\\d+|\\d+\\.\\d+|\\d+)(?:\\s*m(?![\\w-]))?`, 'gi');
  const segs: Segmento[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const ang = anguloDeGrupos(m, 3);
    const dist = num(m[11]);
    if (!ang || !(dist > 0)) continue;
    segs.push({ de: limpaId(m[1]), para: limpaId(m[2]), azimute: ang.az, azimuteTexto: ang.txt, tipo: ang.tipo, distancia: dist });
  }
  return segs;
}

/** Maior trecho encadeado (cada "de" é o "para" anterior) de uma lista de segmentos. */
function maiorCadeia(segs: Segmento[]): Segmento[] {
  let melhor: Segmento[] = [];
  let atual: Segmento[] = [];
  for (const s of segs) {
    if (atual.length && s.de !== atual[atual.length - 1].para) {
      if (atual.length > melhor.length) melhor = atual;
      atual = [];
    }
    atual.push(s);
    if (atual.length > 1 && s.para === atual[0].de) { // fechou: guarda e recomeça
      if (atual.length > melhor.length) melhor = atual;
      atual = [];
    }
  }
  return atual.length > melhor.length ? atual : melhor;
}

function melhorAlternativa(t: string, inicio?: string): Segmento[] | undefined {
  const opcoes = [lerDestinoAntes(t, inicio), lerAnguloAntes(t, inicio), maiorCadeia(lerTabela(t))];
  const pont = (s: Segmento[]) => s.length + (encadeado(s, inicio) ? 1000 : 0);
  const melhor = opcoes.sort((a, b) => pont(b) - pont(a))[0];
  return melhor.length >= 3 ? melhor : undefined;
}

// ---------- coordenada do ponto inicial ----------
export interface CoordenadaLida {
  vertice?: string;
  este?: number; norte?: number;      // UTM
  lon?: number; lat?: number;         // geográficas (graus decimais, negativos a S/W)
  fuso?: number;                      // declarado (fuso ou meridiano central)
  hemisferio?: 'S' | 'N';
  datum?: 'SIRGAS 2000' | 'WGS 84' | 'SAD69' | 'Córrego Alegre';
}

const NUM_COORD = '(\\d{1,2}(?:[.\\s]?\\d{3}){2}(?:[,.]\\d+)?|\\d{3}[.\\s]?\\d{3}(?:[,.]\\d+)?|\\d{6,8}(?:[,.]\\d+)?)';
const numCoord = (s: string) => {
  const limpo = s.replace(/\s/g, '');
  // "8.876.543,21" / "512.345,67" (pt-BR) ou "8876543.21" (ponto decimal)
  if (/,\d+$/.test(limpo)) return Number(limpo.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) return Number(limpo.replace(/\./g, ''));
  return Number(limpo);
};

function sem(s: string) { return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }

/**
 * Procura, no texto do memorial, a coordenada de um vértice (de preferência o inicial):
 * UTM ("N 8.876.543,21 m e E 512.345,67 m", "E=512345,67; N=8876543,21", "X/Y")
 * ou geográfica ("latitude 10°12'13,4" S e longitude 62°40'12,3" W").
 * Também lê fuso (ou meridiano central), hemisfério e datum declarados.
 */
export function lerCoordenadaInicial(textoBruto: string, inicio?: string): CoordenadaLida | undefined {
  const t = normalizaTexto(normalizarOcr(textoBruto));
  const T = sem(t);
  const out: CoordenadaLida = {};

  const datum = /SIRGAS\s*-?\s*2000/.test(T) ? 'SIRGAS 2000' : /SAD\s*-?\s*69/.test(T) ? 'SAD69' : /WGS\s*-?\s*84/.test(T) ? 'WGS 84' : /CORREGO\s+ALEGRE/.test(T) ? 'Córrego Alegre' : undefined;
  if (datum) out.datum = datum;
  const fuso = /\b(?:FUSO|ZONA|ZONE)\s*(?:UTM\s*)?[:=]?\s*(\d{1,2})\s*([NS]|SUL|NORTE)?\b/.exec(T) ?? /\bUTM\s*[:=]?\s*(\d{1,2})\s*([NS]|SUL|NORTE)?\b/.exec(T);
  if (fuso && Number(fuso[1]) >= 1 && Number(fuso[1]) <= 60) {
    out.fuso = Number(fuso[1]);
    if (fuso[2]) out.hemisferio = /^S/.test(fuso[2]) ? 'S' : 'N';
  } else {
    const mc = /MERIDIANO\s+CENTRAL\s*(?:\(?\s*MC\s*\)?)?\s*[:=]?\s*(-?\d{2,3})\s*°?\s*(W|O|WGR|OESTE)?/.exec(T) ?? /\bM\.?\s?C\.?\s*[:=]?\s*(-?\d{2,3})\s*°?\s*(W|O|WGR|OESTE)?/.exec(T);
    if (mc) {
      let lon = Number(mc[1]);
      if (lon > 0 && (mc[2] || lon <= 75)) lon = -lon; // Brasil: oeste
      const f = Math.round((lon + 183) / 6);
      if (f >= 1 && f <= 60 && Math.abs(-183 + 6 * f - lon) < 0.01) out.fuso = f;
    }
  }

  // Janela de busca: a partir do vértice inicial citado, senão do "Inicia-se", senão o texto todo.
  let ini = 0;
  if (inicio) {
    const idx = T.search(new RegExp(`\\b${inicio.replace(/[-]/g, '\\s?-?\\s?')}\\b`));
    if (idx >= 0) ini = idx;
  }
  const inicia = T.search(/INICIA-SE|INICIO\s+(?:DA|DESTA)\s+DESCRICAO|TEM\s+INICIO/);
  if (inicia >= 0 && (ini === 0 || inicia < ini)) ini = inicia;
  const janela = T.slice(ini, ini + 600);
  const janelaOrig = t.slice(ini, ini + 600);

  const rotN = '(?:\\bN|NORTE|\\bY|COORDENADA\\s+N)';
  const rotE = '(?:\\bE|ESTE|LESTE|\\bX|COORDENADA\\s+E)';
  const reN = new RegExp(`${rotN}\\s*[:=]?\\s*${NUM_COORD}\\s*M?`);
  const reE = new RegExp(`${rotE}\\s*[:=]?\\s*${NUM_COORD}\\s*M?`);
  const reN2 = new RegExp(`${NUM_COORD}\\s*M?\\s*${rotN}\\b`);
  const reE2 = new RegExp(`${NUM_COORD}\\s*M?\\s*${rotE}\\b`);
  const n = reN.exec(janela) ?? reN2.exec(janela);
  const e = reE.exec(janela) ?? reE2.exec(janela);
  if (n && e) {
    const N = numCoord(n[1]), E = numCoord(e[1]);
    if (E >= 100_000 && E <= 900_000 && N >= 0 && N <= 10_000_000) {
      out.este = E; out.norte = N;
      if (!out.hemisferio && N > 5_000_000) out.hemisferio = 'S';
    }
  }

  if (out.este === undefined) {
    const G = `(\\d{1,3})\\s*[°º]\\s*(\\d{1,2})\\s*['′’]\\s*(\\d{1,2}(?:[.,]\\d+)?)\\s*(?:["″”]|'')?`;
    const la = new RegExp(`LAT(?:ITUDE)?\\.?\\s*[:=]?\\s*(-)?\\s*${G}\\s*([NS])?`).exec(janela);
    const lo = new RegExp(`LONG(?:ITUDE)?\\.?\\s*[:=]?\\s*(-)?\\s*${G}\\s*([WOE])?`).exec(janela);
    if (la && lo) {
      const lat = dmsToDeg(la[2], la[3], la[4]) * (la[1] || la[5] === 'S' ? -1 : 1);
      const lon = dmsToDeg(lo[2], lo[3], lo[4]) * (lo[1] || lo[5] === 'W' || lo[5] === 'O' ? -1 : 1);
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { out.lat = lat; out.lon = lon; }
    }
  }
  if (out.este === undefined && out.lon === undefined) return undefined;

  const vert = new RegExp(`(?:PONTO|V[EÉ]RTICE|MARCO)\\s+${ID}`, 'i').exec(janelaOrig);
  out.vertice = inicio ?? (vert ? limpaId(vert[1]) : undefined);
  return out;
}
