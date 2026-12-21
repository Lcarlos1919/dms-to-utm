import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { MAX_PDF_SIZE } from "@/lib/pdf-validation"
import { lerCoordenadaInicial, lerMemorial } from "@/lib/geomark-core/memorial"
import { lerRodapePlanta } from "@/lib/geomark-core/planta"
import { corrigirDistancias, textoCorrecao } from "@/lib/geomark-core/correcao"
import { ErroPdf, lerPaginasComOcr, motoresDisponiveis, ORDEM_BARATA, ORDEM_PRECISA, type Motor } from "@/lib/ocr/paginas"
import { llmSombraAtivo, lerComLLMSombra } from "@/lib/ocr/llm-sombra"
import { compararLeituras } from "@/lib/geomark-core/auditoria-llm"
import { geminiConfigurado, transcreverPaginasComGemini } from "@/lib/ocr/gemini"
import { avisosDeFuso, fusoSugerido } from "@/lib/geomark-core/regioes"
import { escolherMelhor } from "@/lib/geomark-core/candidatos"
import { candidatosDePaginas } from "@/lib/geomark-core/janelas"
import { detectarAmbiguidades } from "@/lib/geomark-core/ambiguidades"
import { FUSO_PADRAO, type AzimuteDados } from "@/lib/azimute/tipos"
import { contarPistas, criarDiagnostico, registrar, resumirPilha, type Diagnostico } from "@/lib/engine/diagnostico"

const MAX_PAGINAS = 30

export class ErroLeitura extends Error {
  constructor(
    public codigo: string,
    mensagem: string,
    public status = 400,
  ) {
    super(mensagem)
  }
}

/**
 * Texto de todas as páginas, na ordem de leitura. Páginas digitalizadas passam pelo OCR.
 * Roda só no servidor.
 */
async function textoDoPdf(bytes: Uint8Array, ordem: Motor[] = ORDEM_BARATA): Promise<{ texto: string; avisos: string[]; motores: Motor[]; porPagina: string[] }> {
  if (bytes.byteLength > MAX_PDF_SIZE) throw new ErroLeitura("PDF_MUITO_GRANDE", "O PDF excede o tamanho máximo permitido.")
  try {
    const leitura = await lerPaginasComOcr(bytes, { maxPaginas: MAX_PAGINAS, ordem })
    return { texto: leitura.texto, avisos: leitura.avisos, motores: leitura.motores ?? [], porPagina: leitura.porPagina ?? [] }
  } catch (e) {
    if (e instanceof ErroPdf) throw new ErroLeitura(e.codigo, e.message)
    throw e
  }
}

async function baixar(path: string): Promise<Uint8Array> {
  const { data, error } = await createAdminClient().storage.from("memoriais").download(path)
  if (error || !data) throw new ErroLeitura("ARQUIVO_AUSENTE", "Não foi possível carregar o arquivo do projeto.", 404)
  return new Uint8Array(await data.arrayBuffer())
}

export interface ResultadoLeitura {
  dados: AzimuteDados
  status: "lido" | "erro_leitura"
  /** Eventos por etapa da leitura (provedor de OCR, contagens, erros, fallbacks, tempos). */
  eventos: Diagnostico["eventos"]
}

/**
 * Filtro de verificação com a segunda API: relê o memorial inteiro com o Gemini e só aceita a leitura
 * se a poligonal dela fecha (fechamento, PER e área). Nunca troca uma leitura válida por outra não validada.
 */
