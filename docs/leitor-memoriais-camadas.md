# Leitor de memoriais por camadas: pesquisa e arquitetura

## 1. Como os memoriais aparecem (pesquisa, 07/12/2026)

Fontes lidas: nota técnica CPRI-IRIB 03/2025 (georreferenciamento), texto do IRIB sobre matrículas rurais antigas, modelo de memorial urbano da Prefeitura de SP, e os 15 memoriais reais do projeto. **Limite honesto:** a Norma Técnica do INCRA e a NE 107/2013 não abriram pela busca (só o cabeçalho do portal); o que se diz do SIGEF vem do memorial real em `memoriais-base-vertix` e do IRIB.

| Família | Como vem | Pegadinhas |
|---|---|---|
| SIGEF (rural, 2013+) | PDF com texto; tabela Código / Longitude / Latitude / Altitude / Vante / Azimute / Dist. / Confrontação; códigos `ABCD-M-0123`; datum SIRGAS 2000 no cabeçalho | azimute sem segundos, zero à esquerda (`00°41'`), distância com milhar |
| INCRA/CEER 1982-84 | escaneado; tabela LADOS / AZIMUTES / COMPRIMENTOS; marcos `D-`, `NF-`, `RP-`, `M-` | OCR perde º ' ", aspas de repetição, milhar com espaço, marco digitado errado no próprio documento, sem datum nem coordenadas |
| Prosa por azimute (lote urbano/rural) | "segue confrontando com X, com azimute de A por uma distância de D, até o vértice V" | rótulo `Lat:` ausente, sinal perdido, `S`/`O` depois do número, vírgula decimal, distância sem unidade, dígito a mais |
| Prosa por rumo / deflexão | "N 45°30' E", "deflete à direita e segue por 14,80 m" (modelo urbano SP) | rumo exige quadrante; deflexão exige azimute anterior (**ainda não lida**) |
| Matrícula antiga | confrontantes por nome, rios, picadas, braças | sem medida geodésica: não há o que desenhar (IRIB) |
| Só coordenadas | vértices com lat/lon ou UTM, sem azimute/distância | ordem lat/lon, hemisfério por letra |

Unidades vistas: área em ha ou m² (`Área (M²): 244,21m²`), perímetro com ou sem "(m)", ângulo em DMS com `°`/`º`/espaço. Datum: SIRGAS 2000 (atual), SAD69 e Córrego Alegre (anos 80, normalmente **não declarados**). O IRIB cita ainda a NBR 17047:2022 para trabalhos técnicos.

## 2. Arquitetura (regras em camadas)

Princípio: **extrair do mais específico para o mais tolerante, e validar tudo pelos números do próprio documento** (fechamento, PER, área, coordenadas). Nada é aceito só por parecer certo; nada é corrigido em silêncio.

| Camada | Papel | Onde |
|---|---|---|
| C0 Classificação | tipo do documento (`sigef_tabela`, `tabela_lados`, `prosa_azimute`, `prosa_rumo`, `tabela_de_para`, `so_coordenadas`, `sem_geometria`) e datum declarado | `camadas.ts` |
| C1 Normalização | limpeza previsível do OCR (º, Ø, milhar, aspas, travessão, hifenização) | `ocr-normalizar.ts` |
| C2 Extração | **primária**: padrão do formato (prosa, tabela LADOS). **Secundária**: formatos alternativos (ângulo antes, destino antes, De/Para). **Terciária**: tabela tolerante a OCR (linha a linha; só vale se fechar). **Complementar**: cabeçalho (área m²→ha, perímetro) e coordenadas por vértice (rótulo opcional, sinal ou letra N/S/E/W/L/O, vírgula decimal, sinal perdido herdado dos demais vértices) | `memorial.ts`, `tabela.ts`, `coordenadas-texto.ts`, `camadas.ts` |
| C3 Validação | fechamento, soma = PER, área, e cada lado contra as coordenadas dos seus dois vértices | `camadas.ts`, `tabela.ts` |
| C4 Reparo | só com evidência independente (coordenadas + PER concordando): dígito a mais/menos numa distância. A leitura continua fiel ao documento; o reparo vai em `leitura.reparos` e é aplicado pelo fluxo de documentos com aviso | `correcao.ts` |
| C5 Decisão | confiança **alta** (fecha + ≥2 confirmações independentes + nenhum ajuste feito pelo próprio fechamento), **média** (ajuste ou 1 confirmação, ou fecha só depois do reparo), **baixa** (não fecha / sem lados). Sem geometria: recusa com mensagem clara | `camadas.ts` |

