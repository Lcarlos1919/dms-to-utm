// Memorial descritivo novo (DOCX editável) a partir dos vértices do projeto. Plano Max.
// O DOCX é um ZIP de XML; o chamador monta o ZIP com criarZip.

export interface VerticeMemorial {
  nome: string
  este: number
  norte: number
  azimuteDms?: string
  distanciaM?: number
  confrontacao?: string
}

export interface DadosMemorial {
  projeto: string
  municipio: string
  cliente?: string
  matricula?: string
  datum: string
  fuso: string
  areaM2: number
  perimetroM: number
  emitidoEm: Date
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
const num = (v: number, d = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d })

const p = (texto: string, opts: { negrito?: boolean; centro?: boolean; tam?: number; espaco?: number } = {}) =>
  `<w:p><w:pPr>${opts.centro ? '<w:jc w:val="center"/>' : '<w:jc w:val="both"/>'}<w:spacing w:after="${opts.espaco ?? 160}"/></w:pPr><w:r><w:rPr>${opts.negrito ? "<w:b/>" : ""}<w:sz w:val="${(opts.tam ?? 11) * 2}"/></w:rPr><w:t xml:space="preserve">${esc(texto)}</w:t></w:r></w:p>`

/** Texto do trecho de cada lado: “segue com azimute X e distância Y m, confrontando com Z, até o vértice N”. */
export function trechos(vs: VerticeMemorial[]): string[] {
  return vs.map((v, i) => {
    const prox = vs[(i + 1) % vs.length]
    const az = v.azimuteDms ? `azimute de ${v.azimuteDms}` : "azimute a confirmar"
    const dist = v.distanciaM && v.distanciaM > 0 ? ` e distância de ${num(v.distanciaM)} m` : ""
    const conf = v.confrontacao?.trim() ? `, confrontando com ${v.confrontacao.trim()}` : ""
    const fim = i === vs.length - 1 ? `, até o vértice ${prox.nome}, ponto inicial, fechando o perímetro` : `, até o vértice ${prox.nome}, de coordenadas N ${num(prox.norte)} m e E ${num(prox.este)} m`
    return `Do vértice ${v.nome}, segue com ${az}${dist}${conf}${fim}.`
  })
}

export function documentoXml(vs: VerticeMemorial[], d: DadosMemorial): string {
  const primeiro = vs[0]
  const corpo = [
    p("MEMORIAL DESCRITIVO", { negrito: true, centro: true, tam: 14, espaco: 240 }),
    p(`Imóvel: ${d.projeto}`, { negrito: true }),
    ...(d.cliente ? [p(`Proprietário/cliente: ${d.cliente}`)] : []),
    ...(d.matricula ? [p(`Matrícula: ${d.matricula}`)] : []),
    ...(d.municipio ? [p(`Município/UF: ${d.municipio}`)] : []),
    p(`Sistema geodésico de referência: ${d.datum}. Coordenadas planas no sistema UTM, ${d.fuso}.`),
    p(`Área: ${num(d.areaM2)} m² (${num(d.areaM2 / 10000, 4)} ha). Perímetro: ${num(d.perimetroM)} m.`),
    p("DESCRIÇÃO DO PERÍMETRO", { negrito: true, espaco: 120 }),
    p(`Inicia-se a descrição no vértice ${primeiro.nome}, de coordenadas N ${num(primeiro.norte)} m e E ${num(primeiro.este)} m.`),
    ...trechos(vs).map((t) => p(t)),
    p(`${d.municipio ? d.municipio.split("/")[0] : "Local"}, ${d.emitidoEm.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "long", year: "numeric" })}.`, { espaco: 600 }),
    p("______________________________________", { centro: true, espaco: 40 }),
    p("Responsável técnico (nome, CREA/CFT/CAU e ART/TRT)", { centro: true, tam: 9 }),
    p("Documento gerado a partir dos vértices do projeto. Revise o texto antes de assinar ou protocolar: a responsabilidade técnica é do profissional que o subscreve.", { tam: 8 }),
  ].join("")
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1134" w:bottom="1417" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`
}

export function arquivosDocx(vs: VerticeMemorial[], d: DadosMemorial): { nome: string; conteudo: string }[] {
  return [
    { nome: "[Content_Types].xml", conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { nome: "_rels/.rels", conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { nome: "word/document.xml", conteudo: documentoXml(vs, d) },
  ]
}
