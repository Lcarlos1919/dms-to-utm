// Desempate de lotes homônimos pela área do memorial (fixtures sintéticas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenarCandidatos } from '../../.test-build/vertix-core/fundiario.js';

const c = { nome: true, gleba: true, lote: true };
const mk = (nomeGleba, areaOficialHa) => ({ fonte: 'banco', nomeGleba, gleba: '09', lote: '80', areaOficialHa, aneis: [], confere: c });

test('empate de casamento: vence a área mais próxima do memorial', () => {
  const r = ordenarCandidatos([mk('PIC A', 99.5), mk('GLEBA B', 39.6), mk('GLEBA C', 49.8)], 39.6);
  assert.equal(r[0].nomeGleba, 'GLEBA B');
});
test('sem área do memorial mantém a ordem original', () => {
  const r = ordenarCandidatos([mk('PIC A', 99.5), mk('GLEBA B', 39.6)], undefined);
  assert.equal(r[0].nomeGleba, 'PIC A');
});
test('casamento maior continua à frente da área', () => {
  const ruim = { ...mk('X', 39.6), confere: { nome: false, gleba: true, lote: true } };
  assert.equal(ordenarCandidatos([ruim, mk('Y', 99.5)], 39.6)[0].nomeGleba, 'Y');
});
