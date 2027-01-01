import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { cspComArmazenamento, origemDoArmazenamento } from './config-armazenamento.mjs';

const { csp } = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8')).app.security;
const diretiva = (texto, nome) => texto.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${nome} `));

test('só a origem do endereço entra, e só em connect-src e media-src', () => {
  const origem = origemDoArmazenamento(' https://balde.exemplo.invalid/pasta/ ');
  assert.equal(origem, 'https://balde.exemplo.invalid');
  const nova = cspComArmazenamento(csp, origem);
  assert.ok(diretiva(nova, 'connect-src').endsWith(origem));
  assert.equal(diretiva(nova, 'media-src'), `media-src 'self' blob: ${origem}`);
  assert.equal(nova.split(origem).length, 3);
});

test('recusa o que abriria a CSP', () => {
  for (const valor of ['http://balde.exemplo.invalid', 'https://*.exemplo.invalid', 'https://a;script-src.invalid', 'https://u:s@balde.exemplo.invalid', 'balde', 'https://localhost']) {
    assert.throws(() => origemDoArmazenamento(valor), /DESKTOP_ARMAZENAMENTO_URL/, valor);
  }
});
