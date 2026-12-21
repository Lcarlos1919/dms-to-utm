import type { Aviso, ItemTexto, OpcoesMotor, ResultadoMotor, Geometria, Vertice, VerticeBruto } from "./tipos";
import { extrairVertices } from "./parser";
import { verticesDeProsa } from "./prosa";
import { verticesDeProsaUtm } from "./prosa-utm";
import { reconstruirLinhas } from "./texto";
import { textoEmColunas } from "./colunas";
import { fusoProvavelUtm } from "./fuso-provavel";
import { ufsCitadas } from "../geomark-core/municipios";
import { CAIXA_UF } from "../geomark-core/correlacao";
import { conferirTotais, correlacionarUtm } from "./correlacao";
import { coordenadasUtmDoTexto } from "./prosa-utm";
import { arredondar3, descobrirEpsgUtm, fusoUtm, geograficasParaUtm, montarCrs } from "./utm";
import { calcularGeometria } from "./geometria";
import { distanciaGeodesica } from "./geodesia";
import { separarPartes } from "./partes";
import { avisoFusoDiferente, detectarParametrosMemorial } from "./detectar-parametros";

/**
 * Vértice digitado à mão (ou vindo de outra fonte): só código, lon e lat (graus decimais) são obrigatórios.
 * Padrões: vante = próximo vértice da lista (o último aponta para o primeiro);
 * distância = geodésica até a vante (arredondada a 2 casas); demais campos vazios/null.
 */
export type EntradaVertice = Pick<VerticeBruto, "codigo" | "lon" | "lat"> &
  Partial<Omit<VerticeBruto, "seq" | "codigo" | "lon" | "lat">>;

