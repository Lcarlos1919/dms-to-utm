// Memoriais do INCRA/CEER (Rondônia, 1982-1984) usados nos testes.
// Os textos foram TRANSCRITOS À MÃO das imagens dos PDFs (cabeçalho e tabela "DADOS DO PERÍMETRO"), na ordem em que um OCR
// as devolve (de cima para baixo). Não é a saída real do Azure: as variações de OCR (º lido como 9, milhar com espaço etc.)
// são aplicadas nos testes com `ruido`. Cada tabela foi conferida: soma dos lados = PER e fechamento de poucos centímetros
// (exceto o lote 56, em que o azimute D-213→D-212 sai "86°" na imagem e o fechamento só fecha com 88°; ver teste).
const SEP = " "

/** Linha da tabela: [de, para, azimute "G M S", distância, observação]. */
function linhas(rows, fmt) {
  return rows
    .map(([de, para, az, dist, obs = ""]) => {
      const [g, m, s] = az.split(" ")
      return fmt({ de, para, az: `${g}°${m}'${s}"`, g, m, s, dist, obs })
    })
    .join(SEP)
}

const CAB = (c) =>
  `MINISTÉRIO DA AGRICULTURA INSTITUTO NACIONAL DE COLONIZAÇÃO E REFORMA AGRÁRIA COORDENADORIA ESPECIAL DO ESTADO DE RONDÔNIA - C.E.E.R. ${c.projeto} ` +
  `MEMORIAL DESCRITIVO ESTADO DE RONDÔNIA MUNICÍPIO: ${c.municipio} ${c.carimbo ?? ""} IMÓVEL: ${c.imovel} SETOR: ${c.setor ?? ""} ` +
  `GLEBA: ${c.gleba} LOTE: ${c.lote} ÁREA: ${c.area} ha PER: ${c.per} m OBJETO: ${c.objeto} INSTRUMENTO: Teodolito Repetidor ` +
  `MÉTODO EMPREGADO: POLIGONOMÉTRICO - ESTADIMÉTRICO LIMITES E CONFRONTAÇÕES ${c.limites} DADOS DO PERÍMETRO LADOS AZIMUTES COMPRIMENTOS OBSERVAÇÕES `
const RODAPE = " Resp. Técnico: CONFERE: VISTO: (INCRA) Porto Velho - RO"

