/**
 * Vídeo no app de computador: o envio vai da janela direto ao armazenamento (connect-src) e o vídeo toca de lá (media-src).
 * O endereço fica fora do git, no segredo DESKTOP_ARMAZENAMENTO_URL do repositório; aqui vira um `--config` do Tauri.
 *
 *   node scripts/config-armazenamento.mjs <saida.json>
 *
 * Com o nome do bucket no fim do segredo (`https://servidor/bucket`), a janela só alcança esse bucket; sem ele, o servidor
 * inteiro. Sem o segredo grava `{}`: a versão sai sem tocar nem enviar vídeo. O endereço nunca vai ao log.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function origemDoArmazenamento(valor) {
  let url;
  try {
    url = new URL(valor.trim());
  } catch {
    url = null;
  }
  // A origem entra na CSP: nada de curinga, espaço ou ponto e vírgula, que abririam outra diretiva.
  if (!url || url.protocol !== 'https:' || url.username || url.password || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) {
    throw new Error('DESKTOP_ARMAZENAMENTO_URL precisa ser um endereço https de um servidor, sem usuário nem curinga.');
  }
  // A API assina o endereço com o bucket no caminho; a barra no fim faz a CSP valer para tudo o que está dentro dele.
  const balde = url.pathname.replace(/^\/|\/$/g, '');
  if (!balde) return url.origin;
  if (!/^[a-z0-9.-]+$/i.test(balde)) throw new Error('DESKTOP_ARMAZENAMENTO_URL aceita no caminho só o nome do bucket.');
  return `${url.origin}/${balde}/`;
}

export function cspComArmazenamento(csp, origem) {
  const liberadas = ['connect-src', 'media-src'];
  const diretivas = csp.split(';').map((d) => d.trim()).filter(Boolean);
  for (const nome of liberadas) {
    if (!diretivas.some((d) => d.startsWith(`${nome} `))) throw new Error(`A CSP do tauri.conf.json está sem ${nome}.`);
  }
  return diretivas.map((d) => (liberadas.includes(d.split(' ')[0]) ? `${d} ${origem}` : d)).join('; ');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const saida = process.argv[2];
  if (!saida) throw new Error('Uso: config-armazenamento.mjs <saida.json>');
  const valor = process.env.DESKTOP_ARMAZENAMENTO_URL?.trim();
  let config = {};
  if (valor) {
    const base = JSON.parse(readFileSync(fileURLToPath(new URL('../src-tauri/tauri.conf.json', import.meta.url)), 'utf8'));
    config = { app: { security: { csp: cspComArmazenamento(base.app.security.csp, origemDoArmazenamento(valor)) } } };
    console.log('Armazenamento de vídeo liberado na CSP.');
  } else {
    console.log('::warning::Sem o segredo DESKTOP_ARMAZENAMENTO_URL: esta versão não toca nem envia vídeo.');
  }
  writeFileSync(saida, JSON.stringify(config));
}
