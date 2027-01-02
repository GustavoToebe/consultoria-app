// node --test "desktop/scripts/*.test.mjs" (precisa do `npm ci` em desktop/: assina com o CLI do Tauri de verdade).
// As chaves são geradas numa pasta temporária, apagada ao fim; nada delas é impresso nem vai para o repositório.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { compararVersoes, gerarManifesto, verificarAssinatura } from './gerar-manifesto-updater.mjs';
import { conferir, promover, publicar, repositorioNoGitHub, versaoNoCanal } from './publicar-release.mjs';

const CLI = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ovt-assinatura-'));
const semChaveDoAmbiente = Object.fromEntries(
  Object.entries(process.env).filter(([nome]) => !nome.startsWith('TAURI_SIGNING')),
);
const tauri = (...args) =>
  execFileSync(process.execPath, [CLI, 'signer', ...args], { env: semChaveDoAmbiente, stdio: 'pipe' });

let chavePublica;
let outraChavePublica;

function gerarChave(nome) {
  const caminho = path.join(pasta, nome);
  tauri('generate', '-w', caminho, '-p', 'descartavel', '--ci');
  return fs.readFileSync(`${caminho}.pub`, 'utf8');
}

const pacoteMac = (versao) => `Overtraining_${versao}_universal.app.tar.gz`;
const dmgMac = (versao) => `Overtraining_${versao}_universal.dmg`;

/** Cria e assina um "instalador" da versão (e o pacote do Mac, se pedido), devolvendo a pasta onde ficou. */
function assinar(versao, { macos = false } = {}) {
  const destino = fs.mkdtempSync(path.join(pasta, 'v-'));
  const nomes = [`Overtraining_${versao}_x64-setup.exe`];
  if (macos) {
    nomes.push(pacoteMac(versao));
    fs.writeFileSync(path.join(destino, dmgMac(versao)), `dmg ${versao}`);
  }
  for (const nome of nomes) {
    const arquivo = path.join(destino, nome);
    fs.writeFileSync(arquivo, `${nome} ${versao}`);
    tauri('sign', '-f', path.join(pasta, 'chave'), '-p', 'descartavel', '--app-version', versao, arquivo);
  }
  return destino;
}

const conf = (version, pubkey = chavePublica) => ({
  productName: 'Overtraining',
  version,
  plugins: { updater: { pubkey } },
});

function repositorioFalso() {
  const releases = new Map();
  return {
    releases,
    lerRelease: (tag) => (releases.has(tag) ? { assets: [...releases.get(tag).keys()] } : null),
    baixar: (tag, nome) => releases.get(tag).get(nome),
    baixarArquivo: (tag, nome, destino) => fs.writeFileSync(destino, releases.get(tag).get(nome)),
    criar(tag, arquivos) {
      assert.ok(!releases.has(tag), `release ${tag} criado duas vezes`);
      releases.set(tag, new Map(arquivos.map((a) => [path.basename(a), fs.readFileSync(a, 'utf8')])));
    },
    enviar: (tag, arquivo) => releases.get(tag).set(path.basename(arquivo), fs.readFileSync(arquivo, 'utf8')),
  };
}

const publicarVersao = (repositorio, versao) =>
  publicar(repositorio, { versao, canal: 'piloto', pasta: assinar(versao) }, conf(versao));

before(() => {
  chavePublica = gerarChave('chave');
  outraChavePublica = gerarChave('outra');
});
after(() => fs.rmSync(pasta, { recursive: true, force: true }));

test('compara versão número a número e recusa sufixo', () => {
  assert.ok(compararVersoes('0.10.0', '0.9.0') > 0);
  assert.equal(compararVersoes('1.2.3', '1.2.3'), 0);
  assert.throws(() => compararVersoes('1.0.0-beta', '1.0.0'));
  assert.throws(() => compararVersoes('v1.0.0', '1.0.0'));
});

