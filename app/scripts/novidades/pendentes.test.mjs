// Autoteste do `pendentes.mjs` (`node --no-warnings --test scripts/novidades/`): leitura do git log, corte e cobertura.
import assert from 'node:assert/strict';
import test from 'node:test';

import { corteECobertos, lerMerges, pendentes } from './pendentes.mjs';

const US = '\u001f';
const RS = '\u001e';
const saida = [
  `2026-12-10${US}Merge pull request #211 from Dono/fix/convite${US}Gerar convite visível\n\ncorpo longo${RS}\n`,
  `2026-12-09${US}Merge pull request #210 from Dono/fix/faixa-dieta${US}${RS}\n`,
  `2026-12-09${US}Merge branch 'main' into outra${US}${RS}\n`,
  `2026-12-01${US}Merge pull request #150 from Dono/feat/velha${US}Antiga${RS}\n`,
].join('');

test('lê só os merges de PR, com o título do corpo ou o nome do ramo', () => {
  assert.deepEqual(lerMerges(saida), [
    { numero: 211, data: '2026-12-10', titulo: 'Gerar convite visível' },
    { numero: 210, data: '2026-12-09', titulo: 'fix/faixa-dieta' },
    { numero: 150, data: '2026-12-01', titulo: 'Antiga' },
  ]);
});

test('corte pela última publicada; sem publicada, pela mais recente', () => {
  assert.equal(corteECobertos([{ data: '2026-12-05', status: 'publicado' }, { data: '2026-12-08', status: 'rascunho' }]).corte, '2026-12-05');
  assert.equal(corteECobertos([{ data: '2026-12-08', status: 'rascunho' }]).corte, '2026-12-08');
  assert.equal(corteECobertos([]).corte, null);
});

test('pendentes: depois do corte e sem novidade ligada, do maior para o menor', () => {
  const { corte, cobertos } = corteECobertos([{ data: '2026-12-09', status: 'publicado', prs: [210] }]);
  assert.deepEqual(pendentes(lerMerges(saida), corte, cobertos).map((p) => p.numero), [211]);
});
