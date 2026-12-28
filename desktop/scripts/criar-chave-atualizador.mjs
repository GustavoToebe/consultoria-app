#!/usr/bin/env node
// Rodado pelo dono do projeto, num terminal dele (pede senha): cria a chave do atualizador fora do repositório, grava a pública no
// tauri.conf.json e manda a privada e a senha para os segredos do environment desktop-release. Nada secreto é impresso.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AMBIENTE = 'desktop-release';
const pastaDoDesktop = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const conf = process.argv[2] ?? path.join(pastaDoDesktop, 'src-tauri', 'tauri.conf.json');
const pasta = process.argv[3] ?? path.join(os.homedir(), '.overtraining-desktop');
const chave = path.join(pasta, 'atualizador.key');

function rodar(comando, argumentos, opcoes = {}) {
  const linha = [comando, ...argumentos.map((a) => `"${a}"`)].join(' ');
  const r = spawnSync(linha, { cwd: pastaDoDesktop, shell: true, stdio: 'inherit', ...opcoes });
  if (r.status !== 0) {
    console.error(`\nParou em "${comando} ${argumentos[0]} ${argumentos[1]}". Corrija e rode de novo: a chave já criada é reaproveitada.`);
    process.exit(1);
  }
}

fs.mkdirSync(pasta, { recursive: true });
if (fs.existsSync(chave)) {
  console.log(`Reaproveitando a chave que já existe em ${chave}.`);
} else {
  console.log('1) Escolha uma senha para a chave (guarde no gerenciador de senhas).');
  rodar('npx', ['tauri', 'signer', 'generate', '-w', chave]);
}

const publica = fs.readFileSync(`${chave}.pub`, 'utf8').trim();
const atual = fs.readFileSync(conf, 'utf8');
if (atual.includes(`"pubkey": "${publica}"`)) {
  console.log('A chave pública já está no tauri.conf.json.');
} else if (atual.includes('"pubkey": ""')) {
  fs.writeFileSync(conf, atual.replace('"pubkey": ""', `"pubkey": "${publica}"`));
  console.log('Chave pública gravada no tauri.conf.json.');
} else {
  console.error('O tauri.conf.json já tem OUTRA chave pública. Trocar impede atualizar quem já instalou; não mexi em nada.');
  process.exit(1);
}

console.log(`\n2) Enviando a chave privada para o environment ${AMBIENTE}.`);
rodar('gh', ['secret', 'set', 'TAURI_SIGNING_PRIVATE_KEY', '--env', AMBIENTE], {
  input: fs.readFileSync(chave),
  stdio: ['pipe', 'inherit', 'inherit'],
});
console.log('\n3) Digite de novo a MESMA senha (vai para o segredo da senha).');
rodar('gh', ['secret', 'set', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', '--env', AMBIENTE]);

console.log(`\nPronto. Guarde uma cópia de ${chave} e da senha fora deste computador: sem elas, quem já instalou não recebe atualização.`);
