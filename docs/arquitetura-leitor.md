# Arquitetura do leitor: do "uma solução por memorial" para pipeline + dados

Base: o leitor por camadas atual (`docs/leitor-memoriais-camadas.md`) **fica**. Esta evolução só tira decisões do código e põe em dados/perguntas.

## 1. Diagnóstico: onde a arquitetura ainda obriga solução por memorial
| # | Ponto | Hoje | Efeito |
|---|---|---|---|
| 1 | Regras regionais | fuso/datum só para RO, MT, PA (`regioes.ts`); resto cai em `FUSO_PADRAO` | cada estado novo = código |
| 2 | Ambiguidade | fuso e datum viram **aviso** e valor assumido (SIRGAS 2000, fuso sugerido) | resposta errada sem o usuário saber |
| 3 | Orquestração | `ler-documentos.ts` (~300 linhas) mistura OCR, leitura, reparo, fuso, datum, planta e LLM | qualquer caso novo mexe no meio do fluxo |
| 4 | Seleção de candidato | 1º motor com texto vence; o 2º só entra se não fechar | leitura que "parece boa" mas não fecha pode ficar |
| 5 | Página com carimbo | `MIN_CARACTERES_PAGINA=15`: rodapé/carimbo conta como "texto" e pula o OCR | tabela escaneada some (visto no memorial PARTE 01/02: a página 2 só tem carimbo) |
| 6 | Várias partes | só a parte 1 (ou a escolhida por fechamento); sem tela | usuário não escolhe |
| 7 | Regressão | um teste por memorial, escrito à mão | caso novo = teste novo |
| 8 | Rumo/deflexão, S/O | tratados caso a caso | |

## 2. Arquitetura proposta (pipeline fixo, variação em dados)
`ingestão → classificação (C0) → normalização (C1) → extração por estratégia (C2) → validação geométrica (C3) → reparo (C4) → decisão (C5) → ambiguidades → saída`

- **Estratégias plugáveis** (C2) já existem; a ordem e o perfil por família ficam em `PERFIS` (`ambiguidades.ts`): datum provável, se pergunta ou não. Família nova = uma linha.
- **Regras regionais como dado**: `EXTENSAO_UF` (27 UFs, extensão em longitude) gera fusos, fuso comum e avisos. MT = 20/21/22, RO = 20, e o Brasil já responde.
- **Seleção do melhor candidato**: toda leitura (motor × extrator) concorre; vence quem fecha (fechamento, PER, área), depois confiança, depois nº de segmentos. (Fase 2.)
- **Perguntas, nunca suposição**: `detectarAmbiguidades()` devolve `Pergunta[]` (datum, fuso, parte) com opção sugerida e o impacto de errar. Gravadas em `azimute_dados.perguntas`.
- **Regressão por dados**: `regressao.casos.json` guarda a "foto" (formato, confiança, segmentos, fecha, lote, gleba, UF) de cada memorial da base. Memorial novo = fixture + 1 linha; `REGRESSAO_GRAVAR=1` regenera para revisão do diff.

## 3. Roadmap
- **Fase 1 (este PR, segura, sem mudar a leitura nem a UI)**: fusos do Brasil como dado, perguntas estruturadas gravadas, suíte de regressão por dados.
- **Fase 2 (PR seguinte, feito)**: carimbo → OCR (`paginas-escaneadas.ts`: texto curto + imagem = suspeita; OCR só substitui o nativo se trouxer ≥1,5×), seleção por pontuação (`candidatos.ts`), deflexões (`deflexao.ts`, só quando os outros extratores não fecham), API `POST /api/projetos/[id]/azimute/perguntas` (`respostas.ts`). **Falta**: o componente de tela que chama essa API e a escolha de parte.
- **Fase 2 (plano original)**: tela para responder perguntas (datum → converte via `datum.ts`; fuso; escolha da parte). Seleção por pontuação entre candidatos. Página com carimbo: contar só páginas com dígitos/tabela como "texto" (senão OCR).
- **Fase 3**: rumo/deflexão e S/O na camada C2; Gemini como camada terciária **validada** por C3.
- **Fase 4**: perfis por época/região vindos do banco (admin edita), datum por município/ano (ex.: antes de 2005 → SAD69 sugerido), base fundiária por UF (INTERMAT, ITERPA…).
- **Fase 5**: ampliar a base de regressão (memoriais de MT e outros estados) e rodar em CI a cada mudança do leitor.

## 4. Limites honestos
- Extensões de UF são aproximadas (IBGE); o sistema só **sugere** e pergunta quando a UF toca mais de um fuso. Conferir antes de prometer "fuso único".
- Sem base fundiária fora de RO: MT/PA dependem do ponto/coordenada informado.