/** Pipeline a partir de vértices já estruturados (fuso, UTM, geometria, avisos). */
export function processarVertices(
  entrada: EntradaVertice[],
  opcoes: OpcoesMotor = {},
  avisosIniciais: Aviso[] = [],
): ResultadoMotor {
  const {
    limiteDivergenciaM = 0.1,
    fusoDeclarado,
    hemisferioDeclarado,
    fusoMin = 18,
    fusoMax = 25,
  } = opcoes;

  if (entrada.length === 0) {
    return {
      ok: false,
      avisos: avisosIniciais,
      erro: { codigo: "NENHUM_VERTICE", mensagem: "Não encontramos a tabela de vértices. Você pode digitá-los manualmente." },
    };
  }

  const n = entrada.length;
  const porCodigo = new Map(entrada.map((e) => [e.codigo, e]));
  const brutos: VerticeBruto[] = entrada.map((e, i) => {
    const proximo = entrada[(i + 1) % n]!;
    const vante = e.vante ?? proximo.codigo;
    const alvo = porCodigo.get(vante) ?? proximo;
    return {
      seq: i + 1,
      codigo: e.codigo,
      lonDms: e.lonDms ?? "",
      latDms: e.latDms ?? "",
      lon: e.lon,
      lat: e.lat,
      altitude: e.altitude ?? null,
      vante,
      azimuteDms: e.azimuteDms ?? "",
      distancia: e.distancia ?? Math.round(distanciaGeodesica(e.lon, e.lat, alvo.lon, alvo.lat) * 100) / 100,
      confrontacao: e.confrontacao ?? "",
    };
  });

  const coordenadaInvalida = brutos.some(
    (vertice) =>
      !Number.isFinite(vertice.lon) ||
      !Number.isFinite(vertice.lat) ||
      vertice.lon < -180 ||
      vertice.lon > 180 ||
      vertice.lat < -80 ||
      vertice.lat > 84 ||
      (vertice.altitude !== null && !Number.isFinite(vertice.altitude)) ||
      !Number.isFinite(vertice.distancia) ||
      vertice.distancia < 0,
  );
  if (coordenadaInvalida) {
    return {
      ok: false,
      avisos: avisosIniciais,
      erro: {
        codigo: "COORDENADA_INVALIDA",
        mensagem: "O memorial contém coordenadas, altitude ou distâncias inválidas para a conversão.",
      },
    };
  }

  const lonMedia = brutos.reduce((s, v) => s + v.lon, 0) / n;
  const latMedia = brutos.reduce((s, v) => s + v.lat, 0) / n;
  const referenciaCalculada = descobrirEpsgUtm(lonMedia, latMedia);
  const hemisferiosDosVertices = new Set(
    brutos.filter((vertice) => vertice.lat !== 0).map((vertice) => (vertice.lat < 0 ? "S" : "N")),
  );

  if (hemisferiosDosVertices.size > 1) {
    return {
      ok: false,
      avisos: avisosIniciais,
      erro: {
        codigo: "COORDENADA_INVALIDA",
        mensagem: "Os vértices estão em hemisférios diferentes; não é seguro projetar o polígono em uma única zona UTM.",
      },
    };
  }

  const fuso = fusoDeclarado ?? referenciaCalculada.fuso;
  const hemisferio = hemisferioDeclarado ?? referenciaCalculada.hemisferio;
  const epsg = hemisferio === "S" ? 31960 + fuso : 31954 + fuso;

  if (hemisferiosDosVertices.size === 1 && hemisferiosDosVertices.has(hemisferio === "S" ? "N" : "S")) {
    return {
      ok: false,
      avisos: avisosIniciais,
      erro: {
        codigo: "PARAMETROS_INCOMPATIVEIS",
        mensagem: `O hemisfério ${hemisferio} declarado no memorial não corresponde ao sinal das coordenadas.`,
      },
    };
  }

  if (hemisferio !== "S" || !Number.isInteger(fuso) || fuso < fusoMin || fuso > fusoMax) {
    return {
      ok: false,
      avisos: avisosIniciais,
      erro: {
        codigo: "FUSO_NAO_SUPORTADO",
        mensagem:
          hemisferio !== "S"
            ? "A conversão deste memorial aceita apenas coordenadas no hemisfério Sul."
            : `Fuso ${fuso}${hemisferio} fora da faixa suportada (${fusoMin}S a ${fusoMax}S).`,
      },
    };
  }

  const avisos: Aviso[] = [...avisosIniciais];
  if (fusoDeclarado !== undefined && fusoDeclarado !== referenciaCalculada.fuso) {
    avisos.push(avisoFusoDiferente(fusoDeclarado, referenciaCalculada.fuso));
  }
  if (new Set(brutos.map((v) => fusoUtm(v.lon))).size > 1) {
    avisos.push({
      codigo: "MULTIPLOS_FUSOS",
      mensagem: `Vértices em mais de um fuso; usado o fuso ${fuso}${hemisferio}${fusoDeclarado ? " (declarado no memorial)" : " (pela média)"}.`,
    });
  }

  const vertices: Vertice[] = brutos.map((v) => {
    const { este, norte } = geograficasParaUtm(v.lon, v.lat, fuso, true);
    return { ...v, este: arredondar3(este), norte: arredondar3(norte), editado: false };
  });

  const { geometria, avisos: avisosGeo } = calcularGeometria(vertices, limiteDivergenciaM);
  return { ok: true, crs: montarCrs(fuso, hemisferio, epsg), vertices, geometria, avisos: [...avisos, ...avisosGeo] };
}

