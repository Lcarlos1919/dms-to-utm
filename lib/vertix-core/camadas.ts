// Leitor de memorial por CAMADAS. Em vez de remendar memorial por memorial, a leitura passa por camadas com papéis fixos:
//
//  C0 Classificação   — que tipo de documento é (tabela SIGEF, tabela LADOS/AZIMUTES, prosa por azimute/rumo, só coordenadas, sem geometria)
//  C1 Normalização    — limpeza previsível do OCR e do layout (ocr-normalizar.ts)
//  C2 Extração        — extratores em ordem de especificidade (memorial.ts): primário (padrão do formato), secundários
//                       (formatos alternativos), terciário (tabela tolerante a OCR). Aqui entram os extratores de cabeçalho e de
//                       coordenadas por vértice (coordenadas-texto.ts).
//  C3 Validação       — fechamento, soma contra o PER, área contra o cabeçalho e, quando há coordenadas, cada lado contra elas.
//  C4 Reparo          — só com evidência independente (coordenadas + PER + fechamento concordando); nunca em silêncio.
//  C5 Decisão         — nível de confiança (alta/média/baixa) e recusa explícita quando não há geometria.
//
// A função `refinarLeitura` roda C0, o complemento de C2 (coordenadas), C3, C4 e C5 sobre o resultado do extrator.
import { conferirPoligonal } from './tabela';
import { corrigirDistancias, textoCorrecao } from './correcao';
import { distanciaAzimute, extrairCoordenadasTexto } from './coordenadas-texto';
import { normalizarOcr } from './ocr-normalizar';
import { correlacionar, type Correlacao } from './correlacao';
import { ufsCitadas } from './municipios';
import type { MemorialLido } from './memorial';

export type FormatoMemorial =
  | 'sigef_tabela'        // memorial gerado pelo SIGEF: tabela de vértices com coordenadas, azimute e distância
  | 'tabela_lados'        // tabela LADOS / AZIMUTES / COMPRIMENTOS (INCRA/CEER)
  | 'prosa_coordenadas_utm' // texto corrido com N/E UTM em cada vértice ("vértice 2, de coordenadas N ... m e E ... m"), uma ou várias glebas
  | 'prosa_azimute'       // texto corrido "com azimute de ... por uma distância de ... até o vértice ..."
  | 'prosa_rumo'          // texto corrido com rumos (N 45° E)
  | 'tabela_de_para'      // tabela De/Para
  | 'so_coordenadas'      // vértices com coordenadas, sem azimute/distância
  | 'sem_geometria';      // nada que dê para desenhar

