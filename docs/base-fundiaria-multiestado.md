# Base fundiária multi-estado (plano e carga piloto)

Hoje: `fundiario_lotes` (GEO-CONVERSOR) = 114.256 lotes de RO, fonte GeoPortal SEDAM. Nada abaixo altera essa tabela.

## Fontes por UF
| Fonte | Cobertura | Formato | Datum | Licença / observação |
|---|---|---|---|---|
| Acervo Fundiário INCRA, camada **SIGEF (parcelas certificadas)** | todas as UFs | Shapefile por UF via `certificacao.incra.gov.br/csv_shp/export_shp.py` (escolher camada + UF) | SIRGAS 2000 (EPSG:4674) | Site sob **CC BY-ND 3.0**; "acesso livre". Ver cuidados abaixo |
| Acervo Fundiário, camada **SNCI** (imóveis certificados 2ª NTGIR) | todas as UFs | idem | SIRGAS 2000 | idem; tem sobreposição com SIGEF: deduplicar por código do imóvel |
| GeoPortal SEDAM (já carregado) | RO | WFS | SIRGAS 2000 | sem licença declarada; mantido como fonte própria |
| Órgãos estaduais de terra (ITERPA-PA, ITERMA-MA, INTERMAT-MT, etc.) | variável | a verificar, vários sem download público | variável | só entram após checagem de licença, UF por UF |

Campos exatos dos shapefiles não estão documentados na página; o carregador lê os nomes pelo `ogrinfo` e mapeia (parcela_co, nome_area, municipio, uf, situacao, area_ha, codigo do imóvel).

## Regras de licença (CC BY-ND)
- Uso interno para **ancorar memorial** (consulta e comparação) é uso do dado; **não republicar** nem distribuir o arquivo ou camada derivada. A tabela fica só com `service_role` (RLS sem política), como a atual.
- Guardar `fonte`, `uf`, `base_date` e exibir "Fonte: INCRA/SIGEF, data" ao usuário.
- Sem nome de proprietário/CPF: carregar só colunas técnicas (como na 007).
- Validar a licença final com o jurídico/INCRA antes de abrir qualquer camada ao público.

## Pipeline
1. **No PC do kleber** (a nuvem não alcança `certificacao.incra.gov.br`): baixar o shapefile da UF pelo export_shp.py.
2. `node scripts/carga-incra-uf.mjs --uf=RO --shp=D:\...\arquivo.shp --saida=lote.ndjson` (usa `ogr2ogr` para GeoJSON EPSG:4674; valida geometria, área e faixa Brasil; escreve NDJSON + relatório).
3. Carga em **staging** `public.fundiario_stg` no projeto `vertix-geodados` (PostGIS), com `ST_IsValid`, área geodésica vs. área oficial (tolerância 2%) e `ST_MakeValid` registrando o que mudou.
4. Promoção para `fundiario_lotes_v2` só após relatório e aprovação. A tabela de RO atual **não é sobrescrita**.
5. Busca `buscar_lote_v2(p_nome, p_gleba, p_lote, p_uf, p_municipio, p_area_ha)` ranqueia: lote exato > gleba > UF > município > proximidade de área > nome.

## Ordem de UFs
Piloto: **RO** (comparar com a base SEDAM: mede cobertura e diverge de quê). Depois AC, AM, MT (mesma região, memoriais parecidos), PA, TO, MA, BA, GO, MG, demais.

## Aprovações necessárias (cards)
Migração 018, carga no vertix-geodados, qualquer RLS, promoção para produção.