async function conferirComSegundaLeitura(
  bytes: Uint8Array,
  atual: ReturnType<typeof lerMemorial> | null,
  avisos: string[],
  porPagina: string[] = [],
): Promise<ReturnType<typeof lerMemorial> | null> {
  const precisa = !atual || atual.segmentos.length === 0 || (atual.conferencia !== undefined && !atual.conferencia.valido)
  if (!precisa || !geminiConfigurado()) return atual
  try {
    const { getDocumentProxy } = await import("unpdf")
    const pdf = await getDocumentProxy(bytes.slice())
    const todas = Array.from({ length: Math.min(pdf.numPages, MAX_PAGINAS) }, (_, i) => i + 1)
    // Só as páginas da tabela do perímetro (menos tokens); sem pista de texto, manda tudo.
    const daTabela = todas.filter((n) => /AZIMUTE|DIST[ÂA]NCIA|V[ÉE]RTICE|CONFRONTA/i.test(porPagina[n - 1] ?? ""))
    const paginas = daTabela.length && daTabela.length < todas.length ? daTabela : todas
    const transcritas = await transcreverPaginasComGemini(bytes, paginas)
    const texto = paginas.map((n) => transcritas.get(n) ?? "").join("\n")
    const segunda = lerMemorial(texto)
    if (segunda.conferencia?.valido) {
      avisos.push("Tabela do perímetro conferida pela segunda leitura (Gemini): a poligonal fecha com o PER e a área. Confira com o documento original.")
      return segunda
    }
    avisos.push(`A segunda leitura (Gemini) também não fechou a poligonal${segunda.conferencia ? `: ${segunda.conferencia.problemas.join("; ")}` : ""}. Revise a tabela.`)
    return atual
  } catch {
    avisos.push("Não foi possível fazer a segunda leitura (Gemini) da tabela do perímetro.")
    return atual
  }
}

/**
 * Lê memorial e planta do projeto e monta o JSON de azimute_dados.
 * Não guarda o texto dos PDFs nem o nome do proprietário.
 */