export type Confianca = 'alta' | 'media' | 'baixa';
export interface CamadaRegistro { camada: string; nome: string; resultado: 'usada' | 'aplicada' | 'sem_efeito' | 'nao_aplicavel'; detalhe?: string }
export interface DiagnosticoLeitura {
  formato: FormatoMemorial;
  datumDeclarado?: string;
  confianca: Confianca;
  /** Por que a confiança é esta (lista curta, para o relatório de conferência). */
  motivos: string[];
  camadas: CamadaRegistro[];
  /** Correções que as coordenadas + o perímetro justificam (a leitura em si continua fiel ao documento). */
  reparos?: string[];
  /** C3b: cruzamento entre os pontos de referência do documento (pontuação, conflitos e reparos sugeridos). */
  correlacao?: Correlacao;
}

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** C0: classifica o documento pelo texto (sem depender de a leitura ter dado certo). */
export function classificarDocumento(textoBruto: string): { formato: FormatoMemorial; datum?: string; pistas: string[] } {
  const T = sem(normalizarOcr(textoBruto)).replace(/\s+/g, ' ');
  const pistas: string[] = [];
  const datum = /SIRGAS\s*-?\s*2000/.test(T) ? 'SIRGAS 2000' : /SAD\s*-?\s*69/.test(T) ? 'SAD69' : /CORREGO\s+ALEGRE/.test(T) ? 'Córrego Alegre' : /WGS\s*-?\s*84/.test(T) ? 'WGS 84' : undefined;
  const codigoSigef = (T.match(/\b[A-Z0-9]{3,5}-[MPV]-\d{3,5}\b/g) ?? []).length;
  const nAz = (T.match(/\bAZIMUTE/g) ?? []).length;
  const nRumo = (T.match(/\bRUMO/g) ?? []).length;
  const nDist = (T.match(/\b(?:DISTANCIA|DIST\.)/g) ?? []).length;
  const nGeo = (T.match(/\d{1,3}\s*[°º]\s*\d{1,2}\s*['′’]\s*\d{1,2}(?:[.,]\d+)?/g) ?? []).length;

  if (codigoSigef >= 3 && /GERADO\s+AUTOMATICAMENTE\s+PELO\s+SIGEF|DESCRICAO\s+DA\s+PARCELA|CODIGO\s+LONGITUDE/.test(T)) { pistas.push(`${codigoSigef} códigos de vértice no padrão SIGEF`); return { formato: 'sigef_tabela', datum, pistas }; }
  if (/DADOS\s+DO\s+PERIMETRO|LADOS\s+AZIMUTES/.test(T)) { pistas.push('cabeçalho LADOS / AZIMUTES'); return { formato: 'tabela_lados', datum, pistas }; }
  const nUtmPontos = (T.match(/(?:VERTICE|MARCO|PONTO)\s+[A-Z0-9][A-Z0-9_.-]*\s*,?\s*(?:DE\s+)?COORDENADAS?\s*(?:PLANAS?\s*)?:?\s*N\s*[=:]?\s*\d/g) ?? []).length;
  if (nUtmPontos >= 3) { pistas.push(`${nUtmPontos} vértices com coordenadas UTM N/E no texto`); return { formato: 'prosa_coordenadas_utm', datum, pistas }; }
  if (nAz >= 2 && nDist >= 2 || /\bCOM\s+AZIMUTE\s+DE\b/.test(T)) { pistas.push(`${nAz} menções a azimute`); return { formato: 'prosa_azimute', datum, pistas }; }
  if (nRumo >= 2 || /\b[NS]\s*\d{1,2}\s*[°º]\s*\d{1,2}\s*['′’]\s*(?:\d{1,2}(?:[.,]\d+)?\s*(?:"|''|″)?\s*)?[EWLO]\b/.test(T)) { pistas.push('rumos'); return { formato: 'prosa_rumo', datum, pistas }; }
  if (/\bDE\b.{0,12}\bPARA\b/.test(T) && /\d+[,.]\d{2}/.test(T)) { pistas.push('colunas De/Para'); return { formato: 'tabela_de_para', datum, pistas }; }
  if (nGeo >= 3 || /\bUTM\b/.test(T) && /\b[EN]\s*[:=]?\s*\d{6,7}/.test(T)) { pistas.push('coordenadas sem azimute/distância'); return { formato: 'so_coordenadas', datum, pistas }; }
  return { formato: 'sem_geometria', datum, pistas };
}

/** Área em m² escrita no cabeçalho ("Área (M²): 244,21m²", "Área: 1.781,38 m²") e perímetro sem "(m)" ("Perímetro: 180,00 m"). */
export function completarCabecalho(texto: string, out: MemorialLido): string[] {
  const avisos: string[] = [];
  const t = normalizarOcr(texto).replace(/\s+/g, ' ');
  const cab = t.slice(0, /LIMITES\s*E\s*CONFRONTA|DESCRI[ÇC][ÃA]O/i.exec(t)?.index ?? t.length);
  const br = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
  if (out.areaHa === undefined) {
    const m2 = /[ÁA]rea\s*(?:\(\s*m\s*[²2]\s*\))?\s*:\s*([\d.]+(?:,\d+)?)\s*m\s*[²2]/i.exec(cab) ?? /[ÁA]rea\s*\(\s*m\s*[²2]\s*\)\s*:\s*([\d.]+(?:,\d+)?)/i.exec(cab);
    if (m2 && isFinite(br(m2[1]))) { out.areaHa = br(m2[1]) / 10000; avisos.push(`Área do cabeçalho em m² (${m2[1]} m²) convertida para ${out.areaHa.toFixed(4)} ha.`); }
  }
  if (out.perimetroM === undefined) {
    const pe = /Per[íi]metro\s*:\s*([\d.]+(?:,\d+)?)\s*m\b/i.exec(cab);
    if (pe && isFinite(br(pe[1]))) out.perimetroM = br(pe[1]);
  }
  return avisos;
}

const fmt = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** C3 por lado: compara o azimute e a distância escritos com os que saem das coordenadas dos dois vértices. */
function validarContraCoordenadas(out: MemorialLido): { comparados: number; divergentes: string[] } {
  const divergentes: string[] = [];
  let comparados = 0;
  const c = out.coordenadas;
  if (!c) return { comparados, divergentes };
  for (const s of out.segmentos) {
    const a = c[s.de], b = c[s.para];
    if (!a || !b) continue;
    comparados++;
    const { dist, az } = distanciaAzimute(a, b);
    const lateral = Math.abs(Math.sin(((az - s.azimute) * Math.PI) / 180)) * Math.max(dist, s.distancia);
    const tolD = Math.max(0.15, dist * 0.001);
    const tolLat = Math.max(0.2, dist * 0.002);
    if (Math.abs(dist - s.distancia) > tolD) divergentes.push(`${s.de}→${s.para}: o texto diz ${fmt(s.distancia)} m e as coordenadas dão ${fmt(dist)} m`);
    else if (lateral > tolLat) divergentes.push(`${s.de}→${s.para}: o azimute escrito difere das coordenadas em ${(((az - s.azimute + 540) % 360) - 180).toFixed(2)}°`);
  }
  return { comparados, divergentes };
}

/** Roda C0, C2 (coordenadas e cabeçalho), C3, C4 e C5 sobre a leitura do extrator. Não remove nada do que foi lido. */
export function refinarLeitura(textoBruto: string, lido: MemorialLido): MemorialLido {
  const camadas: CamadaRegistro[] = [];
  const motivos: string[] = [];
  const cls = classificarDocumento(textoBruto);
  camadas.push({ camada: 'C0', nome: 'Classificação', resultado: 'usada', detalhe: `${cls.formato}${cls.pistas.length ? ` (${cls.pistas.join('; ')})` : ''}` });

  // C2 complementar: UF pelo estado, "Cidade-UF" ou município (IBGE) citado, quando o cabeçalho não traz a UF
  if (!lido.uf) {
    const u = ufsCitadas(textoBruto)[0];
    if (u && u.peso >= 3) { lido.uf = u.uf; lido.avisos.push(`UF ${u.uf} deduzida do texto (${u.pistas.join('; ')}). Confira.`); }
  }
  // C2 complementar: cabeçalho em m² e coordenadas por vértice (rótulos, letras de hemisfério e sinais faltando)
  const avisosCab = completarCabecalho(textoBruto, lido);
  if (avisosCab.length) { lido.avisos.push(...avisosCab); camadas.push({ camada: 'C2', nome: 'Cabeçalho (unidades)', resultado: 'aplicada', detalhe: avisosCab[0] }); }
  const geo = extrairCoordenadasTexto(normalizarOcr(textoBruto));
  const novas = Object.keys(geo.coords).filter((k) => !lido.coordenadas?.[k]);
  if (novas.length) {
    lido.coordenadas = { ...(lido.coordenadas ?? {}) };
    for (const k of novas) lido.coordenadas[k] = { lat: geo.coords[k].lat, lon: geo.coords[k].lon };
    if (novas.some((k) => geo.coords[k].sinalDeduzido)) lido.avisos.push(...geo.avisos);
    camadas.push({ camada: 'C2', nome: 'Coordenadas por vértice', resultado: 'aplicada', detalhe: `${Object.keys(lido.coordenadas).length} vértice(s) com coordenadas` });
  } else camadas.push({ camada: 'C2', nome: 'Coordenadas por vértice', resultado: Object.keys(lido.coordenadas ?? {}).length ? 'usada' : 'nao_aplicavel' });

  // Sem geometria alguma: recusa clara em vez de entregar desenho vazio
  if (!lido.segmentos.length) {
    const nCoord = Object.keys(lido.coordenadas ?? {}).length;
    if (cls.formato === 'sem_geometria' && nCoord < 3) lido.avisos.push('Este documento não traz azimutes, distâncias nem coordenadas de vértices: não há geometria para desenhar. Envie o memorial com a descrição do perímetro.');
    const corr0 = correlacionar(textoBruto, lido, cls.formato, cls.datum);
    camadas.push({ camada: 'C3b', nome: 'Correlação entre pontos de referência', resultado: 'usada', detalhe: `pontuação ${corr0.pontuacao}, ${corr0.conflitos} conflito(s)` });
    lido.leitura = { formato: cls.formato, datumDeclarado: cls.datum, confianca: 'baixa', motivos: ['nenhum lado reconhecido'], camadas, correlacao: corr0 };
    return lido;
  }

  // C3/C4: validação por fechamento + coordenadas; reparo com evidência independente
  const cab = { perimetroM: lido.perimetroM, areaHa: lido.areaHa };
  let conf = conferirPoligonal(lido.segmentos, cab);
  const v0 = validarContraCoordenadas(lido);
  // O reparo NÃO altera os lados lidos: a leitura continua fiel ao documento. O que seria corrigido (e se a poligonal passa a fechar)
  // vai em `leitura.reparos`; quem aplica a correção é o fluxo de leitura dos documentos (corrigirDistancias), com aviso ao usuário.
  let reparos: string[] = [];
  let reparadaFecha = false;
  if (v0.divergentes.length && lido.coordenadas) {
    const corr = corrigirDistancias(lido.segmentos.map((x) => ({ ...x })), lido.coordenadas, lido.perimetroM);
    if (corr.correcoes.length) {
      reparos = corr.correcoes.map(textoCorrecao);
      reparadaFecha = conferirPoligonal(corr.segs, cab).valido;
      camadas.push({ camada: 'C4', nome: 'Reparo por coordenadas + perímetro', resultado: 'aplicada', detalhe: `${reparos.length} distância(s) a corrigir; com a correção a poligonal ${reparadaFecha ? 'fecha' : 'continua sem fechar'}` });
    }
  }
  lido.conferencia = conf;
  const v1 = v0;
  if (v1.divergentes.length && !reparos.length) for (const d of v1.divergentes) lido.avisos.push(`Suspeita: ${d}. Confira no documento.`);
  camadas.push({
    camada: 'C3', nome: 'Validação (fechamento, PER, área, coordenadas)', resultado: conf.valido && !v1.divergentes.length ? 'usada' : 'sem_efeito',
    detalhe: `fechamento ${conf.erroFechamentoM.toFixed(2)} m; ${v1.comparados} lado(s) conferidos com coordenadas, ${v1.divergentes.length} divergente(s)`,
  });

  // C5: confiança
  let confianca: Confianca;
  if (!conf.valido && reparadaFecha) { confianca = 'media'; motivos.push(...conf.problemas, 'fecha depois da correção por coordenadas + perímetro'); }
  else if (!conf.valido) { confianca = 'baixa'; motivos.push(...conf.problemas); }
  else {
    const garantias = [lido.perimetroM ? 'soma dos lados = PER' : undefined, lido.areaHa ? 'área confere' : undefined, v1.comparados ? 'lados batem com as coordenadas' : undefined].filter(Boolean) as string[];
    motivos.push(`fecha em ${conf.erroFechamentoM.toFixed(2)} m`, ...garantias);
    // Com duas ou mais confirmações independentes (PER, área, coordenadas) os avisos de leitura (sinal deduzido, formato alternativo)
    // já foram confirmados pelos próprios números; com menos que isso, ficam como "a conferir".
    // Exceção: correções feitas PELO fechamento (azimute ambíguo, grau deduzido, marco ajustado) são circulares: sempre ficam "a conferir".
    const circular = lido.avisos.some((a) => /ambíguo|deduzi|Usei /.test(a));
    const avisoDeLeitura = lido.avisos.some((a) => /formato alternativo|modo tolerante|sem sinal/.test(a));
    if (v1.divergentes.length || circular || (avisoDeLeitura && garantias.length < 2)) {
      confianca = 'media'; motivos.push('há avisos de leitura a conferir');
    } else confianca = garantias.length ? 'alta' : 'media';
    if (!garantias.length) motivos.push('sem PER, área ou coordenadas para confirmar a leitura');
  }
  // C3b: correlação entre todos os pontos de referência. Conflito decisivo tira a confiança "alta"; nunca sobe a confiança.
  const corr = correlacionar(textoBruto, lido, cls.formato, cls.datum);
  const decisivos = corr.cruzamentos.filter((c) => c.estado === 'conflito' && c.peso >= 2);
  if (confianca === 'alta' && decisivos.length) { confianca = 'media'; motivos.push(`correlação: ${decisivos[0].detalhe}`); }
  for (const c of corr.cruzamentos) if (c.estado === 'conflito' && c.reparo && !lido.avisos.includes(c.reparo)) lido.avisos.push(`Correlação: ${c.detalhe}. ${c.reparo}.`);
  camadas.push({ camada: 'C3b', nome: 'Correlação entre pontos de referência', resultado: corr.conflitos ? 'sem_efeito' : 'usada', detalhe: `pontuação ${corr.pontuacao}/100, ${corr.cruzamentos.filter((c) => c.estado !== 'ausente').length} cruzamento(s), ${corr.conflitos} conflito(s)` });
  lido.leitura = { formato: cls.formato, datumDeclarado: cls.datum, confianca, motivos, camadas, reparos, correlacao: corr };
  return lido;
}