test('assinatura do CLI confere; arquivo trocado, outra chave ou outra versão não', () => {
  const origem = assinar('0.2.0');
  const conteudo = fs.readFileSync(path.join(origem, 'Overtraining_0.2.0_x64-setup.exe'));
  const sig = fs.readFileSync(path.join(origem, 'Overtraining_0.2.0_x64-setup.exe.sig'), 'utf8');

  verificarAssinatura(conteudo, sig, chavePublica, '0.2.0');
  const trocado = Buffer.from(conteudo);
  trocado[0] ^= 1;
  assert.throws(() => verificarAssinatura(trocado, sig, chavePublica, '0.2.0'), /não confere/);
  assert.throws(() => verificarAssinatura(conteudo, sig, outraChavePublica, '0.2.0'), /não confere/);
  assert.throws(() => verificarAssinatura(conteudo, sig, chavePublica, '0.3.0'), /para a versão 0\.3\.0/);
  assert.throws(() => verificarAssinatura(conteudo, sig, '', '0.2.0'), /vazia/);
});

test('manifesto só aceita a URL da própria versão', () => {
  const artefato = (url) => [{ plataforma: 'windows-x86_64', arquivo: 'x', assinatura: 'x.sig', url }];
  for (const url of [
    'http://overtraining.app/downloads/desktop/v0.2.0/a.exe',
    'https://overtraining.app/downloads/desktop/v0.3.0/a.exe',
    'https://overtraining.app/downloads/desktop/v0.2.0/com espaco.exe',
    'https://overtraining.app/downloads/desktop/v0.2.0/..',
    'https://outro.example/downloads/desktop/v0.2.0/a.exe',
  ]) {
    assert.throws(
      () => gerarManifesto({ versao: '0.2.0', canal: 'piloto', chavePublica, artefatos: artefato(url) }),
      /URL do artefato|Nome de arquivo/,
    );
  }
});

test('publica no piloto, promove o mesmo arquivo para o estável e recusa repetir ou voltar', () => {
  const repositorio = repositorioFalso();
  publicarVersao(repositorio, '0.9.0');
  assert.equal(versaoNoCanal(repositorio, 'piloto'), '0.9.0');
  assert.equal(versaoNoCanal(repositorio, 'estavel'), null);
  publicarVersao(repositorio, '0.10.0');
  assert.throws(() => publicarVersao(repositorio, '0.10.0'), /já existe/);
  assert.throws(() => publicarVersao(repositorio, '0.9.1'), /não é maior/);

  // Promove a 0.9.0 mesmo com o piloto já adiante.
  promover(repositorio, { versao: '0.9.0' }, conf('0.10.0'));
  const manifesto = (tag, nome = 'latest.json') => JSON.parse(repositorio.baixar(tag, nome));
  const estavel = manifesto('desktop-canal-estavel');
  assert.equal(estavel.canal, 'estavel');
  assert.deepEqual(estavel.platforms, manifesto('desktop-v0.9.0', 'piloto.json').platforms);
  assert.equal(
    estavel.platforms['windows-x86_64'].url,
    'https://overtraining.app/downloads/desktop/v0.9.0/Overtraining_0.9.0_x64-setup.exe',
  );
  assert.throws(() => promover(repositorio, { versao: '0.9.0' }, conf('0.10.0')), /não é maior/);
});

test('recusa chave vazia, estável direto, versão fora do conf e promoção sem piloto', () => {
  const repositorio = repositorioFalso();
  const pedido = { modo: 'publicar', versao: '0.2.0', canal: 'piloto' };
  assert.throws(() => conferir(repositorio, pedido, conf('0.2.0', '')), /vazia/);
  assert.throws(() => conferir(repositorio, { ...pedido, canal: 'estavel' }, conf('0.2.0')), /promover/);
  assert.throws(() => conferir(repositorio, pedido, conf('0.1.0')), /tauri\.conf\.json/);

  // Release criado, mas o canal piloto nunca chegou a apontar para ele.
  repositorio.releases.set('desktop-v0.2.0', new Map([['Overtraining_0.2.0_x64-setup.exe', '']]));
  assert.throws(() => promover(repositorio, { versao: '0.2.0' }, conf('0.2.0')), /não passou pelo piloto/);
});

test('assinatura de outra chave não publica nada', () => {
  const repositorio = repositorioFalso();
  const pedido = { versao: '0.2.0', canal: 'piloto', pasta: assinar('0.2.0') };
  assert.throws(() => publicar(repositorio, pedido, conf('0.2.0', outraChavePublica)), /não confere/);
  assert.equal(repositorio.releases.size, 0);
});

