import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { fonteDaCaixa, urlSigefNacional, chaveCaixa } = createRequire(import.meta.url)('../../.test-build/geomark-core/base-uf.js');

test('Rondônia usa SIGLO, outros estados SIGEF', () => {
  assert.equal(fonteDaCaixa({ minLon: -63.9, minLat: -9.9, maxLon: -63.8, maxLat: -9.8 }), 'siglo');
  assert.equal(fonteDaCaixa({ minLon: -48.6, minLat: -1.5, maxLon: -48.5, maxLat: -1.4 }), 'sigef'); // PA
  assert.equal(fonteDaCaixa({ minLon: -56.1, minLat: -15.7, maxLon: -56.0, maxLat: -15.6 }), 'sigef'); // MT
});
test('url do WFS nacional', () => {
  const u = urlSigefNacional({ minLon: -48.6, minLat: -1.5, maxLon: -48.5, maxLat: -1.4 });
  assert.match(u, /geonode%3Asigef_geo/);
  assert.match(u, /bbox=-48\.6/);
});
test('chave de cache estável', () => {
  assert.equal(chaveCaixa({ minLon: -48.601, minLat: -1.5, maxLon: -48.5, maxLat: -1.4 }), chaveCaixa({ minLon: -48.6049, minLat: -1.5, maxLon: -48.5, maxLat: -1.4 }));
});