/** Separa perímetros de um memorial multiparte, processa o escolhido e resume os demais. */
function processarEntradaComPartes<T extends EntradaVertice & { vante: string }>(
  vertices: T[],
  opcoes: OpcoesMotor,
  opcoesFuso: OpcoesMotor,
  avisosBase: Aviso[],
): ResultadoMotor {
  const partes = separarPartes(vertices);
  if (partes.length > 1) {
    const escolhida = Math.min(Math.max(opcoes.parte ?? 1, 1), partes.length);
    const resultado = processarVertices(partes[escolhida - 1]!, opcoesFuso, avisosBase);
    const todas = partes.map((p) => processarVertices(p, opcoesFuso));
    const resumo = todas
      .map((r, i) => `parte ${i + 1}: ${partes[i]!.length} vértices${r.ok ? `, ${r.geometria.areaHa.toFixed(4).replace(".", ",")} ha` : ""}`)
      .join("; ");
    const todasPartes = todas.every((r) => r.ok)
      ? todas.map((r) => (r.ok ? { vertices: r.vertices, areaM2: r.geometria.areaM2, perimetroM: r.geometria.perimetroGradeM } : null)).filter((x): x is NonNullable<typeof x> => x !== null)
      : undefined;
    return {
      ...resultado,
      ...(resultado.ok ? { partes: { total: partes.length, escolhida }, ...(todasPartes ? { todasPartes } : {}) } : {}),
      avisos: [
        {
          codigo: "MEMORIAL_MULTIPARTE",
          mensagem: `O memorial tem ${partes.length} partes (${resumo}). Foi processada a parte ${escolhida}; escolha outra parte no projeto ou envie as demais como projetos separados.`,
        },
        ...resultado.avisos,
      ],
    };
  }
  return processarVertices(vertices, opcoesFuso, avisosBase);
}

