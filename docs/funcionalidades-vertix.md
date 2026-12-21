# GEOMARKBR: funcionalidades novas e próximas (16/12/2026)

Base: PRs #97 a #106 do dms-to-utm e `docs/leitor-memoriais-camadas.md`, `docs/arquitetura-leitor.md`.

## 1. Já funcionando

| Funcionalidade | O que faz | Como funciona |
|---|---|---|
| **Leitor por camadas** | Lê vários tipos de memorial: SIGEF (tabela), INCRA/CEER 1982-84 (escaneado, só azimute/distância), prosa por azimute, só coordenadas | C0 classifica → C1 limpa o OCR → C2 extrai (primária, secundária, tolerante) → C3 valida (fecha, soma = perímetro, área) → C4 reparo só com prova (ex.: 80,03→8,03) → C5 dá confiança alta/média/baixa. Nada é corrigido em silêncio |
| **Perguntas em vez de suposição** | Pergunta datum, fuso e qual parte do memorial usar | `ambiguidades.ts` gera a pergunta com opção sugerida; a resposta chega por `POST /api/projetos/[id]/azimute/perguntas`. Fusos das 27 UFs vêm de dado (`regioes.ts`) |
| **Escolha do melhor candidato** | Compara OCR e extratores e fica com quem fecha | `candidatos.ts` pontua (fecha, confiança, nº de segmentos). Carimbo na página não pula mais o OCR; deflexão ("deflete à direita") só entra se os outros não fecham |
| **Vários motores de OCR** | Azure → Gemini → Cloud Vision | Se o motor responde sem texto, passa ao próximo e o motivo vai no aviso (#103). Gemini repete sem `thinkingConfig` ao receber 400 (#99). Vision só vale se o faturamento Google for ativado |
| **Croqui da planta** (#97, #100) | Planta Sigef sem tabela de vértices vira projeto aproximado | Lê a grade lat/long, acha os marcos e o contorno, monta o anel e confere área/perímetro com o rodapé (perímetro ≤ 5%, área ≤ 15%). Se passar: projeto `ready`, vértices `CQ-01…`, faixa "Croqui aproximado (não oficial)", nome do arquivo e laudo marcados, sem gastar cota. Se não passar: pede o memorial. CPF/CNPJ nunca é lido |
| **Planta na pág. 1 do PDF** (#103) | PDF de azimute traz a planta na primeira página | O rodapé da pág. 1 é lido sem novo OCR e a aba Planta mostra a página |
| **Base fundiária com desempate por área** (#104, #105) | Acha o lote certo entre lotes de mesmo número | `ordenarCandidatos` soma +3 se a área bate em ≤1,5%, +1 até 10%, −2 acima. Caso do lote 80: 39,6 ha da gleba certa vence os 99,5 ha de outra. Sem área, a ordem não muda |
| **Limites e envio** | Upload mais robusto | Server Action aceita 4 MB (#101); acima disso, mensagem clara. Mensagens distintas para falha de armazenamento e de banco. Aviso de leitura aceita até 800 caracteres (#102, corrigia tela vazia) |
| **Planos** | Limite mensal por período | Pro 100/120/160/240 por mês conforme o período; vitalício sem limite (#98). Max: laudo PDF, Shapefile/GeoJSON/CSV, memorial DOCX, pastas por cliente/matrícula |

## 2. Limites atuais (honestos)
- **PDF**: o leitor de azimute lê até **30 páginas** (`MAX_PAGINAS` em `ler-documentos.ts`); a tela aceita até 50 MB, mas a Server Action só 4 MB. Documentos de 4+ páginas com várias partes dependem da escolha da parte; essa frente está em outro thread.
- **Croqui**: validado em **uma planta** (PLANTA-11-REM: área −0,04%, perímetro +0,9%). Precisa de mais plantas antes de confiar. Sempre aproximado.
- **Base fundiária**: só RO (114 mil lotes). Fora disso depende do ponto informado.
- **Datum**: memorial 82-84 não declara; hoje pergunta, e SAD69/Córrego Alegre é só sugestão.
- Matrícula antiga (confrontantes por nome, braças, curvas) não tem geometria: recusa com mensagem.

## 3. Próximas (ordem de valor)
1. **Base fundiária multi-estado** (#106, rascunho): staging por UF, conversor `carga-incra-uf.mjs` (shapefile INCRA → NDJSON), `buscar_lote_v2` com UF/município. Pendente: aprovar migração 018 e baixar o shapefile no PC (a nuvem não alcança o INCRA). Licença CC BY-ND.
2. **Leitura de arquivos de 4+ páginas** e outros formatos parecidos com o LT80 ("parcela…"): escolha da parte na tela, mais fixtures sintéticas na regressão (`regressao.casos.json`).
3. **Rumo/quadrante e deflexão** completos, S/O em coordenadas.
4. **Gemini como camada terciária**, sempre validada por C3 antes de aceitar.
5. **Datum por época/região** (antes de 2005 → SAD69 sugerido) e perfis editáveis no admin.
6. **Croqui**: mais plantas, escolha da ordem dos vértices e conferência visual.

## 4. Como cada próxima ajuda
- Base multi-estado + desempate por área: o sistema acha o lote sozinho em qualquer UF, e o ponto de partida deixa de ser manual.
- Mais formatos + regressão por dados: memorial novo vira fixture e uma linha, sem código por caso.
- Perguntas + datum: some o risco de gravar SIRGAS 2000 errado sem avisar.
