// PRs mesclados na main que ainda não têm novidade (`node scripts/novidades/pendentes.mjs`). Só git local: sem rede, sem token.
// Corte: a data da última novidade publicada (sem publicada, a mais recente de qualquer situação). Um PR conta como
// coberto quando o número dele está em `prs: [...]` de algum arquivo de app/novidades/. Saída: "#N  AAAA-MM-DD  título".
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { lerFrontmatter, NOME_DO_ARQUIVO } from '../../src/novidades/leitura.ts';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SEP = '\u001f';
const FIM = '\u001e';

/** Lê a saída de `git log --merges --format=%ad<US>%s<US>%b<RS>` (datas curtas). Exportada para o autoteste. */
export function lerMerges(saida) {
  return saida.split(FIM).map((bloco) => bloco.replace(/^\s+/, '')).filter(Boolean).flatMap((bloco) => {
    const [data, assunto, corpo = ''] = bloco.split(SEP);
    const m = /^Merge pull request #(\d+) from (\S+)/.exec(assunto ?? '');
    if (!m) return [];
    const titulo = corpo.trim().split('\n')[0]?.trim() || m[2].replace(/^[^/]+\//, '');
    return [{ numero: Number(m[1]), data: data.trim(), titulo }];
  });
}

/** Corte e PRs já cobertos, a partir dos frontmatters (arquivo ilegível é ignorado aqui; o gerador e o jest o acusam). */
export function corteECobertos(frontmatters) {
  const datas = (filtro) => frontmatters.filter(filtro).map((f) => String(f.data ?? '')).filter(Boolean).sort();
  const publicadas = datas((f) => f.status === 'publicado');
  const todas = datas(() => true);
  const corte = publicadas.at(-1) ?? todas.at(-1) ?? null;
  const cobertos = new Set(frontmatters.flatMap((f) => (Array.isArray(f.prs) ? f.prs : [])));
  return { corte, cobertos };
}

export const pendentes = (merges, corte, cobertos) =>
  merges.filter((m) => (corte === null || m.data >= corte) && !cobertos.has(m.numero)).sort((a, b) => b.numero - a.numero);

function principal() {
  const pasta = path.join(APP, 'novidades');
  const frontmatters = fs.readdirSync(pasta).filter((n) => NOME_DO_ARQUIVO.test(n)).flatMap((nome) => {
    const texto = fs.readFileSync(path.join(pasta, nome), 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const m = /^---\n([\s\S]*?)\n---/.exec(texto);
    try {
      return m ? [lerFrontmatter(m[1])] : [];
    } catch {
      return [];
    }
  });
  const { corte, cobertos } = corteECobertos(frontmatters);
  // A main do remoto (como estava no último fetch); sem ela, a local. Outro ramo pelo argumento.
  const existe = (r) => { try { execFileSync('git', ['rev-parse', '--verify', '--quiet', r], { cwd: APP, stdio: 'ignore' }); return true; } catch { return false; } };
  const ramo = process.argv[2] ?? (existe('origin/main') ? 'origin/main' : 'main');
  const saida = execFileSync('git', ['log', ramo, '--merges', '--date=short', `--format=%ad${SEP}%s${SEP}%b${FIM}`, ...(corte ? [`--since=${corte}`] : [])], { cwd: APP, encoding: 'utf8' });
  const lista = pendentes(lerMerges(saida), corte, cobertos);
  console.log(`Desde ${corte ?? 'o início'} (${corte ? 'data da última novidade' : 'sem novidade'}): ${lista.length} PR(s) sem novidade.`);
  for (const p of lista) console.log(`#${p.numero}  ${p.data}  ${p.titulo}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) principal();
