// node --test "desktop/scripts/*.test.mjs". Quem grava no estável e os links de nome fixo; sem assinatura, não precisa do `npm ci`.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { promover, publicar, repositorioNoGitHub } from './publicar-release.mjs';

const conf = { productName: 'Overtraining', version: '0.3.0', plugins: { updater: { pubkey: 'chave-de-teste' } } };
const exe = (versao) => `Overtraining_${versao}_x64-setup.exe`;
const dmg = (versao) => `Overtraining_${versao}_universal.dmg`;

/** Release de uma versão que já passou pelo piloto, como o `publicar` deixa. */
function homologada(versao, { macos = true } = {}) {
  const platforms = {
    'windows-x86_64': { sha256: crypto.createHash('sha256').update(`exe ${versao}`).digest('hex') },
    ...(macos && { 'darwin-aarch64': {}, 'darwin-x86_64': {} }),
  };
  return new Map([
    [exe(versao), `exe ${versao}`],
    ...(macos ? [[dmg(versao), `dmg ${versao}`]] : []),
    ['piloto.json', JSON.stringify({ version: versao, canal: 'piloto', platforms })],
  ]);
}

function repositorioFalso(versoes) {
  const releases = new Map(Object.entries(versoes).map(([v, arquivos]) => [`desktop-v${v}`, arquivos]));
  const envios = [];
  const ler = (arquivos) => arquivos.map((a) => [path.basename(a), fs.readFileSync(a, 'utf8')]);
  return {
    releases,
    envios,
    lerRelease: (tag) => (releases.has(tag) ? { assets: [...releases.get(tag).keys()] } : null),
    baixar: (tag, nome) => releases.get(tag).get(nome),
    baixarArquivo(tag, nome, destino) {
      assert.ok(releases.get(tag).has(nome), `sem ${nome}`);
      fs.writeFileSync(destino, releases.get(tag).get(nome));
    },
    criar: (tag, arquivos) => releases.set(tag, new Map(ler(arquivos))),
    enviar(tag, arquivo) {
      const [[nome, conteudo]] = ler([arquivo]);
      envios.push(nome);
      releases.get(tag).set(nome, conteudo);
    },
  };
}

const estavel = (repositorio) => repositorio.releases.get('desktop-canal-estavel');
const versaoDoEstavel = (repositorio) => JSON.parse(estavel(repositorio).get('latest.json')).version;

test('publicar no estável é recusado sem gravar nada', () => {
  const repositorio = repositorioFalso({});
  assert.throws(() => publicar(repositorio, { versao: '0.3.0', canal: 'estavel' }, conf), /promover/);
  assert.equal(repositorio.releases.size, 0);
});

test('promover deixa os dois instaladores com nome fixo, antes do manifesto', () => {
  const repositorio = repositorioFalso({ '0.2.0': homologada('0.2.0'), '0.3.0': homologada('0.3.0') });
  promover(repositorio, { versao: '0.2.0' }, conf);
  assert.deepEqual([...estavel(repositorio).keys()], ['OvertrainingSetup.exe', 'Overtraining.dmg', 'latest.json']);

  promover(repositorio, { versao: '0.3.0' }, conf);
  assert.deepEqual(repositorio.envios, ['OvertrainingSetup.exe', 'Overtraining.dmg', 'latest.json']);
  assert.equal(estavel(repositorio).get('OvertrainingSetup.exe'), 'exe 0.3.0');
  assert.equal(estavel(repositorio).get('Overtraining.dmg'), 'dmg 0.3.0');
  // O atualizador segue nos nomes com versão: o release da versão não muda.
  assert.ok(repositorio.releases.get('desktop-v0.3.0').has(exe('0.3.0')));
});

test('versão sem Mac não mexe no .dmg que estava no estável', () => {
  const repositorio = repositorioFalso({ '0.2.0': homologada('0.2.0'), '0.3.0': homologada('0.3.0', { macos: false }) });
  promover(repositorio, { versao: '0.2.0' }, conf);
  promover(repositorio, { versao: '0.3.0' }, conf);
  assert.equal(estavel(repositorio).get('OvertrainingSetup.exe'), 'exe 0.3.0');
  assert.equal(estavel(repositorio).get('Overtraining.dmg'), 'dmg 0.2.0');
});

