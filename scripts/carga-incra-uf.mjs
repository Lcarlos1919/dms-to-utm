// Converte shapefile INCRA (uma UF) em NDJSON validado para staging. Uso:
//   node scripts/carga-incra-uf.mjs --uf=RO --shp=arquivo.shp --saida=lote.ndjson [--base-date=2026-12-15]
// Requer ogr2ogr (GDAL) no PATH. Nao grava no banco: so gera arquivo + relatorio.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const a = Object.fromEntries(process.argv.slice(2).map(s => s.replace(/^--/, '').split('=')));
if (!a.uf || !a.shp || !a.saida) { console.error('uso: --uf= --shp= --saida= [--base-date=]'); process.exit(1); }
const gj = JSON.parse(execFileSync('ogr2ogr', ['-f', 'GeoJSON', '/vsistdout/', a.shp, '-t_srs', 'EPSG:4674'], { maxBuffer: 1 << 30 }).toString());
const pick = (p, ...ks) => { for (const k of ks) for (const kk of Object.keys(p)) if (kk.toLowerCase() === k) return p[kk]; };
const dentroBR = ([x, y]) => x > -75 && x < -33 && y > -34 && y < 6;
let ok = 0, ruins = 0; const linhas = [];
for (const f of gj.features) {
  const g = f.geometry; const p = f.properties || {};
  const pts = g ? JSON.stringify(g.coordinates).match(/-?\d+\.?\d*,-?\d+\.?\d*/g) : null;
  if (!g || !pts || !pts.every(s => dentroBR(s.split(',').map(Number)))) { ruins++; continue; }
  linhas.push(JSON.stringify({ fonte: 'incra_sigef', uf: a.uf, municipio: pick(p, 'municipio', 'municipio_'), codigo_imovel: pick(p, 'parcela_co', 'codigo', 'cod_imovel'),
    nome_imovel: pick(p, 'nome_area', 'nome_imove', 'nome'), area_ha_oficial: Number(pick(p, 'area_ha', 'area')) || null, base_date: a['base-date'] || null, geom: g })); ok++;
}
writeFileSync(a.saida, linhas.join('\n'));
console.log(JSON.stringify({ uf: a.uf, lidas: gj.features.length, aceitas: ok, rejeitadas_geometria_ou_faixa: ruins }));
