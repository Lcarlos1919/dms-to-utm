# Leitor de memoriais: funcionalidades, como funcionam e o que vem

Atualizado em 2026-12-16. Fonte de verdade técnica: `lib/geomark-core/` e `lib/azimute/ler-documentos.ts`. Detalhes de arquitetura em `arquitetura-leitor.md` e `leitor-memoriais-camadas.md`.

## 1. O que já está na main

| Funcionalidade | Como funciona | Onde ver |
|---|---|---|
| **Camadas C0–C5** | Classifica o documento, normaliza o OCR, extrai, valida (fechamento, PER, área, coordenadas), repara só com evidência e dá confiança alta/média/baixa. | `camadas.ts`, evento `leitor_memorial` |
| **Cascata de OCR** | Texto nativo grátis → OCR barato só nas páginas sem texto → OCR dedicado só se o polígono não fechar. Gemini repete sem `thinkingConfig` quando dá 400. | `ler-documentos.ts`, evento `ocr_fallback` |
| **Página com carimbo** | Página com pouco texto e imagem é tratada como escaneada e vai para o OCR. | `paginas-escaneadas.ts` |
| **Seleção por pontuação** | Toda leitura candidata concorre: vence quem fecha, depois confiança, depois nº de lados. | `candidatos.ts` |
| **Camada de páginas (novo)** | PDF de 2+ páginas que não fechou é relido só com as páginas úteis (sem capa, ART, anexos), por trecho e por página. Vence a que fecha. Serve para arquivos de 4+ páginas, memorial em partes e PDF com planta + memorial. | `janelas.ts`, evento `camada_paginas` |
| **Planta na pág. 1** | Sem planta enviada, o rodapé da pág. 1 do próprio PDF fornece lote, gleba, área e perímetro. | evento `ocr_planta` |
| **Deflexões e rumos** | "Deflete à direita" e rumos viram azimute, só quando os outros extratores não fecham. | `deflexao.ts` |
| **Perguntas de ambiguidade** | Datum, fuso e parte viram perguntas com opção sugerida (nunca suposição silenciosa); API `POST /api/projetos/[id]/azimute/perguntas`. Falta a tela. | `ambiguidades.ts`, `respostas.ts` |
| **27 UFs como dado** | Extensão em longitude por UF gera fusos e avisos; estado novo não exige código. | `regioes.ts` |
| **Base fundiária (RO)** | Localiza o lote no Supabase e no GeoPortal SEDAM, confere gleba/nome/área e encaixa a poligonal. | `fundiario.ts`, `lib/azimute/base.ts` |
| **Desempate por área (novo)** | Lotes de mesmo número em glebas diferentes são ordenados pela área do memorial (+3 até 1,5%, +1 até 10%, −2 acima). | `ordenarCandidatos` em `fundiario.ts` |
| **Croqui pela planta** | Planta SIGEF com grade lat/long vira croqui aproximado. | `croqui-planta.ts`, `planta.ts` |
| **LLM em sombra** | Compara com as regras e registra divergências, sem alterar a leitura (só admin, `LLM_SOMBRA=on`). | evento `llm_sombra` |
| **Regressão por dados** | `regressao.casos.json` guarda a "foto" de cada memorial; `REGRESSAO_GRAVAR=1` regenera. | `regressao.test.mjs` |

## 2. Tipos de arquivo que o leitor cobre

- **SIGEF / "Parcela"** (tabela Código, Longitude, Latitude, Azimute, Distância): classificado como `sigef_tabela`, lido por coordenadas.
- **INCRA/CEER 1982-84 escaneado** (LADOS/AZIMUTES/COMPRIMENTOS), inclusive planta + memorial no mesmo PDF (caso LT80, 3 págs).
- **Prosa por azimute**, **por rumo** e **por deflexão**; **só coordenadas**.
- **PDF com 4+ páginas**: capa, ART, certidões e anexos são ignorados pela camada de páginas quando atrapalham.
- Fora do alcance (recusa clara): matrícula antiga só com confrontantes por nome; curvas (raio/arco).

## 3. Como acompanhar uma leitura
Cada projeto grava eventos de diagnóstico (admin). Para um PDF de várias páginas, procure `camada_paginas` (quais trechos foram testados e qual venceu), `ocr_memorial` (caracteres por página) e `leitor_memorial` (segmentos, fecha, confiança).

## 4. Próximos passos (ordem de valor)
1. **Tela de perguntas** (datum/fuso/parte) ligada à API que já existe.
2. **Pergunta quando há empate real na base** (duas glebas com área parecida) em vez de escolher sozinho.
3. **Validação cruzada** de área e perímetro do memorial contra o lote da base, com reparo sugerido.
4. **Confiança por camada** no relatório de conferência.
5. **Gemini como camada final**, aceito só se passar na mesma validação por fechamento.
6. **Base fundiária por UF**: fonte configurável por estado (INCRA Acervo Fundiário, órgãos estaduais). Falta confirmar licença/uso dos dados antes de importar.
7. **Curvas** (raio/arco) e **reprocesso** dos projetos antigos (atualizar `LEITOR_ATUALIZADO_EM`).