Cada leitura devolve `leitura = { formato, datumDeclarado, confianca, motivos[], camadas[], reparos[] }` para o relatório de conferência e para decidir se pede revisão humana.

## 3. Resultado nos 6 memoriais de texto

| Memorial | Antes | Agora |
|---|---|---|
| Lote 22 | 3 de 4 coordenadas (sinal perdido), área em m² ignorada | 4/4, área lida, confiança alta |
| Lote 25U | 80,03 m não fecha (72 m) | fiel ao texto, reparo 80,03→8,03 apontado, confiança média |
| Lote 235 | nenhuma coordenada (letras S/O), sem PER e área | 4/4 coordenadas, PER 180 m, área lida, alta |
| 139A-REM | já lia (5 lados) | igual |
| 2 SIGEF | classificados como `sigef_tabela` (lidos pelo fluxo de coordenadas) | igual |

## 4. O que fica para as próximas etapas (ordem de valor)
1. Rumo com quadrante e **deflexões** ("deflete à direita") no mesmo extrator.
2. **Datum**: perguntar ao usuário quando o memorial não declara (82-84 → SAD69/Córrego Alegre sugerido), em vez de assumir SIRGAS 2000.
3. Extração estruturada por Gemini como camada terciária para textos muito fora do padrão, **sempre validada** por C3 antes de aceitar.
4. Rotas por `formato`: usar `sigef_tabela` para cair direto no fluxo de coordenadas.
5. Curvas (raio/arco) e confrontantes por nome (matrícula antiga): sem geometria útil, hoje só recusa.

## LLM em sombra (teste e registro)
Relê o texto do memorial e compara com as regras. Não altera a leitura; o resultado vai para o diagnóstico (admin), evento `llm_sombra`: provedor, modelo, tokens, tempo, formato, datum, divergências (campo, regras x LLM).
- Liga com `LLM_SOMBRA=on` **e** o id do dono do projeto em `LLM_SOMBRA_USUARIOS` (LGPD: planos gratuitos podem treinar com o texto). Desligado por padrão.
- Provedor: `gemini` (padrão, usa `GEMINI_API_KEY`) ou `openai` compatível (freellmapi: `LLM_SOMBRA_PROVEDOR=openai`, `LLM_SOMBRA_URL`, `LLM_SOMBRA_KEY`, `LLM_SOMBRA_MODELO`).
- Bench nos memoriais da base: `scripts/bench-llm-sombra.mjs` (gera CSV com acerto, tokens e tempo; PDFs escaneados são pulados).

