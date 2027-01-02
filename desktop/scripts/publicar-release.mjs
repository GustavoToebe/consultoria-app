#!/usr/bin/env node
/**
 * Publicação do Desktop nos GitHub Releases, chamada por `.github/workflows/desktop.yml`.
 *
 *   conferir  recusa o pedido antes de compilar ou de pedir aprovação (não grava nada)
 *   publicar  cria o release `desktop-vX.Y.Z` e aponta o canal piloto para ele
 *   promover  copia para o estável o manifesto de uma versão que passou pelo piloto, sem recompilar, com o macOS quando o piloto o levou,
 *             e atualiza as cópias de nome fixo (OvertrainingSetup.exe e Overtraining.dmg) da página de download
 *
 * Lê do ambiente: MODO, VERSAO, CANAL, NOTAS, ARTEFATOS (pasta com os instaladores e os .sig), MACOS (`true` publica
 * também o macOS), GITHUB_REPOSITORY, GITHUB_SHA e GH_TOKEN (usado pelo `gh`).
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  compararVersoes,
  exigirChavePublica,
  exigirVersaoSimples,
  gerarManifesto,
  lerConfiguracaoTauri,
  urlDoArtefato,
} from './gerar-manifesto-updater.mjs';

const tagDaVersao = (versao) => `desktop-v${versao}`;
const tagDoCanal = (canal) => `desktop-canal-${canal}`;
/** Gravado no release da versão só depois de o canal piloto apontar para ela: é a prova e a origem da promoção. */
const PROVA_DO_PILOTO = 'piloto.json';

/** Só o 404 confirmado significa "não existe": qualquer outra falha interrompe a publicação. */
export function repositorioNoGitHub(repo, executar = execFileSync) {
  const gh = (args, input) =>
    executar('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  return {
    lerRelease(tag) {
      try {
        const release = JSON.parse(gh(['api', `repos/${repo}/releases/tags/${tag}`]));
        return { assets: release.assets.map((a) => a.name) };
      } catch (erro) {
        if (String(erro.stderr).includes('(HTTP 404)')) return null;
        throw erro;
      }
    },
    baixar: (tag, nome) => gh(['release', 'download', tag, '-R', repo, '-p', nome, '-O', '-']),
    // `baixar` lê texto: instalador é binário e vai direto para o disco.
    baixarArquivo: (tag, nome, destino) => gh(['release', 'download', tag, '-R', repo, '-p', nome, '-O', destino]),
    criar(tag, arquivos, { titulo, notas, alvo }) {
      const args = ['release', 'create', tag, ...arquivos, '-R', repo, '--title', titulo, '--notes-file', '-', '--latest=false'];
      gh(alvo ? [...args, '--target', alvo] : args, notas);
    },
    enviar: (tag, arquivo) => gh(['release', 'upload', tag, arquivo, '-R', repo, '--clobber']),
  };
}

export function versaoNoCanal(repositorio, canal) {
  const release = repositorio.lerRelease(tagDoCanal(canal));
  if (!release) return null;
  // O `--clobber` apaga o arquivo antes de enviar o novo: canal sem manifesto é envio que falhou, e não primeira publicação.
  if (!release.assets.includes('latest.json')) {
    throw new Error(`O canal ${canal} está sem latest.json; restaure-o antes de publicar (desktop/README.md).`);
  }
  const { version } = JSON.parse(repositorio.baixar(tagDoCanal(canal), 'latest.json'));
  exigirVersaoSimples(version);
  return version;
}

function exigirMaiorQueCanal(repositorio, canal, versao) {
  const publicada = versaoNoCanal(repositorio, canal);
  if (publicada && compararVersoes(versao, publicada) <= 0) {
    throw new Error(`A versão ${versao} não é maior que a publicada no canal ${canal} (${publicada}).`);
  }
}

export function conferir(repositorio, { modo, versao, canal }, conf) {
  exigirVersaoSimples(versao);
  exigirChavePublica(conf.plugins?.updater?.pubkey);
  const release = repositorio.lerRelease(tagDaVersao(versao));

  if (modo === 'publicar') {
    if (canal !== 'piloto') {
      throw new Error('Publicação nova vai só para o piloto. Para o estável, use o modo "promover".');
    }
    if (conf.version !== versao) {
      throw new Error(`O tauri.conf.json está na versão ${conf.version}; atualize-o para ${versao} antes de publicar.`);
    }
    if (release) {
      throw new Error(`O release ${tagDaVersao(versao)} já existe. Use outro número de versão.`);
    }
    exigirMaiorQueCanal(repositorio, 'piloto', versao);
  } else if (modo === 'promover') {
    if (!release?.assets.includes(PROVA_DO_PILOTO)) {
      throw new Error(`A versão ${versao} não passou pelo piloto (falta ${PROVA_DO_PILOTO} no release).`);
    }
    exigirMaiorQueCanal(repositorio, 'estavel', versao);
  } else {
    throw new Error(`Modo inválido: ${modo}.`);
  }
}

function comArquivoJson(nome, dados, usar) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'manifesto-'));
  const arquivo = path.join(pasta, nome);
  fs.writeFileSync(arquivo, `${JSON.stringify(dados, null, 2)}\n`);
  usar(arquivo);
  fs.rmSync(pasta, { recursive: true });
}