export const memoriais = {
  lote56: {
    arquivo: "Memorial_descritivo (2).pdf",
    esperado: { lote: "56", gleba: "14", nomeGleba: "Gleba Rio Branco", municipio: "Costa Marques", uf: "RO", areaHa: 209.3554, perimetroM: 6953.942, segmentos: 28 },
    cabecalho: {
      projeto: "PROJETO Fundiário Guajará-Mirim", municipio: "Costa Marques", imovel: "Glebe Rio Branco", setor: "São Miguel", gleba: "14", lote: "56",
      area: "209, 3554", per: "6.953,942", objeto: "TP-08/83", limites: "NORTE- Igarapé Norte-Sul. ESTE- Lotes nºs 53 à 39 (ímpares) da Glebe 14. SUL- Lote nº 54 da Glebe 14. OESTE- Igarapé Norte-Sul.",
      carimbo: "OBSERVAÇÃO APÓS A DATA DE 07/06/88 O IMÓVEL PASSOU A PERTENCER AO MUNICÍPIO DE SÃO MIGUEL DO GUAPORÉ",
    },
    rows: [
      ["M-2212", "M-2211", "179 54 50", "304,77", "L-76"], ["M-2211", "M-2210", "179 54 51", "249,96", '" "'], ["M-2210", "M-2209", "179 54 57", "250,26", '" "'],
      ["M-2209", "M-2208", "179 55 02", "250,45", '" "'], ["M-2208", "M-2207", "179 55 03", "250,43", '" "'], ["M-2207", "M-2206", "179 55 11", "250,36", '" "'],
      ["M-2206", "M-2205", "179 55 22", "250,34", '" "'], ["M-2205", "M-2204", "179 55 28", "250,32", '" "'], ["M-2204", "M-66", "265 50 17", "1.757,46", ""],
      ["M-66", "D-225", "20 51 38", "236,63", "Igarapé Norte-Sul"], ["D-225", "D-224", "04 11 52", "231,73", '" "'], ["D-224", "D-223", "20 52 17", "300,08", '" "'],
      ["D-223", "D-222", "53 00 26", "203,22", '" "'], ["D-222", "D-221", "34 04 35", "236,98", '" "'], ["D-221", "D-220", "50 23 20", "140,75", '" "'],
      ["D-220", "D-219", "81 52 34", "178,99", '" "'], ["D-219", "D-218", "38 22 38", "203,23", '" "'], ["D-218", "D-217", "44 53 43", "108,96", '" "'],
      ["D-217", "D-216", "119 43 50", "94,77", '" "'], ["D-216", "D-215", "48 23 11", "113,91", '" "'], ["D-215", "D-214", "343 06 23", "96,79", '" "'],
      ["D-214", "D-213", "32 34 35", "113,23", '" "'], ["D-213", "D-212", "86 49 54", "97,55", '" "'], ["D-212", "D-211", "98 51 58", "41,66", '" "'],
      ["D-211", "D-210", "69 40 41", "143,34", '" "'], ["D-210", "D-209", "26 19 25", "278,77", '" "'], ["D-209", "D-208", "30 34 11", "316,41", '" "'],
      ["D-208", "M-2212", "180 01 19", "2,60", ""],
    ],
    estilo: ({ de, para, az, dist, obs }) => `${de} — ${para} ${az} ${dist} ${obs}`,
  },
  lote15: {
    arquivo: "Memorial_descritivo (3).pdf",
    esperado: { lote: "15", gleba: "05", nomeGleba: "GLEBA CONCEIÇÃO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 77.3977, perimetroM: 5074.63, segmentos: 4 },
    cabecalho: {
      projeto: "PROJETO FUNDIÁRIO GUAJARÁ MIRIM", municipio: "COSTA MARQUES", imovel: "GLEBA CONCEIÇÃO", setor: "SERRA GRANDE", gleba: "05", lote: "15",
      area: "77,3977", per: "5.074,63", objeto: "TOMADA DE PREÇO 12/82",
      limites: "NORTE- Com Terras de Domínio da União, separado pela Estrada vi- cinal da linha 0; ESTE- Com Terras de Domínio da União, separado pela estrada vici nal da linha 0; SUL- Com o lote 14; OESTE- Com os lotes 21 e 22 da Gleba 06, separados pela estrada vi cinal da linha 04.",
    },
    rows: [["M-44", "M-13", "121 30 47", "2280,30", "Est. vic. Linha 0"], ["M-13", "M-42", "281 47 59", "2013,75", ""], ["M-42", "M-43", "02 08 26", "500,65", "Est. vic. Linha 04"], ["M-43", "M-44", "01 44 24", "279,93", '"']],
    estilo: ({ de, para, g, m, s, dist, obs }) => `${de}/${para} ${g}º${m}'${s}" ${dist} m ${obs}`,
  },
  lote20: {
    arquivo: "Memorial_descritivo (4).pdf",
    esperado: { lote: "20", gleba: "14", nomeGleba: "Gleba Rio Branco", municipio: "Costa Marques", uf: "RO", areaHa: 49.2556, perimetroM: 4723.232, segmentos: 3 },
    cabecalho: {
      projeto: "PROJETO Fundiário Guajará-Mirim", municipio: "Costa Marques", imovel: "Gleba Rio Branco", setor: "São Miguel", gleba: "14", lote: "20",
      area: "49,2556", per: "4.723,232", objeto: "TP-08/83", limites: "NORTE- Lote nº 18 da Gleba 14. ESTE- Lotes nºs 16 e 18 da Gleba 06, separados pela BR-429. SUL- Lote nº 22 da Gleba 14. OESTE- Lotes nºs 22 e 18 da Gleba 14.",
    },
    rows: [["M-1459", "M-2381", "150 06 14", "2.046,59", ""], ["M-2381", "M-2385", "229 49 48", "489,19", "BR-429"], ["M-2385", "M-1459", "342 48 57", "2.187,46", ""]],
    estilo: ({ de, para, az, dist, obs }) => `${de} — ${para} ${az} ${dist} ${obs}`,
  },
  lote251: {
    arquivo: "Memorial_descritivo (5).pdf",
    esperado: { lote: "251", gleba: "02A", nomeGleba: "GLEBA BOM PRINCÍPIO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 50.6544, perimetroM: 3782.06, segmentos: 16 },
    cabecalho: {
      projeto: "PROJETO DE ASSENTAMENTO BOM PRINCÍPIO", municipio: "COSTA MARQUES", imovel: "GLEBA BOM PRINCÍPIO", setor: "", gleba: "02A", lote: "251",
      area: "50,6544", per: "3.782,06", objeto: "TOMADA DE PREÇOS Nº 19/83",
      carimbo: "OBSERVAÇÃO APÓS A DATA DE 13-02-92 O IMÓVEL PASSOU A PERTENCER AO MUNICÍPIO DE SERINGUEIRAS",
      limites: "NORTE- Com o lote 250; ESTE- Com o lote 136, separado pela Estrada Vicinal da linha 14; SUL- Com o lote 490, separado pelo Igarapé 08; OESTE- Com o lote 252, separado pela linha 23.",
    },
    // A tabela impressa traz "M-478/NF-377" na 2ª linha, mas a linha seguinte parte de NF-373: erro de digitação do documento.
    rows: [
      ["M-477", "M-478", "180 18 58", "398,61"], ["M-478", "NF-377", "275 50 58", "131,48"], ["NF-373", "NF-374", "244 40 17", "62,18"], ["NF-374", "NF-375", "284 37 33", "99,01"],
      ["NF-375", "NF-376", "255 12 12", "43,85"], ["NF-376", "NF-377", "278 09 43", "152,85"], ["NF-377", "NF-378", "252 08 59", "24,79"], ["NF-378", "NF-380", "278 25 48", "213,51"],
      ["NF-380", "NF-381", "229 44 43", "147,02"], ["NF-381", "NF-382", "272 04 57", "165,11"], ["NF-382", "NF-384", "286 29 03", "303,79"], ["NF-384", "NF-385", "312 27 28", "133,92"],
      ["NF-385", "NF-386", "205 23 08", "76,04"], ["NF-386", "M-479", "236 01 58", "51,37"], ["M-479", "M-480", "350 55 10", "276,26"], ["M-480", "M-477", "86 34 50", "1502,27"],
    ],
    estilo: ({ de, para, g, m, s, dist }) => `${de}/${para} ${g}º ${m}' ${s}" ${dist} m`,
  },
  lote123: {
    arquivo: "Memorial_descritivo (6).pdf e (7).pdf (arquivos idênticos)",
    esperado: { lote: "123", gleba: "2A", nomeGleba: "GLEBA BOM PRINCÍPIO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 45.9053, perimetroM: 3605.36, segmentos: 4 },
    cabecalho: {
      projeto: "PROJETO DE ASSENTAMENTO BOM PRINCÍPIO", municipio: "COSTA MARQUES", imovel: "GLEBA BOM PRINCÍPIO", setor: "", gleba: "2A", lote: "123",
      area: "45,9053", per: "3.605,36", objeto: "TOMADA DE PREÇOS Nº 19/83",
      carimbo: "OBSERVAÇÃO APÓS A DATA DE 13-02-92 O IMÓVEL PASSOU A PERTENCER AO MUNICÍPIO DE SERINGUEIRAS",
      limites: "NORTE- Com o lote 122; ESTE- Com o lote 190, separado pela Linha 08; SUL- Com o lote 124; OESTE- Com o lote 237, separado pela Faixa de Domínio da estrada vicinal da linha 14.",
    },
    rows: [["M-20", "M-19", "350 40 26", "317,80", "Est. Vic. Linha 14"], ["M-19", "M-344", "81 18 14", "1496,10"], ["M-344", "M-345", "170 47 09", "296,02", "Linha 08"], ["M-345", "M-20", "260 28 11", "1495,44"]],
    estilo: ({ de, para, g, m, s, dist, obs }) => `${de}/${para} ${g}º ${m}' ${s}" ${dist} m ${obs}`,
  },
  lote505: {
    arquivo: "Memorial_descritivo (8).pdf",
    esperado: { lote: "505", gleba: "2A", nomeGleba: "GLEBA BOM PRINCÍPIO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 59.5514, perimetroM: 4056.21, segmentos: 5 },
    cabecalho: {
      projeto: "PROJETO DE ASSENTAMENTO BOM PRINCÍPIO", municipio: "COSTA MARQUES", imovel: "GLEBA BOM PRINCÍPIO", setor: "", gleba: "2A", lote: "505",
      area: "59.5514", per: "4.056,21", objeto: "TOMADA DE PREÇOS Nº 19/83",
      carimbo: "OBSERVAÇÃO APÓS A DATA DE 07/06/88 O IMÓVEL PASSOU A PERTENCER AO MUNICÍPIO DE SÃO MIGUEL DO GUAPORÉ",
      limites: "NORTE- Com os Lotes 478 e 479, separados pela faixa de Domínio da estrada vicinal da Linha 22; ESTE- Com o Lote 504; SUL- Com o Lote 518, separado pelo Igarapé 17; OESTE- Com o lote 506, separado pela faixa de Domínio da estrada vicinal da Linha 19;",
    },
    rows: [["M-965", "M-1009", "160 02 10", "1444.82", ""], ["M-1009", "RP-307", "281 29 15", "233.99", "Igarapé 17"], ["RP-307", "M-1010", "240 05 11", "16.84", '" "'], ["M-1010", "M-963", "326 14 26", "1675.17", "Estrada vicinal linha 19"], ["M-963", "M-965", "96 06 21", "685.39", "Estrada vicinal Linha 22"]],
    estilo: ({ de, para, g, m, s, dist, obs }) => `${de}/${para} ${g}º${m}'${s}" ${dist}m ${obs}`,
  },
  lote180: {
    arquivo: "Memorial_descritivo (9).pdf",
    esperado: { lote: "180", gleba: "2A", nomeGleba: "GLEBA BOM PRINCÍPIO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 60.718, perimetroM: 3510.35, segmentos: 7 },
    cabecalho: {
      projeto: "PROJETO DE ASSENTAMENTO BOM PRINCÍPIO", municipio: "COSTA MARQUES", imovel: "GLEBA BOM PRINCÍPIO", setor: "", gleba: "2A", lote: "180",
      area: "60.7180", per: "3.510,35", objeto: "TOMADA DE PREÇOS Nº 19/83",
      carimbo: "OBSERVAÇÃO A PÓS A DATA DE 07/06/88 O IMÓVEL PASSOU A PERTENCER AO MUNICIPIO DE SÃO MIGUEL DO GUAPORÉ",
      limites: "NORTE- Com o lote 230, separado pelo Igarapé 05; ESTE- Com o lote 179. SUL- Com o lote 176, separado pela Faixa de Domínio da Estrada Vicinal da Linha 26; OESTE- Com o lote 181.",
    },
    rows: [
      ["M-371", "M-373", "283 46 56", "465,09", "Est. Vic. Linha 26"], ["M-373", "M-232", "14 20 24", "1231,06"], ["M-232", "NF-42", "108 40 32", "218,29", "Igarapé 05"], ["NF-42", "NF-43", "69 50 26", "108,23", '"'],
      ["NF-43", "NF-44", "90 44 53", "114,91", '"'], ["NF-44", "M-227", "114 12 15", "89,03", '"'], ["M-227", "M-371", "196 10 44", "1283,74", '"'],
    ],
    estilo: ({ de, para, g, m, s, dist, obs }) => `${de}/${para} ${g}º ${m}' ${s}" ${dist} m ${obs}`,
  },
  lote147: {
    arquivo: "Memorial_descritivo (10).pdf",
    esperado: { lote: "147", gleba: "01", nomeGleba: "GLEBA BOM PRINCÍPIO", municipio: "COSTA MARQUES", uf: "RO", areaHa: 47.1859, perimetroM: 3662.33, segmentos: 4 },
    cabecalho: {
      projeto: "PROJETO DE ASSENTAMENTO BOM PRINCÍPIO", municipio: "COSTA MARQUES", imovel: "GLEBA BOM PRINCÍPIO", setor: "LOTE 01", gleba: "01", lote: "147",
      area: "47,1859", per: "3.662,33", objeto: "T.P. 18/83",
      carimbo: "OBSERVAÇÃO CONFORME A LEI Nº 206 DE 06/07/88 O IMÓVEL PASSOU A PERTENCER AO MUNICÍPIO DE SÃO MIGUEL DO GUAPORÉ",
      limites: "NORTE: Com o lote 253 da Gleba 01 separado pela BR- 429 . ESTE: Com o lote 146 da Gleba 01 . SUL: Com o lote 160 da Gleba 01 . OESTE: Com o lote 148 da Gleba 01 .",
    },
    rows: [["M- 75", "M- 73", "88 45 12", "308,93", "BR - 429 ."], ["M- 73", "M- 171", "180 49 14", "1 520,02", ""], ["M- 171", "M- 172", "268 33 05", "312,15", "Linha 10 ."], ["M- 172", "M- 75", "0 56 24", "1 521,23", ""]],
    estilo: ({ de, para, az, dist, obs }) => `${de}/${para} ${az} ${dist} m ${obs}`,
  },
}

/** Texto do memorial como o OCR o devolveria (transcrito). `opt.estilo` troca o formato das linhas da tabela. */
export function textoDe(chave, opt = {}) {
  const m = memoriais[chave]
  return CAB(m.cabecalho) + linhas(m.rows, opt.estilo ?? m.estilo) + RODAPE
}

/** Cabeçalho e rodapé da planta (texto que o OCR tira do carimbo). */
export const plantas = {
  lote56: "TP-08/83 MINISTÉRIO DA AGRICULTURA - INSTITUTO NACIONAL DE COLONIZAÇÃO E REFORMA AGRÁRIA-INCRA COORDENADORIA ESPECIAL DO ESTADO DE RONDÔNIA - CEER PROJETO FUNDIÁRIO GUAJARÁ-MIRIM Imóvel: GLEBA RIO BRANCO GL-14 Setor: SÃO MIGUEL Lote: 56 Área: 209.3554 ha Município: COSTA MARQUES Estado de Rondônia Per: 6953,942 m",
  lote15: "TP 12/82 MINISTÉRIO DA AGRICULTURA - INSTITUTO NACIONAL DE COLONIZAÇÃO E REFORMA AGRÁRIA-INCRA Imóvel: GLEBA CONCEIÇÃO Setor: SERRA GRANDE Gleba: 5 Lote: 15 Área: 77,3977 ha Município: COSTA MARQUES Estado de Rondônia Per: 5.074,63 m",
  lote147: "TP Nº 18/83 Imóvel GLEBA BOM PRINCIPIO - S LOTE - 01 Gleba Nº 01 Lote Nº 147 Área 47,1859 ha Município: COSTA MARQUES Estado de Rondônia Per: 3.662,33 m",
}
