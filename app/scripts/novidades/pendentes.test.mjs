// Autoteste do `pendentes.mjs` (`node --no-warnings --test scripts/novidades/`): leitura do git log, corte e cobertura.
import assert from 'node:assert/strict';
import test from 'node:test';

import { corteECobertos, lerMerges, pendentes, pontuar } from './pendentes.mjs';

const US = '\u001f';
const RS = '\u001e';
const saida = [
  `aaa${US}2026-12-10${US}Merge pull request #211 from Dono/fix/convite${US}Gerar convite visível\n\ncorpo longo${RS}\n`,
  `bbb${US}2026-12-09${US}Merge pull request #210 from Dono/fix/faixa-dieta${US}${RS}\n`,
  `ccc${US}2026-12-09${US}Merge branch 'main' into outra${US}${RS}\n`,
  `ddd${US}2026-12-01${US}Merge pull request #150 from Dono/feat/velha${US}Antiga${RS}\n`,
].join('');

test('lê só os merges de PR, com o título do corpo ou o nome do ramo', () => {
  assert.deepEqual(lerMerges(saida), [
    { numero: 211, data: '2026-12-10', titulo: 'Gerar convite visível', ramo: 'fix/convite', hash: 'aaa' },
    { numero: 210, data: '2026-12-09', titulo: 'fix/faixa-dieta', ramo: 'fix/faixa-dieta', hash: 'bbb' },
    { numero: 150, data: '2026-12-01', titulo: 'Antiga', ramo: 'feat/velha', hash: 'ddd' },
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

test('pontuar: tela entra, só API de correção ou só docs e testes não', () => {
  assert.equal(pontuar('front/editor', ['app/src/treinador/Editor.tsx', 'app/e2e/editor.spec.ts']), 4);
  assert.equal(pontuar('feat/rota', ['api/src/main/java/X.java']), 3);
  assert.equal(pontuar('fix/tela', ['app/src/aluno/Tela.tsx']), 3);
  assert.equal(pontuar('fix/api', ['api/src/main/java/X.java']), 2);
  assert.equal(pontuar('front/so-teste', ['app/e2e/a.spec.ts', 'app/src/dominio/a.test.ts', 'docs/planos/a.md']), 0);
  assert.equal(pontuar('docs/plano', ['app/src/treinador/Tela.tsx']), 2);
});