export async function lerDocumentosDoProjeto(memorialPath: string, plantaPath: string | null, userId?: string | null): Promise<ResultadoLeitura> {
  const avisos: string[] = []
  const diag = criarDiagnostico("leitura")
  const t0 = Date.now()
  const ms = () => Date.now() - t0
  const memorialBytes = await baixar(memorialPath)
  registrar(diag, "download", "info", "Memorial baixado.", { bytes: memorialBytes.byteLength, plantaInformada: Boolean(plantaPath), ms: ms() })
  let memorialTexto = ""
  let memorialLido: ReturnType<typeof lerMemorial> | null = null
  let porPaginaMemorial: string[] = []
  let tentouGemini = false
  try {
    // Cascata econômica: texto nativo (grátis) -> OCR só nas páginas sem texto, começando pelo motor mais barato.
    // Quem decide se a leitura serve é o fechamento do polígono (PER e área do próprio memorial), não o motor.
    const leitura = await textoDoPdf(memorialBytes, ORDEM_BARATA)
    memorialTexto = leitura.texto
    porPaginaMemorial = leitura.porPagina
    avisos.push(...leitura.avisos)
    tentouGemini = leitura.motores.includes("gemini")
    memorialLido = memorialTexto.trim() ? lerMemorial(memorialTexto) : null
    let fecha = memorialLido?.conferencia?.valido === true
    registrar(diag, "ocr_memorial", memorialTexto.trim() ? "info" : "erro", memorialTexto.trim() ? "Texto do memorial extraído." : "Nenhum texto extraído do memorial.", {
      motores: leitura.motores,
      paginas: leitura.porPagina.length,
      caracteresPorPagina: leitura.porPagina.map((p) => p.length),
      avisosOcr: leitura.avisos,
      pistas: contarPistas(memorialTexto),
      ms: ms(),
    })
    registrar(diag, "leitor_memorial", memorialLido?.segmentos.length ? "info" : "erro", `${memorialLido?.segmentos.length ?? 0} segmentos lidos; polígono ${fecha ? "fecha" : "não fecha"}.`, {
      segmentos: memorialLido?.segmentos.length ?? 0,
      fecha,
      conferencia: memorialLido?.conferencia ? { valido: memorialLido.conferencia.valido, problemas: memorialLido.conferencia.problemas } : null,
      areaHa: memorialLido?.areaHa ?? null,
      perimetroM: memorialLido?.perimetroM ?? null,
      lote: memorialLido?.lote ?? null,
      gleba: memorialLido?.gleba ?? null,
      municipio: memorialLido?.municipio ?? null,
    })
    // Camada de páginas (sem custo): PDF de 2+ páginas que não fechou é relido só com as páginas úteis (sem capa/ART/ruído),
    // por trecho e por página. Vence quem fecha (mesma pontuação dos motores); nada é trocado por leitura pior.
    if (!fecha && leitura.porPagina.length >= 2) {
      const janelas = candidatosDePaginas(leitura.porPagina)
      if (janelas.length) {
        const lidas = janelas.map((j) => lerMemorial(j.texto))
        const k = escolherMelhor([memorialLido, ...lidas])
        registrar(diag, "camada_paginas", k > 0 ? "info" : "aviso", k > 0 ? `Leitura só com ${janelas[k - 1].rotulo} (págs. ${janelas[k - 1].paginas.join(", ")}) venceu a do PDF inteiro.` : "Leituras por página não superaram a do PDF inteiro.", {
          candidatos: janelas.map((j, i) => ({ rotulo: j.rotulo, paginas: j.paginas, segmentos: lidas[i].segmentos.length, fecha: lidas[i].conferencia?.valido ?? false })),
          ms: ms(),
        })
        if (k > 0) {
          memorialTexto = janelas[k - 1].texto
          memorialLido = lidas[k - 1]
          fecha = memorialLido.conferencia?.valido === true
          avisos.push(`Leitura feita só com ${janelas[k - 1].rotulo} do PDF (as outras páginas foram ignoradas).`)
        }
      }
    }
    const segundoMotor = motoresDisponiveis(ORDEM_PRECISA)[0]
    if (!fecha && leitura.motores.length > 0 && segundoMotor && segundoMotor !== leitura.motores[0]) {
      // Não fechou: escala para o OCR dedicado (mais caro) e fica com a leitura que fechar.
      const precisa = await textoDoPdf(memorialBytes, ORDEM_PRECISA)
      const lido2 = precisa.texto.trim() ? lerMemorial(precisa.texto) : null
      registrar(diag, "ocr_fallback", lido2?.conferencia?.valido ? "info" : "aviso", `Releitura com OCR dedicado (${precisa.motores.join(", ") || "?"}): ${lido2?.segmentos.length ?? 0} segmentos, ${lido2?.conferencia?.valido ? "fecha" : "não fecha"}.`, {
        motores: precisa.motores,
        caracteres: precisa.texto.length,
        segmentos: lido2?.segmentos.length ?? 0,
        fecha: lido2?.conferencia?.valido ?? false,
        ms: ms(),
      })
      if (lido2 && escolherMelhor([memorialLido, lido2]) === 1) {
        memorialTexto = precisa.texto
        memorialLido = lido2
        avisos.length = 0
        avisos.push(...precisa.avisos)
        if (lido2.conferencia?.valido) avisos.push("A primeira leitura não fechou o polígono; a releitura com o OCR dedicado fechou.")
      } else {
        avisos.push("A releitura com o OCR dedicado também não fechou o polígono: revise a tabela.")
      }
    }
  } catch (e) {
    if (e instanceof ErroLeitura && e.codigo === "PDF_MUITO_GRANDE") throw e
    registrar(diag, "ocr_memorial", "erro", "Falha ao extrair o texto do memorial (OCR/PDF).", {
      erro: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300),
      pilha: resumirPilha(e),
      ms: ms(),
    })
    avisos.push("Não foi possível ler o texto do memorial.")
  }
  if (!memorialTexto.trim()) avisos.push("O PDF do memorial parece ser uma imagem (sem texto). Preencha a tabela manualmente.")

  let planta: AzimuteDados["planta"] = {}
  if (plantaPath) {
    try {
      const plantaLida = await textoDoPdf(await baixar(plantaPath))
      avisos.push(...plantaLida.avisos.map((a) => `Planta: ${a}`))
      const rodape = lerRodapePlanta(plantaLida.texto)
      registrar(diag, "ocr_planta", rodape.areaHa || rodape.perimetroM || rodape.lote ? "info" : "aviso", "Rodapé da planta lido.", {
        motores: plantaLida.motores,
        caracteres: plantaLida.texto.length,
        rodape,
        ms: ms(),
      })
      planta = {
        lote: rodape.lote,
        gleba: rodape.gleba,
        areaHa: rodape.areaHa,
        perimetroM: rodape.perimetroM,
      }
      if (!rodape.areaHa && !rodape.perimetroM) avisos.push("Não foi possível ler área e perímetro no rodapé da planta; confira visualmente.")
    } catch (e) {
      registrar(diag, "ocr_planta", "erro", "Falha ao ler a planta.", { erro: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300), pilha: resumirPilha(e), ms: ms() })
      avisos.push("Não foi possível ler o texto da planta; confira visualmente.")
    }
  } else if (porPaginaMemorial.length > 1 && porPaginaMemorial[0].trim()) {
    // Sem planta enviada: em memorial INCRA/CEER escaneado a página 1 costuma ser a planta. Reaproveita o texto já lido (sem novo OCR).
    const rodape = lerRodapePlanta(porPaginaMemorial[0])
    if (rodape.areaHa || rodape.perimetroM || rodape.lote || rodape.gleba) {
      registrar(diag, "ocr_planta", "info", "Planta lida da página 1 do próprio PDF do memorial.", { pagina: 1, rodape, ms: ms() })
      planta = { lote: rodape.lote, gleba: rodape.gleba, areaHa: rodape.areaHa, perimetroM: rodape.perimetroM }
    }
  }

  const antesGemini = avisos.length
  const memorial = tentouGemini ? memorialLido : await conferirComSegundaLeitura(memorialBytes, memorialLido, avisos, porPaginaMemorial)
  if (avisos.length > antesGemini) registrar(diag, "gemini", "info", "Segunda leitura (Gemini) avaliada.", { avisos: avisos.slice(antesGemini), ms: ms() })
  if (memorial) avisos.push(...memorial.avisos)
  let segmentos = (memorial?.segmentos ?? []).map((s) => ({
    de: s.de,
    para: s.para,
    azimute: s.azimute,
    azimuteTexto: s.azimuteTexto,
    tipo: s.tipo,
    distancia: s.distancia,
    ...(s.confrontante ? { confrontante: s.confrontante } : {}),
  }))

  // Distância que contradiz as coordenadas escritas no memorial: corrige só quando o perímetro declarado confirma.
  const corr = corrigirDistancias(segmentos, memorial?.coordenadas, memorial?.perimetroM)
  segmentos = corr.segs
  for (const c of corr.correcoes) avisos.push(textoCorrecao(c))
  for (const suspeita of corr.suspeitas) avisos.push(suspeita)

  // Coordenada de partida e fuso declarados no próprio memorial (quando existem).
  const coord = memorialTexto.trim() ? lerCoordenadaInicial(memorialTexto, memorial?.inicio) : undefined
  const fusoTexto = coord?.fuso && coord.fuso >= 18 && coord.fuso <= 25 ? coord.fuso : undefined
  let fuso = fusoTexto ?? fusoSugerido(memorial?.uf, FUSO_PADRAO)
  if (!fusoTexto && coord?.lon !== undefined) {
    const f = Math.floor((coord.lon + 180) / 6) + 1
    if (f >= 18 && f <= 25) fuso = f
  }
  const fusoDeclarado = Boolean(fusoTexto) || coord?.lon !== undefined
  avisos.push(...avisosDeFuso(memorial?.uf, fuso, fusoDeclarado))

  // Identificação que o memorial não trouxe pode vir da planta (rodapé). Só completa, nunca troca o que o memorial diz.
  const gleba = memorial?.gleba ?? planta.gleba
  const lote = memorial?.lote ?? planta.lote
  if (memorial && !memorial.gleba && planta.gleba) avisos.push(`Gleba ${planta.gleba} lida da planta (o memorial não a trouxe): confira.`)
  if (memorial && !memorial.gleba && !planta.gleba) avisos.push("Gleba não identificada no memorial nem na planta: preencha a gleba, senão o lote não pode ser localizado com segurança na base fundiária.")

  // Datum: a tabela de azimutes não traz coordenadas, então o GeoMark posiciona pela base fundiária (SIRGAS 2000) ou pelo
  // ponto que o usuário informar. Memoriais dos anos 80 foram feitos em Córrego Alegre/SAD 69; isso não é presumido em silêncio.
  if (memorial && !coord?.datum) {
    avisos.push(`O memorial não declara o datum nem o fuso UTM. O resultado sai em SIRGAS 2000, fuso ${fuso}, posicionado pela base fundiária ou pelo ponto que você informar. Memoriais de 1980 a 2005 costumam ser SAD 69 (e os anteriores, Córrego Alegre), mas como a tabela é só de azimutes e distâncias, o datum não altera o desenho; ele só desloca o lote no mapa (dezenas de metros entre SAD 69 e SIRGAS 2000), e o encaixe pela base fundiária (SIRGAS 2000) já corrige isso.`)
  } else if (coord?.datum === "SAD69" || coord?.datum === "Córrego Alegre") {
    avisos.push(`O memorial declara datum ${coord.datum}: a coordenada de partida será convertida para SIRGAS 2000 (parâmetros IBGE R.PR 1/2005, precisão de 1 a 5 m).`)
  }

  const dados: AzimuteDados = {
    versao: 1,
    cabecalho: {
      lote,
      gleba,
      nomeGleba: memorial?.nomeGleba,
      municipio: memorial?.municipio,
      uf: memorial?.uf,
      areaHa: memorial?.areaHa,
      perimetroM: memorial?.perimetroM,
      inicio: memorial?.inicio,
    },
    planta,
    fuso,
    hemisferio: coord?.hemisferio ?? (coord?.lat !== undefined && coord.lat > 0 ? "N" : "S"),
    datum: "SIRGAS 2000",
    segmentos,
    avisosLeitura: avisos.slice(0, 50).map((a) => a.slice(0, 800)),
    lidoEm: new Date().toISOString(),
    revisadoEm: null,
    fusoDeclarado,
    perguntas: memorial
      ? detectarAmbiguidades({
          formato: memorial.leitura?.formato ?? "sem_geometria",
          datumDeclarado: coord?.datum ?? memorial.leitura?.datumDeclarado,
          uf: memorial.uf,
          fuso,
          fusoDeclarado,
          temCoordenadas: Boolean(coord),
        })
      : [],
    ...(coord ? { coordenadaMemorial: coord } : {}),
    base: null,
    candidatas: [],
    ancora: null,
    pendencia: null,
  }
  // LLM em sombra (só teste/admin, desligado por padrão): compara com as regras e registra; não altera a leitura.
  if (memorialTexto.trim() && llmSombraAtivo(userId)) {
    const sombra = await lerComLLMSombra(memorialTexto)
    const cmp = sombra.leitura
      ? compararLeituras(
          { lote, gleba, municipio: memorial?.municipio, uf: memorial?.uf, areaHa: memorial?.areaHa, perimetroM: memorial?.perimetroM, segmentos },
          sombra.leitura,
        )
      : null
    registrar(diag, "llm_sombra", sombra.erro ? "aviso" : cmp?.concordam ? "info" : "aviso", sombra.erro ? `LLM em sombra falhou: ${sombra.erro}` : cmp?.concordam ? "LLM concorda com as regras." : `LLM diverge das regras em ${cmp?.divergencias.length} ponto(s).`, {
      provedor: sombra.provedor,
      modelo: sombra.modelo,
      tokensEntrada: sombra.tokensEntrada,
      tokensSaida: sombra.tokensSaida,
      ms: sombra.ms,
      formatoLLM: sombra.leitura?.formato ?? null,
      datumLLM: sombra.leitura?.datum ?? null,
      observacoesLLM: sombra.leitura?.observacoes?.slice(0, 300) ?? null,
      segmentosRegras: segmentos.length,
      segmentosLLM: sombra.leitura?.segmentos.length ?? null,
      divergencias: cmp?.divergencias.slice(0, 30) ?? [],
    })
  }
  registrar(diag, "leitura_final", segmentos.length ? "info" : "erro", `Leitura concluída: ${segmentos.length} segmentos.`, {
    segmentos: segmentos.length,
    lote: lote ?? null,
    gleba: gleba ?? null,
    municipio: memorial?.municipio ?? null,
    perimetroMemorialM: memorial?.perimetroM ?? null,
    perimetroPlantaM: planta.perimetroM ?? null,
    avisos: avisos.slice(0, 20),
    ms: ms(),
  })
  return { dados, status: segmentos.length ? "lido" : "erro_leitura", eventos: diag.eventos }
}
