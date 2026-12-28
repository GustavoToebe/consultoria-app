#!/usr/bin/env node
/**
 * Gera o manifesto `latest.json` no formato Tauri 2 Updater com assinatura `.sig`,
 * notas de lançamento em português e hash SHA-256 por plataforma/arquitetura.
 *
 * Exemplo de uso:
 *   node desktop/scripts/gerar-manifesto-updater.mjs \
 *     --versao 0.2.0 \
 *     --canal estavel \
 *     --notas "Melhorias de desempenho e sincronização offline." \
 *     --artefato windows-x86_64=dist/Overtraining_0.2.0_x64-setup.nsis.zip,https://overtraining.app/downloads/desktop/estavel/Overtraining_0.2.0_x64-setup.nsis.zip,dist/Overtraining_0.2.0_x64-setup.nsis.zip.sig \
 *     --saida dist/latest.json
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const CANAIS_PERMITIDOS = new Set(['estavel', 'piloto']);

function lerArgumentos(argv) {
  const opcoes = {
    versao: '',
    canal: 'estavel',
    notas: 'Atualização do Overtraining Desktop.',
    saida: '',
    artefatos: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const proximo = argv[i + 1];
    if (arg === '--versao' && proximo) {
      opcoes.versao = proximo.trim();
      i += 1;
    } else if (arg === '--canal' && proximo) {
      opcoes.canal = proximo.trim().toLowerCase();
      i += 1;
    } else if (arg === '--notas' && proximo) {
      opcoes.notas = proximo.trim();
      i += 1;
    } else if (arg === '--saida' && proximo) {
      opcoes.saida = proximo.trim();
      i += 1;
    } else if (arg === '--artefato' && proximo) {
      opcoes.artefatos.push(proximo.trim());
      i += 1;
    }
  }

  return opcoes;
}

function calcularSha256(caminhoArquivo) {
  const conteudo = fs.readFileSync(caminhoArquivo);
  return crypto.createHash('sha256').update(conteudo).digest('hex');
}

function analisarArtefato(especificacao) {
  const indiceIgual = especificacao.indexOf('=');
  if (indiceIgual <= 0) {
    throw new Error(`Formato inválido em --artefato: ${especificacao}`);
  }

  const plataforma = especificacao.slice(0, indiceIgual).trim();
  const partes = especificacao.slice(indiceIgual + 1).split(',');
  if (partes.length !== 3) {
    throw new Error(
      `--artefato deve seguir plataforma=arquivoLocal,urlHttps,arquivoSig (recebido: ${especificacao})`,
    );
  }

  const [arquivoLocal, urlPublica, arquivoSig] = partes.map((p) => p.trim());
  if (!urlPublica.startsWith('https://overtraining.app/downloads/desktop/')) {
    throw new Error(
      `URL do artefato deve apontar para https://overtraining.app/downloads/desktop/ (recebido: ${urlPublica})`,
    );
  }

  const assinatura = fs.readFileSync(arquivoSig, 'utf8').trim();
  if (!assinatura) {
    throw new Error(`Arquivo de assinatura vazio: ${arquivoSig}`);
  }

  const sha256 = calcularSha256(arquivoLocal);
  return {
    plataforma,
    entrada: {
      url: urlPublica,
      signature: assinatura,
      sha256,
    },
  };
}

function executar() {
  const opcoes = lerArgumentos(process.argv.slice(2));

  if (!opcoes.versao) {
    throw new Error('Informe --versao (ex.: --versao 0.2.0).');
  }
  if (!CANAIS_PERMITIDOS.has(opcoes.canal)) {
    throw new Error(`Canal inválido: ${opcoes.canal}. Use 'estavel' ou 'piloto'.`);
  }
  if (opcoes.artefatos.length === 0) {
    throw new Error('Informe ao menos um --artefato plataforma=arquivo,url,arquivo.sig.');
  }

  const platforms = {};
  for (const spec of opcoes.artefatos) {
    const { plataforma, entrada } = analisarArtefato(spec);
    platforms[plataforma] = entrada;
  }

  const manifesto = {
    version: opcoes.versao,
    notes: opcoes.notas,
    pub_date: new Date().toISOString(),
    canal: opcoes.canal,
    platforms,
  };

  const json = `${JSON.stringify(manifesto, null, 2)}\n`;
  if (opcoes.saida) {
    fs.mkdirSync(path.dirname(opcoes.saida), { recursive: true });
    fs.writeFileSync(opcoes.saida, json, 'utf8');
    console.log(`Manifesto salvo em ${opcoes.saida}`);
  } else {
    process.stdout.write(json);
  }
}

try {
  executar();
} catch (erro) {
  console.error(`Erro ao gerar manifesto de atualização: ${erro.message}`);
  process.exit(1);
}