/** Pipeline completo a partir do texto do memorial (todas as páginas, com \n entre linhas). */
export function processarTexto(texto: string, opcoes: OpcoesMotor = {}): ResultadoMotor {
  if (texto.trim() === "") {
    return {
      ok: false,
      avisos: [],
      erro: { codigo: "PDF_SEM_TEXTO", mensagem: "Este PDF parece ser uma imagem. Envie o memorial original gerado pelo SIGEF." },
    };
  }
  const parametros = detectarParametrosMemorial(texto);
  if (!parametros.ok) {
    return { ok: false, erro: parametros.erro, avisos: parametros.avisos };
  }

  const opcoesFuso = {
    ...opcoes,
    fusoDeclarado: opcoes.fusoDeclarado ?? parametros.parametros.fusoDeclarado,
    hemisferioDeclarado: opcoes.hemisferioDeclarado ?? parametros.parametros.hemisferioDeclarado,
  };
  const { vertices, avisos } = extrairVertices(texto);
  const datumOrigem = parametros.parametros.datumOrigem;
  const recusaDatum = (): ResultadoMotor => ({
    ok: false,
    avisos: parametros.avisos.filter((a) => a.codigo !== "DATUM_CONVERTIDO"),
    erro: { codigo: "DATUM_NAO_SUPORTADO", mensagem: `O arquivo declara ${datumOrigem}. A conversão de coordenadas geográficas ou tabelas desse datum precisa de uma transformação geodésica validada para SIRGAS 2000; este arquivo não foi convertido para evitar deslocamento dos vértices.` },
  });
  if (datumOrigem && vertices.length > 0) return recusaDatum();
  // Sem tabela: tenta o memorial em texto corrido (coordenadas escritas em cada vértice).
  if (vertices.length === 0) {
    const prosa = verticesDeProsa(texto);
    if (prosa.vertices.length && datumOrigem) return recusaDatum();
    if (prosa.vertices.length) {
      return processarVertices(prosa.vertices, opcoesFuso, [...parametros.avisos, ...avisos, ...prosa.avisos]);
    }
  }
  // Coordenadas UTM planas em texto corrido (sem lon/lat): converte pelo fuso do memorial.
  if (vertices.length === 0) {
    let fusoUtm = opcoesFuso.fusoDeclarado;
    const avisosFuso: Aviso[] = [];
    if (!fusoUtm) {
      // Diário Oficial e similares trazem N/E planas sem fuso: infere pelo Brasil e avisa.
      const provavel = fusoProvavelUtm(texto);
      if (provavel) {
        fusoUtm = provavel.fuso;
        avisosFuso.push({
          codigo: "FUSO_ASSUMIDO",
          mensagem: `O memorial não informa o fuso UTM. Foi assumido o fuso ${provavel.fuso}S${provavel.candidatos.length > 1 ? ` (as coordenadas também cabem em outros fusos, como ${provavel.candidatos.filter((f) => f !== provavel.fuso).join(", ")})` : ""}. Confira a posição no mapa e informe o fuso correto se for outro.`,
        });
      }
    }
    // Correlação: confere distância/azimute escritos e a sequência dos marcos com as coordenadas (e repara dígito mal lido).
    const correl = correlacionarUtm(texto, coordenadasUtmDoTexto(texto));
    const r = correl.relatorio;
    if (r.reparos.length) {
      avisosFuso.push({ codigo: "CORRELACAO_REPARO", mensagem: `${r.reparos.length} coordenada(s) corrigida(s) pela distância e azimute dos lados vizinhos: ${r.reparos.map((x) => `${x.codigo} (N ${x.antes.norte}→${x.depois.norte}, E ${x.antes.este}→${x.depois.este})`).join("; ")}. Confira com o original.` });
    }
    if (r.divergentes.length) {
      avisosFuso.push({ codigo: "CORRELACAO_DIVERGENTE", mensagem: `${r.divergentes.length} de ${r.lados} lados não batem entre coordenadas e distância/azimute escritos (${r.divergentes.slice(0, 5).map((d) => `${d.de}→${d.para}: escrito ${d.distEscrita} m, calculado ${d.distCalculada} m`).join("; ")}${r.divergentes.length > 5 ? "; ..." : ""}). Possível erro de leitura ou do próprio memorial.` });
    }
    if (r.lacunas.length) {
      avisosFuso.push({ codigo: "SEQUENCIA_MARCOS_LACUNA", mensagem: `Faltam marcos na sequência: ${r.lacunas.slice(0, 8).join(", ")}${r.lacunas.length > 8 ? "..." : ""}. Parte do texto pode não ter sido lida.` });
    }
    const utm = verticesDeProsaUtm(texto, fusoUtm, opcoesFuso.hemisferioDeclarado, correl.partes, datumOrigem);
    if (utm.length) {
      const res = processarEntradaComPartes(utm, opcoes, opcoesFuso, [
        ...parametros.avisos,
        ...avisos,
        ...avisosFuso,
        { codigo: "COORDENADAS_UTM_LIDAS", mensagem: "Coordenadas UTM lidas do texto do memorial e convertidas para o sistema geográfico. Confira com o original." },
      ]);
      if (res.ok) {
        // Correlação fechamento × passo típico: o último lado lido volta ao início por uma perna muito maior que os demais =
        // o memorial continua em outra página (ou foi cortado). O polígono "fecha" só porque o motor liga o último ao primeiro.
        const vs = res.vertices;
        const passos = vs.slice(0, -1).map((v, i) => Math.hypot(v.este - vs[i + 1]!.este, v.norte - vs[i + 1]!.norte)).sort((a, b) => a - b);
        const mediana = passos[Math.floor(passos.length / 2)] ?? 0;
        const ult = vs[vs.length - 1], prim = vs[0];
        const volta = ult && prim ? Math.hypot(ult.este - prim.este, ult.norte - prim.norte) : 0;
        if (vs.length >= 10 && mediana > 0 && volta > 1000 && volta > 15 * mediana && !res.partes) {
          res.avisos.push({ codigo: "LEITURA_PARCIAL", mensagem: `O último marco lido (${ult!.codigo}) está a ${Math.round(volta).toLocaleString("pt-BR")} m do primeiro (${prim!.codigo}), muito mais que o espaçamento típico (${Math.round(mediana)} m): o memorial parece continuar em outra página. O polígono foi fechado só para exibição; envie o memorial completo.` });
        }
        // Correlação UF/município citado × posição: o fuso (declarado ou assumido) tem de pôr o memorial dentro da UF indicada pelo texto.
        const uf = ufsCitadas(texto)[0];
        const caixa = uf && uf.peso >= 3 ? CAIXA_UF[uf.uf] : undefined;
        if (caixa && prim) {
          const { lon, lat } = prim;
          if (lon < caixa[0] - 0.15 || lon > caixa[1] + 0.15 || lat < caixa[2] - 0.15 || lat > caixa[3] + 0.15) {
            res.avisos.push({ codigo: "FUSO_FORA_DA_UF", mensagem: `As coordenadas, no fuso ${res.crs.fuso}S, caem fora de ${uf!.uf} (${uf!.pistas.join("; ")}). Confira o fuso e o datum do memorial.` });
          }
        }
        const msgs = res.partes ? [] : conferirTotais(texto, { areaHa: res.geometria.areaHa, perimetroM: res.geometria.perimetroGradeM, fechado: res.geometria.poligonoFechado });
        if (msgs.length) return { ...res, avisos: [...res.avisos, { codigo: "CORRELACAO_DIVERGENTE", mensagem: `Totais do memorial não batem com as coordenadas: ${msgs.join("; ")}.` }] };
      }
      return res;
    }
  }
  return processarEntradaComPartes(vertices, opcoes, opcoesFuso, [...parametros.avisos, ...avisos]);
}

