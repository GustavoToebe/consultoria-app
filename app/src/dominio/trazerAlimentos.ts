import type { ColunasDaImportacao, PreviaDeImportacao } from '../api/tipos';
import { plural } from './formatos';
import { DESTINOS, faltandoColuna, mapaDasSugestoes } from './mapeamentoDaImportacao';

/**
 * "Trazer pronto" dos alimentos da biblioteca: a mesma janela dos editores, por cima do importador de planilha (destino
 * `alimentos`). Quem lê as colunas, valida e grava é a API; aqui só o que a janela manda a ela.
 */
const ALIMENTOS = DESTINOS.find((d) => d.id === 'alimentos')!;

export const EXEMPLO_DE_ALIMENTOS = [
  'nome; quantidade; unidade; kcal; proteina; carboidrato; gordura',
  'Iogurte da marca; 100; g; 61; 3,5; 4,7; 3,3',
  'Barra de cereal; 25; g; 95; 1,5; 17; 2,4',
].join('\n');

/** A colagem do Excel e do Google Planilhas vem com tabulação, que o leitor não separa: vira CSV com ";". */
export function csvDoTextoColado(texto: string): string {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim());
  if (!linhas.some((l) => l.includes('\t'))) return linhas.join('\n');
  return linhas.map((l) => l.split('\t').map((c) => `"${c.trim().replace(/"/g, '""')}"`).join(';')).join('\n');
}

/** Separado por vírgula, o decimal "1,5" vira duas colunas e grava número errado sem acusar: a colagem não aceita. */
export function separadaPorVirgula(texto: string): boolean {
  const cabecalho = texto.split(/\r?\n/).find((l) => l.trim()) ?? '';
  return !texto.includes('\t') && !cabecalho.includes(';') && cabecalho.includes(',');
}

/** A configuração da prévia pelas colunas reconhecidas; quem já está na biblioteca fica como está. */
export function configuracaoDosAlimentos(colunas: Pick<ColunasDaImportacao, 'aba' | 'linhaDoCabecalho' | 'colunas' | 'sugestoes'>) {
  const { mapa, paraConferir } = mapaDasSugestoes(colunas.sugestoes, ALIMENTOS, false);
  const faltando = faltandoColuna(ALIMENTOS, 'nome', mapa);
  const mapeamento = Object.fromEntries(Object.entries(mapa).filter((par): par is [string, number] => par[1] !== null));
  const aConferir = [...paraConferir].map((id) => `A coluna “${colunas.colunas[mapa[id]!]}” foi lida como ${ALIMENTOS.campos.find((c) => c.id === id)?.rotulo ?? id}.`);
  return { configuracao: { aba: colunas.aba, linhaDoCabecalho: colunas.linhaDoCabecalho, chave: 'nome', existentes: 'IGNORAR', mapeamento }, faltando, aConferir };
}

export const resumoDosAlimentos = ({ novos, ignorados, comErro }: Pick<PreviaDeImportacao, 'novos' | 'ignorados' | 'comErro'>): string => [
  plural(novos, 'alimento novo', 'alimentos novos'),
  ...(ignorados ? [plural(ignorados, 'já existe', 'já existem')] : []),
  ...(comErro ? [plural(comErro, 'linha com erro', 'linhas com erro')] : []),
].join(' · ');
