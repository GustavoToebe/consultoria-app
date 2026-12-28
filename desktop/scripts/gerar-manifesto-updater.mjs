#!/usr/bin/env node
/**
 * Gera o manifesto `latest.json` do Tauri 2 Updater, com notas em português e SHA-256 por plataforma.
 * Antes de gravar, confere a assinatura de cada artefato contra a chave pública do `tauri.conf.json` e a versão assinada,
 * ou seja, o mesmo que o aplicativo instalado vai conferir. A publicação (`publicar-release.mjs`) usa estas funções.
 *
 * Uso avulso:
 *   node desktop/scripts/gerar-manifesto-updater.mjs \
 *     --versao 0.2.0 \
 *     --canal piloto \
 *     --notas "Melhorias de desempenho e sincronização offline." \
 *     --artefato windows-x86_64=dist/Overtraining_0.2.0_x64-setup.exe,https://overtraining.app/downloads/desktop/v0.2.0/Overtraining_0.2.0_x64-setup.exe,dist/Overtraining_0.2.0_x64-setup.exe.sig \
 *     --saida dist/latest.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BASE_URL = 'https://overtraining.app/downloads/desktop';
export const CANAIS = ['estavel', 'piloto'];
const PLATAFORMAS = ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64'];
const VERSAO_SIMPLES = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const NOME_DE_ARQUIVO = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export function lerConfiguracaoTauri() {
  return JSON.parse(fs.readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
}

export function exigirVersaoSimples(versao) {
  if (!VERSAO_SIMPLES.test(versao ?? '')) {
    throw new Error(`Versão inválida: "${versao}". Use o formato 1.2.3, sem sufixo.`);
  }
}

/** Positivo se `a` for maior que `b`, comparando número a número. */
export function compararVersoes(a, b) {
  exigirVersaoSimples(a);
  exigirVersaoSimples(b);
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

export function exigirChavePublica(chavePublica) {
  if (!chavePublica?.trim()) {
    throw new Error('Chave pública do atualizador vazia (plugins.updater.pubkey no tauri.conf.json).');
  }
}

export function urlDoArtefato(versao, arquivo) {
  exigirVersaoSimples(versao);
  if (!NOME_DE_ARQUIVO.test(arquivo)) {
    throw new Error(`Nome de arquivo com espaço, acento ou símbolo não permitido: "${arquivo}".`);
  }
  return `${BASE_URL}/v${versao}/${arquivo}`;
}

/** Formato minisign, como o `tauri signer` grava (a chave e o `.sig` são o texto inteiro em base64). */
export function verificarAssinatura(conteudo, assinatura, chavePublica, versao) {
  exigirChavePublica(chavePublica);
  const linhas = (base64) => Buffer.from(base64.trim(), 'base64').toString('utf8').split(/\r?\n/);
  const publica = Buffer.from(linhas(chavePublica)[1] ?? '', 'base64'); // algoritmo(2) id(8) chave(32)
  const [, corpo = '', comentario = '', global = ''] = linhas(assinatura);
  const assinado = Buffer.from(corpo, 'base64'); // algoritmo(2) id(8) assinatura(64)
  const confiavel = comentario.replace(/^trusted comment: /, '');

  if (publica.length !== 42 || assinado.length !== 74 || assinado.toString('latin1', 0, 2) !== 'ED') {
    throw new Error('Chave pública ou assinatura em formato não reconhecido.');
  }
  const chave = crypto.createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: publica.subarray(10).toString('base64url') },
    format: 'jwk',
  });
  const resumo = crypto.createHash('blake2b512').update(conteudo).digest();
  const confere =
    publica.subarray(2, 10).equals(assinado.subarray(2, 10)) &&
    crypto.verify(null, resumo, chave, assinado.subarray(10)) &&
    crypto.verify(
      null,
      Buffer.concat([assinado.subarray(10), Buffer.from(confiavel)]),
      chave,
      Buffer.from(global, 'base64'),
    );
  if (!confere) {
    throw new Error('Assinatura não confere com o arquivo e a chave pública do tauri.conf.json.');
  }
  if (!confiavel.split('\t').includes(`version:${versao}`)) {
    throw new Error(`A assinatura não foi feita para a versão ${versao}.`);
  }
}

export function gerarManifesto({ versao, canal, notas, chavePublica, artefatos }) {
  exigirVersaoSimples(versao);
  if (!CANAIS.includes(canal)) {
    throw new Error(`Canal inválido: ${canal}. Use 'estavel' ou 'piloto'.`);
  }
  if (artefatos.length === 0) {
    throw new Error('Informe ao menos um --artefato plataforma=arquivo,url,arquivo.sig.');
  }

  const platforms = {};
  for (const { plataforma, arquivo, url, assinatura } of artefatos) {
    if (!PLATAFORMAS.includes(plataforma)) {
      throw new Error(`Plataforma desconhecida: ${plataforma}.`);
    }
    const esperada = urlDoArtefato(versao, url.slice(url.lastIndexOf('/') + 1));
    if (url !== esperada) {
      throw new Error(`URL do artefato deve ser ${BASE_URL}/v${versao}/<arquivo> (recebido: ${url}).`);
    }
    const conteudo = fs.readFileSync(arquivo);
    const signature = fs.readFileSync(assinatura, 'utf8').trim();
    verificarAssinatura(conteudo, signature, chavePublica, versao);
    platforms[plataforma] = { url, signature, sha256: crypto.createHash('sha256').update(conteudo).digest('hex') };
  }

  return { version: versao, notes: notas, pub_date: new Date().toISOString(), canal, platforms };
}

function lerArgumentos(argv) {
  const opcoes = { versao: '', canal: 'piloto', notas: 'Atualização do Overtraining Desktop.', saida: '', artefatos: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const nome = argv[i].replace(/^--/, '');
    const valor = argv[i + 1]?.trim();
    if (!valor) throw new Error(`Falta o valor de ${argv[i]}.`);
    if (nome === 'artefato') {
      const [, plataforma, resto] = valor.match(/^([^=]+)=(.+)$/) ?? [];
      const partes = resto?.split(',').map((p) => p.trim()) ?? [];
      if (partes.length !== 3) {
        throw new Error(`--artefato deve seguir plataforma=arquivoLocal,urlHttps,arquivoSig (recebido: ${valor}).`);
      }
      const [arquivo, url, assinatura] = partes;
      opcoes.artefatos.push({ plataforma, arquivo, url, assinatura });
    } else if (Object.hasOwn(opcoes, nome) && nome !== 'artefatos') {
      opcoes[nome] = valor;
    } else {
      throw new Error(`Argumento desconhecido: ${argv[i]}.`);
    }
  }
  return opcoes;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { saida, ...opcoes } = lerArgumentos(process.argv.slice(2));
    const chavePublica = lerConfiguracaoTauri().plugins?.updater?.pubkey;
    const json = `${JSON.stringify(gerarManifesto({ ...opcoes, chavePublica }), null, 2)}\n`;
    if (saida) {
      fs.mkdirSync(path.dirname(saida), { recursive: true });
      fs.writeFileSync(saida, json, 'utf8');
      console.log(`Manifesto salvo em ${saida}`);
    } else {
      process.stdout.write(json);
    }
  } catch (erro) {
    console.error(`Erro ao gerar manifesto de atualização: ${erro.message}`);
    process.exit(1);
  }
}