test('instalador trocado, .dmg faltando ou envio que falha não mudam o estável; repetir resolve', () => {
  const repositorio = repositorioFalso({ '0.2.0': homologada('0.2.0'), '0.3.0': homologada('0.3.0') });
  promover(repositorio, { versao: '0.2.0' }, conf);
  const nova = repositorio.releases.get('desktop-v0.3.0');
  const recusa = (esperado) => {
    assert.throws(() => promover(repositorio, { versao: '0.3.0' }, conf), esperado);
    assert.equal(versaoDoEstavel(repositorio), '0.2.0');
  };

  nova.set(exe('0.3.0'), 'outro conteúdo');
  recusa(/sha256/);
  nova.set(exe('0.3.0'), 'exe 0.3.0');
  nova.delete(dmg('0.3.0'));
  recusa(/sem Overtraining_0\.3\.0_universal\.dmg/);
  assert.equal(estavel(repositorio).get('OvertrainingSetup.exe'), 'exe 0.2.0');
  nova.set(dmg('0.3.0'), 'dmg 0.3.0');

  const { enviar } = repositorio;
  repositorio.enviar = (tag, arquivo) => {
    if (arquivo.endsWith('.dmg')) throw new Error('rede');
    enviar(tag, arquivo);
  };
  recusa(/rede/);
  repositorio.enviar = enviar;
  promover(repositorio, { versao: '0.3.0' }, conf);
  assert.equal(versaoDoEstavel(repositorio), '0.3.0');
  assert.equal(estavel(repositorio).get('Overtraining.dmg'), 'dmg 0.3.0');
});

test('instalador é baixado para arquivo, nunca como texto', () => {
  let chamada;
  repositorioNoGitHub('o/r', (_, args) => (chamada = args)).baixarArquivo('t', 'a.exe', 'destino');
  assert.deepEqual(chamada, ['release', 'download', 't', '-R', 'o/r', '-p', 'a.exe', '-O', 'destino']);
});

// A CI roda no Windows: o checkout pode trazer CRLF.
const yml = fs.fs.readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// Cada bloco vai do nome do job até o próximo (o primeiro pedaço, só com o comentário, cai fora).
const jobs = Object.fromEntries(
  yml
    .split('\njobs:\n')[1]
    .split(/\n(?=  [\w-]+:\n)/)
    .flatMap((bloco) => {
      const nome = bloco.match(/^  ([\w-]+):$/m)?.[1];
      return nome ? [[nome, bloco]] : [];
    }),
);

test('workflow: só o promover usa desktop-estavel; assinar e testar-chave seguem em desktop-release', () => {
  const ambientes = Object.entries(jobs).flatMap(([nome, bloco]) => {
    const ambiente = bloco.match(/^    environment: (.+)$/m)?.[1];
    return ambiente ? [[nome, ambiente]] : [];
  });
  assert.deepEqual(Object.fromEntries(ambientes), {
    assinar: 'desktop-release',
    promover: 'desktop-estavel',
    'testar-chave': 'desktop-release',
  });
});

test('workflow: publicar e promover só da main', () => {
  for (const nome of ['compilar', 'compilar-macos', 'publicar', 'promover']) {
    assert.match(jobs[nome], /^    if: .*github\.ref == 'refs\/heads\/main'/m, nome);
  }
  assert.ok(jobs.escopo.includes('if [ "$GITHUB_REF" != refs/heads/main ]'));
});

test('workflow: o campo canal não oferece o estável', () => {
  assert.match(yml, /\n      canal:\n(?:        .*\n)*?        options: \[piloto\]\n/);
});

test('promover só começa se o desktop-estavel existir com revisor obrigatório', () => {
  const yml = fs.readFileSync(new URL('../../.github/workflows/desktop.yml', import.meta.url), 'utf8');
  assert.match(yml, /environments\/desktop-estavel"/);
  assert.match(yml, /!= \*,required_reviewers,\*/);
});
