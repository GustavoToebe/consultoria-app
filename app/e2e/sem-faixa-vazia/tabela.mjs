// Monta a tabela "rota × resolução" das sobras medidas pelo teste-guarda `e2e/sem-faixa-vazia.spec.ts`.
// Uso: node e2e/sem-faixa-vazia/tabela.mjs [arquivo.jsonl]  (padrão: SEM_FAIXA_SAIDA ou a pasta temporária)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const arquivo = process.argv[2] ?? process.env.SEM_FAIXA_SAIDA ?? path.join(os.tmpdir(), 'sem-faixa-vazia.jsonl');
const linhas = fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const resolucoes = ['1280×720', '1366×768', '1920×1080', '2560×1080', '3440×1440'];
const menus = ['aberto', 'recolhido'];
const medidas = new Map();
const excecoes = new Map();
const ordem = [];
// Segunda medida (faixas vazias por dentro da área, `faixas.ts`): vale a última linha de cada rota, resolução e menu.
const internas = new Map();
// Terceira medida (colunas que acabam antes da base da linha, `colunas.ts`).
const colunasCurtas = new Map();
for (const l of linhas) {
  if (l.medida === 'faixas') { internas.set(`${l.rota}|${l.resolucao}|${l.menu}`, l); continue; }
  if (l.medida === 'colunas') { colunasCurtas.set(`${l.rota}|${l.resolucao}|${l.menu}`, l); continue; }
  if (!ordem.includes(l.rota)) ordem.push(l.rota);
  if (l.excecao) excecoes.set(l.rota, l.excecao);
  else medidas.set(`${l.rota}|${l.resolucao}|${l.menu}`, l);
}
const colunas = resolucoes.flatMap((r) => menus.map((m) => `${r} ${m === 'aberto' ? 'aberto' : 'recolh.'}`));
const saida = [`| Rota | ${colunas.join(' | ')} |`, `| --- | ${colunas.map(() => '---').join(' | ')} |`];
let falhas = 0;
for (const rota of ordem) {
  if (excecoes.has(rota)) continue;
  const celulas = resolucoes.flatMap((r) => menus.map((m) => {
    const x = medidas.get(`${rota}|${r}|${m}`);
    if (!x) return '–';
    if (!x.ok) falhas += 1;
    return x.ok ? `${x.esquerda}/${x.direita}` : `**${x.esquerda}/${x.direita}**`;
  }));
  saida.push(`| ${rota} | ${celulas.join(' | ')} |`);
}
console.log(saida.join('\n'));
console.log(`\nCélulas além do limite (respiro + 16 px): ${falhas}. Cada célula é "sobra à esquerda/sobra à direita" em px; em negrito, acima do limite.`);
const comFaixa = [...internas.values()].filter((l) => l.faixas.length);
console.log(`\nFaixas vazias por dentro da área (96 px ou mais de largura e 60% da altura visível): ${comFaixa.length} de ${internas.size} medidas.`);
for (const l of comFaixa) console.log(`- ${l.rota} · ${l.resolucao} · menu ${l.menu}: ${l.faixas.map((f) => `${f.largura} × ${f.altura} px a ${f.esquerda} px da esquerda`).join('; ')}`);
const comColunaCurta = [...colunasCurtas.values()].filter((l) => l.colunas.length);
console.log(`
Colunas que acabam mais de 24 px antes da base da linha: ${comColunaCurta.length} de ${colunasCurtas.size} medidas.`);
for (const l of comColunaCurta) console.log(`- ${l.rota} · ${l.resolucao} · menu ${l.menu}${l.pendente ? ' (pendente)' : ''}: ${l.colunas.map((c) => `${c.largura} px a ${c.esquerda} px, ${c.sobra} px antes da base (${c.conteiner})`).join('; ')}`);
const aceitas = new Map(linhas.filter((l) => l.medida === 'faixas' && l.faixaAceita).map((l) => [l.rota, l.faixaAceita]));
if (aceitas.size) console.log(`\nFaixas internas aceitas:\n${[...aceitas].map(([r, m]) => `- ${r}: ${m}`).join('\n')}`);
if (excecoes.size) console.log(`\nExceções da regra 4:\n${[...excecoes].map(([r, m]) => `- ${r}: ${m}`).join('\n')}`);
