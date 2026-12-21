import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { conferirIdentificacao, resumoDocumentos } = createRequire(import.meta.url)('../../.test-build/geomark-core/revisao.js');

const resumo = (m, p) => resumoDocumentos(conferirIdentificacao(m, p));

test('lote e gleba iguais: conferem', () => {
  assert.equal(resumo({ lote: '56', gleba: '14', areaHa: 100 }, { lote: '56', gleba: '14', areaHa: 100.5 }).situacao, 'ok');
});
test('lote diferente: divergente', () => {
  const r = resumo({ lote: '56', gleba: '14' }, { lote: '57', gleba: '14' });
  assert.equal(r.situacao, 'divergente');
  assert.match(r.motivos[0], /lote 56.*lote 57/);
});
test('gleba diferente: divergente', () => {
  assert.equal(resumo({ lote: '56', gleba: '14' }, { lote: '56', gleba: '12' }).situacao, 'divergente');
});
test('nada lido: inconclusivo, não divergente', () => {
  const r = resumo({}, {});
  assert.equal(r.situacao, 'inconclusivo');
  assert.match(r.motivos[0], /Não foi possível ler/);
});
test('área e perímetro muito diferentes juntos: divergente; só um: não', () => {
  assert.equal(resumo({ areaHa: 100, perimetroM: 5000 }, { areaHa: 300, perimetroM: 9000 }).situacao, 'divergente');
  assert.notEqual(resumo({ areaHa: 100, perimetroM: 5000 }, { areaHa: 300, perimetroM: 5000 }).situacao, 'divergente');
});
test('lote lido só no memorial: inconclusivo com motivo claro', () => {
  const r = resumo({ lote: '56', gleba: '14' }, {});
  assert.equal(r.situacao, 'inconclusivo');
  assert.match(r.motivos[0], /na planta/);
});