const lerManifesto = (repositorio, tag, nome = 'latest.json') => JSON.parse(repositorio.baixar(tag, nome));

test('com o macOS, um manifesto só leva as duas arquiteturas; o estável leva o Mac junto', () => {
  const repositorio = repositorioFalso();
  const pedido = { versao: '0.2.0', canal: 'piloto', macos: true, pasta: assinar('0.2.0', { macos: true }) };
  publicar(repositorio, pedido, conf('0.2.0'));

  const { platforms } = lerManifesto(repositorio, 'desktop-canal-piloto');
  assert.deepEqual(Object.keys(platforms), ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64']);
  assert.deepEqual(platforms['darwin-aarch64'], platforms['darwin-x86_64']);
  assert.equal(platforms['darwin-x86_64'].url, `https://overtraining.app/downloads/desktop/v0.2.0/${pacoteMac('0.2.0')}`);
  for (const nome of [pacoteMac('0.2.0'), `${pacoteMac('0.2.0')}.sig`, dmgMac('0.2.0')]) {
    assert.ok(repositorio.releases.get('desktop-v0.2.0').has(nome), nome);
  }

  promover(repositorio, { versao: '0.2.0' }, conf('0.2.0'));
  const estavel = lerManifesto(repositorio, 'desktop-canal-estavel');
  assert.deepEqual(estavel.platforms, platforms);
});

test('sem pedir o macOS, publica só o Windows mesmo que os arquivos do Mac estejam na pasta', () => {
  const repositorio = repositorioFalso();
  publicar(repositorio, { versao: '0.2.0', canal: 'piloto', pasta: assinar('0.2.0', { macos: true }) }, conf('0.2.0'));
  assert.deepEqual(Object.keys(lerManifesto(repositorio, 'desktop-canal-piloto').platforms), ['windows-x86_64']);
  assert.ok(!repositorio.releases.get('desktop-v0.2.0').has(dmgMac('0.2.0')));
});

test('macOS pedido e incompleto ou com assinatura que não confere: não publica nada', () => {
  const pacote = pacoteMac('0.2.0');
  const estragar = {
    'sem o pacote': (p) => fs.rmSync(path.join(p, pacote)),
    'sem a assinatura': (p) => fs.rmSync(path.join(p, `${pacote}.sig`)),
    'sem o dmg': (p) => fs.rmSync(path.join(p, dmgMac('0.2.0'))),
    'pacote trocado': (p) => fs.writeFileSync(path.join(p, pacote), 'outro conteúdo'),
  };
  for (const [caso, mexer] of Object.entries(estragar)) {
    const repositorio = repositorioFalso();
    const origem = assinar('0.2.0', { macos: true });
    mexer(origem);
    const pedido = { versao: '0.2.0', canal: 'piloto', macos: true, pasta: origem };
    assert.throws(() => publicar(repositorio, pedido, conf('0.2.0')), caso);
    assert.equal(repositorio.releases.size, 0, caso);
  }
});

test('canal que ficou sem manifesto trava publicação e promoção', () => {
  const repositorio = repositorioFalso();
  publicarVersao(repositorio, '0.2.0');
  repositorio.releases.get('desktop-canal-piloto').delete('latest.json');
  repositorio.releases.set('desktop-canal-estavel', new Map());
  assert.throws(() => publicarVersao(repositorio, '0.3.0'), /sem latest\.json/);
  assert.throws(() => promover(repositorio, { versao: '0.2.0' }, conf('0.2.0')), /sem latest\.json/);
});

test('só o 404 conta como "não existe"', () => {
  const falhar = (stderr) => () => {
    throw Object.assign(new Error('gh'), { stderr });
  };
  assert.equal(repositorioNoGitHub('o/r', falhar('gh: Not Found (HTTP 404)')).lerRelease('t'), null);
  for (const stderr of ['gh: Bad credentials (HTTP 401)', 'gh: (HTTP 502)', 'error connecting to api.github.com']) {
    assert.throws(() => repositorioNoGitHub('o/r', falhar(stderr)).lerRelease('t'));
  }
});