/** As `copias` vão antes do manifesto: se uma falhar, o canal não mudou e repetir resolve. */
function apontarCanal(repositorio, canal, manifesto, alvo, copias = []) {
  comArquivoJson('latest.json', manifesto, (arquivo) => {
    if (repositorio.lerRelease(tagDoCanal(canal))) {
      for (const copia of [...copias, arquivo]) repositorio.enviar(tagDoCanal(canal), copia);
    } else {
      // Na primeira vez o release já nasce com o manifesto.
      repositorio.criar(tagDoCanal(canal), [...copias, arquivo], {
        titulo: `Desktop: canal ${canal}`,
        notas: `Manifesto do canal ${canal}. Não apagar: os aplicativos instalados leem daqui.`,
        alvo,
      });
    }
  });
}

export function publicar(repositorio, { versao, canal, notas, pasta, alvo, macos }, conf) {
  // Repetido aqui porque o canal pode ter mudado enquanto a execução esperava aprovação.
  conferir(repositorio, { modo: 'publicar', versao, canal }, conf);

  const artefato = (plataforma, nome) => {
    const arquivo = path.join(pasta, nome);
    return { plataforma, arquivo, url: urlDoArtefato(versao, nome), assinatura: `${arquivo}.sig` };
  };
  const instalador = `${conf.productName}_${versao}_x64-setup.exe`;
  const artefatos = [artefato('windows-x86_64', instalador)];
  const arquivos = [instalador, `${instalador}.sig`];
  if (macos) {
    // Universal: o mesmo pacote serve Apple Silicon e Intel. O .dmg é só para a primeira instalação.
    const pacote = `${conf.productName}_${versao}_universal.app.tar.gz`;
    const dmg = `${conf.productName}_${versao}_universal.dmg`;
    if (!fs.existsSync(path.join(pasta, dmg))) {
      throw new Error(`Falta o ${dmg}: com o macOS pedido, nada é publicado pela metade.`);
    }
    artefatos.push(artefato('darwin-aarch64', pacote), artefato('darwin-x86_64', pacote));
    arquivos.push(pacote, `${pacote}.sig`, dmg);
  }
  const texto = notas?.trim() || `Overtraining Desktop ${versao}.`;
  const manifesto = gerarManifesto({
    versao,
    canal,
    notas: texto,
    chavePublica: conf.plugins.updater.pubkey,
    artefatos,
  });

  // O manifesto acima já leu e conferiu todos os pacotes: se algo faltar ou não conferir, para ali, antes de gravar.
  repositorio.criar(tagDaVersao(versao), arquivos.map((nome) => path.join(pasta, nome)), {
    titulo: `Overtraining Desktop ${versao}`,
    notas: texto,
    alvo,
  });
  apontarCanal(repositorio, canal, manifesto, alvo);
  comArquivoJson(PROVA_DO_PILOTO, manifesto, (prova) => repositorio.enviar(tagDaVersao(versao), prova));
}

export function promover(repositorio, { versao, alvo }, conf) {
  conferir(repositorio, { modo: 'promover', versao }, conf);
  const manifesto = JSON.parse(repositorio.baixar(tagDaVersao(versao), PROVA_DO_PILOTO));
  if (manifesto.version !== versao) {
    throw new Error(`O manifesto do release diz ${manifesto.version}, não ${versao}.`);
  }

  // Links fixos da página de download: os mesmos instaladores, com nome sem versão, no release do canal estável.
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'nome-fixo-'));
  const copiar = (original, nomeFixo) => {
    const destino = path.join(pasta, nomeFixo);
    repositorio.baixarArquivo(tagDaVersao(versao), original, destino);
    return destino;
  };
  const exe = copiar(`${conf.productName}_${versao}_x64-setup.exe`, 'OvertrainingSetup.exe');
  if (crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex') !== manifesto.platforms['windows-x86_64'].sha256) {
    throw new Error('O instalador do release não é o que o piloto homologou (sha256 diferente).');
  }
  const copias = [exe];
  // Versão sem Mac não mexe no .dmg: o link dele segue na última versão estável que teve Mac.
  if (manifesto.platforms['darwin-aarch64']) {
    copias.push(copiar(`${conf.productName}_${versao}_universal.dmg`, 'Overtraining.dmg'));
  }

  // O Mac vai junto (decisão do Gustavo, 29/12/2026), mesmo com a assinatura ad-hoc, sem conta da Apple.
  apontarCanal(repositorio, 'estavel', { ...manifesto, canal: 'estavel' }, alvo, copias);
  fs.rmSync(pasta, { recursive: true });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { MODO, VERSAO, CANAL, NOTAS, ARTEFATOS, MACOS, GITHUB_REPOSITORY, GITHUB_SHA } = process.env;
    const comando = { conferir, publicar, promover }[process.argv[2]];
    if (!comando || !GITHUB_REPOSITORY) {
      throw new Error('Uso: publicar-release.mjs conferir|publicar|promover, com GITHUB_REPOSITORY definido.');
    }
    const pedido = { modo: MODO, versao: VERSAO, canal: CANAL, notas: NOTAS, pasta: ARTEFATOS, alvo: GITHUB_SHA, macos: MACOS === 'true' };
    comando(repositorioNoGitHub(GITHUB_REPOSITORY), pedido, lerConfiguracaoTauri());
    console.log(`${process.argv[2]} ${VERSAO}: ok`);
  } catch (erro) {
    console.error(`Recusado: ${erro.message}${erro.stderr ? `\n${erro.stderr}` : ''}`);
    process.exit(1);
  }
}
