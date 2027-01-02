import type { SituacaoDaCobranca } from '../api/financeiroTipos';
import { seloDaCobranca } from './financeiro';
import { centavosParaTela, dataParaTela } from './formatos';

/** A exportação do Financeiro: os CSVs vêm prontos da API (já protegidos contra fórmula); aqui só se juntam ou viram tabela do PDF. */

export const PARTES_DA_EXPORTACAO = [
  { valor: 'RESULTADO', rotulo: 'Resultado' },
  { valor: 'EXTRATO', rotulo: 'Extrato' },
  { valor: 'COBRANCAS', rotulo: 'Cobranças' },
] as const;
export type ParteDaExportacao = (typeof PARTES_DA_EXPORTACAO)[number]['valor'];

/** Um arquivo só: cada parte com o cabeçalho dela e uma linha em branco entre elas. O BOM volta na hora de gravar. */
export const juntarCsv = (textos: readonly string[]): string =>
  `${textos.map((t) => t.replace(/^\uFEFF/, '').replace(/\r?\n$/, '')).join('\r\n\r\n')}\r\n`;

/** Lê o CSV da API: `;`, célula entre aspas quando tem `;`, aspas ou quebra de linha. Sem o cabeçalho. */
export function lerCsv(texto: string): Record<string, string>[] {
  const linhas: string[][] = [[]];
  let celula = '';
  let entreAspas = false;
  const t = texto.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (entreAspas) {
      if (c !== '"') celula += c;
      else if (t[i + 1] === '"') { celula += '"'; i++; }
      else entreAspas = false;
    } else if (c === '"') entreAspas = true;
    else if (c === ';') { linhas[linhas.length - 1].push(celula); celula = ''; }
    else if (c === '\n') { linhas[linhas.length - 1].push(celula); celula = ''; linhas.push([]); }
    else if (c !== '\r') celula += c;
  }
  if (celula) linhas[linhas.length - 1].push(celula);
  const [cabecalho, ...resto] = linhas.filter((l) => l.length > 0);
  // O apóstrofo é a proteção contra fórmula da planilha: no PDF ele não faz falta.
  return resto.map((l) => Object.fromEntries(cabecalho.map((nome, i) => [nome, (l[i] ?? '').replace(/^'(?=[=+\-@\t])/, '')])));
}

export interface TabelaExportada { titulo: string; colunas: string[]; linhas: string[][] }

const valor = (reais: string) => centavosParaTela(Math.round(Number(reais.replace(',', '.')) * 100));
const TIPOS: Record<string, string> = { ENTRADA: 'Entrada', SAIDA: 'Saída', TRANSFERENCIA: 'Transferência' };

/** As colunas "Valor" ficam por último nas duas tabelas (o PDF as alinha à direita). */
export const tabelaDoExtrato = (csv: string): TabelaExportada => ({
  titulo: 'Extrato',
  colunas: ['Data', 'Tipo', 'Categoria', 'Descrição', 'Conta', 'Valor'],
  linhas: lerCsv(csv).map((l) => [dataParaTela(l.data), TIPOS[l.tipo] ?? l.tipo, l.categoria, l.descricao, l.conta, valor(l.valor)]),
});

export const tabelaDasCobrancas = (csv: string): TabelaExportada => ({
  titulo: 'Cobranças por vencimento',
  colunas: ['Vencimento', 'Aluno', 'Descrição', 'Situação', 'Valor'],
  linhas: lerCsv(csv).map((l) => [dataParaTela(l.data), l.aluno, l.descricao, l.situacao === 'ABERTA' ? 'Em aberto' : seloDaCobranca({ situacao: l.situacao as SituacaoDaCobranca }).rotulo, valor(l.valor)]),
});