## C3b Correlação entre pontos de referência (17/12/2026)
Complementa a correlação de coordenadas UTM planas do pipeline topocad (`lib/topocad/correlacao.ts`, PR #120, acima): aquela corrige marco a marco em prosa UTM; esta (`lib/geomark-core/correlacao.ts`) cruza os pontos do cabeçalho e da estrutura em todos os formatos do leitor por camadas. Não há código em comum.
**Regra base (kleber):** todo memorial entregue com erro de processamento é analisado em todos os pontos (texto, formatação, estrutura, OCR) e o que se aprende vira cruzamento em `lib/geomark-core/correlacao.ts`, valendo para toda a classe parecida e para os projetos já processados (bump de `LEITOR_ATUALIZADO_EM` em `reprocessar-pendentes.ts`).

`refinarLeitura` chama `correlacionar()` e guarda o resultado em `leitura.correlacao` = `{ pontos, cruzamentos[], pontuacao 0–100, conflitos, reparos[], origem }`. Cada cruzamento tem `estado` (ok / alerta / conflito / ausente), peso e, quando há, um reparo **sugerido** (nunca aplicado em silêncio). Ausente não conta na pontuação. Só conflito decisivo (peso 2) tira a confiança "alta" (vira "média"); a correlação nunca sobe a confiança.

| Cruzamento | Pontos comparados | O que pega |
|---|---|---|
| area_declarada_calculada | área do cabeçalho × área da poligonal | unidade trocada (fator 10.000), vírgula deslocada (10/100), conflito geral |
| area_ha_a_ca | "12ha 34a 56ca" × área lida | área escrita em ha-a-ca não lida ou diferente |
| perimetro_soma | PER × soma dos lados | divergência, com reparo de 1 dígito ou lado duplicado |
| encadeamento_marcos | para do lado i × de do lado i+1; último × primeiro | marco digitado errado, lado perdido |
| numeracao_marcos / marcos_repetidos | sequência dos números dos marcos | salto = lado perdido por OCR/página |
| quantidade_vertices | "possui N vértices" × lados lidos | lados faltando ou sobrando |
| mencoes_azimute | "azimute de" no texto × lados (prosa) | azimutes que não viraram lado |
| coordenadas_uf / uf_texto | UF × caixa geográfica dos vértices; "Estado de" no texto | vértice em outro estado, sinal ou dígito errado |
| meridiano_central / mc_fuso | MC ou fuso declarado × longitude dos vértices | fuso errado, MC ≠ fuso |
| datum_epoca | datum declarado × ano do documento | anos antigos sem datum: sugerir perguntar (SAD69/Córrego Alegre) |
| paginas | "Página X de Y" × páginas com marcador | páginas faltando |
| lado_desproporcional | cada lado × mediana e perímetro | dígito a mais, vírgula deslocada |
| lote_descricao | lote do cabeçalho × "deste lote N" | número do lote lido errado |
| lados_coordenadas | azimute/distância × coordenadas (C3) | resumo do ponto mais forte |
| formato_leitura | tipo classificado × lados lidos | padrão reconhecido, extração falhou |
| qualidade_ocr | símbolos estranhos e letras soltas | OCR ruim (origem `ocr_ruim`) |

Para memorial novo com erro: rodar `lerMemorial`, ler `leitura.correlacao`, e se um ponto de referência útil ainda não tem cruzamento, acrescentar em `correlacionar()` + um caso em `correlacao.test.mjs` (texto sintético). Testes: 10 em `correlacao.test.mjs`; os 170 anteriores e a regressão seguem iguais. Limite: a base real (D:\claude\memoriais-base-vertix) não é acessível da nuvem; a validação com os PDFs reais (Curvelo, Caratinga, PA-51, BA) deve rodar no PC.

## Camada de colunas e de correlação (PR #116 e seguinte, 17/12/2026)
Caso PA-2025-doe-ioepa-51 (Diário Oficial, 2 colunas intercaladas). Regra do kleber: a cada erro de memorial, analisar todos os pontos de referência e criar regras de correlação entre eles, valendo para toda classe parecida.

**Colunas** (`lib/topocad/colunas.ts`): margens esquerdas que se repetem em ≥35% das linhas (x), separadas por ≥25% da largura; lê coluna por coluna. Só vale se ler pelo menos tantos vértices quanto a leitura comum.

**Pontos de referência usados para correlacionar** (`lib/topocad/correlacao.ts`, `fuso-provavel.ts`, `camadas.ts`):
| Ponto | Correlação |
|---|---|
| Coordenada de cada marco | Posição calculada = marco anterior + (distância, azimute plano) escritos |
| Distância e azimute escritos (lados) | Cada lado confere com as coordenadas dos dois marcos; tolerância 0,05 m e arredondamento de 2 casas |
| Marco que destoa dos 2 lados vizinhos | Se (anterior + lado de entrada) ≈ (seguinte − lado de saída), a coordenada é corrigida (dígito mal lido) e vai em aviso CORRELACAO_REPARO |
| Numeração e sequência dos marcos | Lacunas (M-309 → M-311) viram aviso SEQUENCIA_MARCOS_LACUNA: parte do texto não foi lida |
| Fechamento do polígono | Não fecha / sem "inicia-se": aviso LEITURA_PARCIAL, vértices devolvidos mesmo assim |
| Área e perímetro declarados | Comparados com os calculados só se o polígono fecha (1% área, 0,5% perímetro) |
| Fuso/MC/datum e UF | Fuso declarado ou MC; sem fuso, estado citado no texto ou fuso mais provável (FUSO_ASSUMIDO) |
| Tipo de documento e página | Colunas detectadas (Diário Oficial), cabeçalho/rodapé em uma coluna não atrapalham; 1 página = provável parcial |
| Datum e município/UF (já em camadas.ts/regioes.ts) | UF restringe os fusos possíveis; datum ausente vira pergunta |
| Matrícula, confrontantes | Ainda não correlacionados com geometria (próximos passos: confrontante repetido no mesmo lado, matrícula no cabeçalho x rodapé) |

## Rodada 17/12/2026: seis memoriais públicos que falharam (Piracicaba ×2, BA Abrantes e Monte Gordo, GO Goiânia, SP Marília)
Cada erro virou regra de classe em `lib/topocad` (nenhum remendo por arquivo). Testes sintéticos em `topocad.test.mjs`.

| Erro | Ponto de referência que faltava | Regra geral |
|---|---|---|
| NENHUM_VERTICE (BA) | rótulo do marco "Pt 1432" / "até o Pt 1568, de coordenadas" | `prosa-utm.ts`: rótulo = último "vértice/marco/ponto X" **ou** "letras+número" antes de "de coordenadas" no trecho entre dois pares; espaço dentro do código é removido |
| NENHUM_VERTICE (SP) | ordem E antes de N; ponto "“14” (quatorze)"; ponto sem rótulo | par N/E em qualquer ordem, N/E com `=`/`:`/parênteses; sem rótulo vale a ordem de leitura (P1, P2…) |
| NENHUM_VERTICE (SP/GO) | cabeçalho, rodapé, traços e nº de página no meio da frase | `removerMobiliarioDePagina`: linha curta repetida 3+ vezes, linha de traços, número solto ao lado de mobiliário. Número de página entre "E" e o valor também é pulado |
| PARAMETROS_INCOMPATIVEIS (GO) | "MC-001" lido como Meridiano Central 1, 25, 24… | `MC` seguido de `-dígito` é código de marco, nunca meridiano central |
| DATUM_NAO_SUPORTADO (SP) | datum SAD69 declarado **e** UTM planas em texto | converte pela transformação oficial do IBGE (R.PR 1/2005, ~5 m) com aviso `DATUM_CONVERTIDO`; tabela lon/lat em SAD69 segue recusada. Conferido: área da gleba A = 78,0647 ha contra 78,0645 ha declarados |
| fuso errado/ambíguo | UF citada × posição | `fuso-provavel.ts`: UF mais citada (nome ou "Cidade-UF") × longitude do 1º vértice; entre vários fusos, litoral no texto = o mais a leste. Sem UF no texto continua `FUSO_ASSUMIDO` (peso) |
| número malformado | "7.487.42,7390", ",." | milhar com ≠3 dígitos não entra (um vértice a km do lugar é pior que ausente; a sequência acusa o marco); ",." vira ","; valor fora da faixa UTM não é coordenada |
| memorial cortado | último marco longe do primeiro | `LEITURA_PARCIAL` quando a volta ao início é >15× o passo típico e >1 km (os 4 PDFs de 25 páginas terminam no meio da frase) |
| totais | "Área: Perímetro: <m²/km²/ha> <m>" e "m²" lido como "m" | `totaisDeclarados` lê rótulos juntos e não confunde m² com metros; totais não se comparam em memorial multiparte |

Efeito colateral corrigido: marcos perdidos por nº de página (Caratinga: 217→219 e 566→571 vértices; a parte 1 agora bate com a área declarada 4,2675 ha).
Limite conhecido: Piracicaba "descritivo 3" não cita UF nem fuso e as coordenadas cabem em mais de um fuso; segue `FUSO_ASSUMIDO` (22) e o usuário precisa informar 23. Os PDFs de BA/GO/SP-lc405 são extratos de 25 páginas: leem os vértices e avisam `LEITURA_PARCIAL`.

### Município → UF → fuso (IBGE como dado)
`lib/geomark-core/municipios.ts` + `municipios-dados.ts` (5.571 municípios do IBGE por UF, sem rede). `ufsCitadas(texto)` soma pistas: estado por extenso ("Estado de …", valor maior), "Cidade-UF" e município (com "município de" vale 3; nome solto só se tiver 7+ letras e UF única; nome que existe em várias UFs só conta para uma UF já citada). "Pará" e "Acre" só valem com "Estado de …" ou "Cidade-PA", porque "para" é palavra comum (era a causa do fuso 22 assumido no descritivo 3 de Piracicaba).
Usos: (1) `fusoProvavelUtm` escolhe, entre os fusos que cabem, o que põe o primeiro vértice dentro da caixa (lon e lat) da UF mais citada; (2) `FUSO_FORA_DA_UF` quando o fuso declarado ou assumido leva o memorial para fora da UF citada; (3) o leitor por camadas preenche `uf` quando o cabeçalho não traz, com aviso. Atualizar a tabela: refazer a carga em servicodados.ibge.gov.br/api/v1/localidades/municipios.
