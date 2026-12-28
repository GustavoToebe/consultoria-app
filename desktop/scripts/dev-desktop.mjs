#!/usr/bin/env node
/**
 * Sobe o Expo Metro em modo web (:8081) apontando para a API local (:8088)
 * e abre a janela Tauri 2 em modo desenvolvimento com Hot Reload instantâneo,
 * sem precisar gerar instalador .exe nem reinstalar o aplicativo.
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dirDesktop = resolve(__dirname, '..');
const dirApp = resolve(dirDesktop, '..', 'app');
const cliExpo = resolve(dirApp, 'node_modules', 'expo', 'bin', 'cli');
const cliTauri = resolve(dirDesktop, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');

const urlApi = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8088/api';
const portaMetro = process.env.OVERTRAINING_METRO_PORT || '8081';
const urlMetro = `http://localhost:${portaMetro}`;

const envComum = {
  ...process.env,
  EXPO_PUBLIC_AMBIENTE_DESKTOP: 'dev',
  EXPO_PUBLIC_API_URL: urlApi,
  OVERTRAINING_AMBIENTE: 'dev',
  OVERTRAINING_API_URL: urlApi,
};

if (process.platform === 'win32' && process.env.USERPROFILE) {
  const cargoBin = resolve(process.env.USERPROFILE, '.cargo', 'bin');
  if (!(envComum.PATH || '').toLowerCase().includes(cargoBin.toLowerCase())) {
    envComum.PATH = `${cargoBin};${envComum.PATH || ''}`;
  }
}

async function esperarMetro(url, limiteMs = 90000) {
  const inicio = Date.now();
  while (Date.now() - inicio < limiteMs) {
    try {
      const resp = await fetch(url, { method: 'GET' });
      if (resp.ok || resp.status < 500) {
        return true;
      }
    } catch {
      // Metro ainda inicializando
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

console.log(`[desktop-dev] Iniciando Metro em ${urlMetro} (API: ${urlApi})...`);
const metro = spawn(process.execPath, [cliExpo, 'start', '--web', '--port', portaMetro], {
  cwd: dirApp,
  env: envComum,
  stdio: 'inherit',
});

let encerrando = false;
function encerrarTudo(codigo = 0) {
  if (encerrando) return;
  encerrando = true;
  if (!metro.killed) {
    metro.kill();
  }
  process.exit(codigo);
}

process.on('SIGINT', () => encerrarTudo(0));
process.on('SIGTERM', () => encerrarTudo(0));

const pronto = await esperarMetro(urlMetro);
if (!pronto) {
  console.error(`[desktop-dev] Metro não respondeu em ${urlMetro} dentro do tempo limite.`);
  encerrarTudo(1);
}

console.log('[desktop-dev] Metro pronto! Abrindo janela Tauri com Hot Reload...');
const tauri = spawn(process.execPath, [cliTauri, 'dev'], {
  cwd: dirDesktop,
  env: envComum,
  stdio: 'inherit',
});

tauri.on('exit', (code) => {
  encerrarTudo(code ?? 0);
});