/** Pipeline a partir dos itens de texto de cada página (unpdf / pdfjs-dist). */
export function processarPaginas(paginas: ItemTexto[][], opcoes: OpcoesMotor = {}, tolY = 2, avisosIniciais: Aviso[] = []): ResultadoMotor {
  const texto = paginas.map((p) => reconstruirLinhas(p, tolY).join("\n")).join("\n");
  let resultado = processarTexto(texto, opcoes);
  // Camada de colunas: documento com 2+ colunas (Diário Oficial) tem as linhas misturadas na leitura comum, que pode
  // falhar ou, pior, "ler" coordenadas trocadas. Relê coluna por coluna; vale o resultado das colunas se ele ler
  // vértices e pelo menos tantos quanto a leitura comum. Tabelas que pareçam colunas não leem nada assim e ficam como estavam.
  const col = textoEmColunas(paginas, tolY);
  if (col.colunas > 1) {
    const relido = processarTexto(col.texto, opcoes);
    if (relido.ok && (!resultado.ok || relido.vertices.length >= resultado.vertices.length)) {
      const extras: Aviso[] = [
        { codigo: "COLUNAS_REORDENADAS", mensagem: `O documento tem ${col.colunas} colunas de texto; foram lidas uma após a outra.` },
      ];
      if (!relido.geometria.poligonoFechado || !/inicia-se|ponto\s+(?:inicial|de\s+partida)|fechando|in[ií]cio\s+da\s+descri/i.test(col.texto)) {
        extras.push({
          codigo: "LEITURA_PARCIAL",
          mensagem: "O perímetro lido está incompleto (o memorial continua em outra página ou começa antes do trecho enviado). Estes são os vértices encontrados; envie o memorial completo para fechar o polígono.",
        });
      }
      resultado = { ...relido, avisos: [...extras, ...relido.avisos] };
    }
  }
  return avisosIniciais.length ? { ...resultado, avisos: [...avisosIniciais, ...resultado.avisos] } : resultado;
}

/**
 * Recalcula área, perímetros e fechamento a partir dos vértices do banco (E/N manda; decisão D3).
 * Se algum vértice tem `editado: true`, a divergência de distâncias é ignorada (lon/lat desatualizados).
 */
export function recalcularGeometria(
  vertices: Vertice[],
  opcoes: OpcoesMotor = {},
): { geometria: Geometria; avisos: Aviso[] } {
  const { limiteDivergenciaM = 0.1 } = opcoes;
  return calcularGeometria(vertices, limiteDivergenciaM, vertices.some((v) => v.editado));
}
