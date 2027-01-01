// Gera `src/dominio/bancos.ts` a partir da lista de participantes do STR, do Banco Central, já baixada:
//   node scripts/bancos.mjs <ParticipantesSTR.csv> <AAAA-MM-DD do download>
// Fonte: https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv (dados abertos, licença ODbL: cite a fonte).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [arquivo, dia] = process.argv.slice(2);
if (!arquivo || !/^\d{4}-\d{2}-\d{2}$/.test(dia ?? '')) throw new Error('Uso: node scripts/bancos.mjs <ParticipantesSTR.csv> <AAAA-MM-DD>');

/** Uma linha de CSV: campo entre aspas pode ter vírgula, e aspas dobradas valem uma. */
const campos = (linha) => [...linha.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1]?.replaceAll('""', '"') ?? m[2]).replace(/\s+/g, ' ').trim());

const MINUSCULAS = new Set(['DE', 'DO', 'DA', 'DOS', 'DAS', 'E', 'EM', 'AO', 'À', 'PARA']);
const SIGLAS = new Set(['BNDES', 'SCFI', 'ICBC', 'SCMEPP']);
/** O arquivo mistura "Banco Inter" com "BANCO BMG": palavra inteira em maiúsculas vira "Banco"; sigla (curta ou sem vogal) fica. */
const arrumar = (nome) => nome.split(' ').map((p, i) => {
  if (p !== p.toUpperCase()) return p;
  if (i > 0 && MINUSCULAS.has(p)) return p.toLowerCase();
  if (p === 'BCO' || p === 'BCO.') return 'Banco';
  const letras = p.replace(/[^A-ZÀ-Ý]/g, '');
  return letras.length < 4 || SIGLAS.has(letras) || !/[AEIOUÀ-Ý]/.test(letras) || /[.\d&]./.test(p) ? p : p.replace(/[A-ZÀ-Ý]+/g, (t) => t[0] + t.slice(1).toLowerCase());
}).join(' ');
const curto = (nome) => arrumar(nome).replace(/ -\s?em liquida.*$/i, '').replace(/[\s,-]+(S\.? ?\/?A\.?|LTDA\.?)$/i, '').trim();

const [, ...linhas] = readFileSync(arquivo, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
// Só quem tem código de banco (três dígitos): "n/a" e o "0" dos sistemas da B3 não servem para uma conta.
const bancos = linhas.map(campos).filter((c) => /^\d{3}$/.test(c[2])).map((c) => [c[2], arrumar(c[5]), curto(c[1])]).sort((a, b) => a[0].localeCompare(b[0]));

writeFileSync(join(import.meta.dirname, '..', 'src', 'dominio', 'bancos.ts'), `/**
 * Bancos e instituições com código, da lista de participantes do STR do Banco Central do Brasil (dados abertos, licença ODbL).
 * Fonte: https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv, baixada em ${dia.split('-').reverse().join('/')}.
 * Arquivo gerado por \`scripts/bancos.mjs\`: não edite à mão. Só a caixa das letras e o "BCO" foram arrumados.
 */
export const DATA_DA_LISTA_DE_BANCOS = '${dia}';

/** Código, nome e nome curto. */
export const BANCOS: readonly (readonly [codigo: string, nome: string, curto: string])[] = [
${bancos.map((b) => `  [${b.map((t) => `'${t.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`).join(', ')}],`).join('\n')}
];
`, 'utf8');
console.log(`ok  ${bancos.length} bancos`);
