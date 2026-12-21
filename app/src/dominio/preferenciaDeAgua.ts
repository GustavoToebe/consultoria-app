import type { PreferenciaDeAgua, RecipienteDeAgua } from '../api/tipos';
import { lerVolume, metaEmMl, volumeDeAgua } from './aguaDoDia';

/**
 * Recipiente e meta da água do aluno (18/12, `docs/planos/agua-recipientes-18-12.md`; um recipiente só desde 19/12). O
 * servidor guarda por aluno (`/aluno/agua/preferencia`) uma lista (contrato inalterado), mas o app usa e grava UM: o
 * primeiro; dado antigo com vários vale pelo primeiro. Os limites são os do servidor.
 */

export const NOME_MAXIMO = 30;
export const RECIPIENTE_MAXIMO_ML = 5000;
export const META_MINIMA_ML = 500;
export const META_MAXIMA_ML = 10_000;

/** O recipiente de fábrica (mesmo id do servidor): vale também quando a lista vem vazia. */
export const RECIPIENTE_PADRAO: RecipienteDeAgua = { id: 'padrao-copo', nome: 'Copo', ml: 250 };

export const PREFERENCIA_DE_FABRICA: PreferenciaDeAgua = { recipientes: [RECIPIENTE_PADRAO], metaMl: null };

/** O recipiente que a água usa: o primeiro da lista; sem nenhum, o de fábrica. */
export const recipienteDaAgua = (p: PreferenciaDeAgua): RecipienteDeAgua => p.recipientes[0] ?? RECIPIENTE_PADRAO;

/** A explicação da água (lista com ícones, 4.20), a mesma no cartão e nas preferências. */
export const COMO_FUNCIONA_A_AGUA = [
  'Escolha o copo ou a garrafa que você usa.',
  'Cada toque soma esse tanto.',
  'Errou? Toque no registro para remover.',
] as const;

/** "Copo · 250 ml". */
export const rotuloDoRecipiente = (r: RecipienteDeAgua) => `${r.nome} · ${volumeDeAgua(r.ml)}`;

/** O que o aluno digita no recipiente. */
export interface RascunhoDoRecipiente {
  nome: string;
  tamanho: string;
}

export interface ErrosDoRecipiente {
  nome?: string;
  tamanho?: string;
}

/**
 * Confere o recipiente digitado: nome de 1 a 30 caracteres depois de aparar (sem caractere de controle, que o servidor
 * recusa) e tamanho de 1 a 5000 ml (aceita "250", "250 ml", "0,5 L"). Devolve os erros por campo ou o valor limpo.
 */
export function validarRecipiente(r: RascunhoDoRecipiente): { erros: ErrosDoRecipiente; valor: { nome: string; ml: number } | null } {
  const nome = r.nome.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  const erros: ErrosDoRecipiente = {};
  if (!nome) erros.nome = 'Dê um nome, como Copo ou Garrafa.';
  else if (nome.length > NOME_MAXIMO) erros.nome = `Use até ${NOME_MAXIMO} caracteres.`;
  const ml = r.tamanho.trim() ? lerVolume(r.tamanho, 'ml') : null;
  if (!r.tamanho.trim()) erros.tamanho = 'Digite o tamanho em ml, como 250.';
  else if (ml === null) erros.tamanho = 'Use só números, como 250 ou 0,5 L.';
  else if (ml < 1) erros.tamanho = 'Digite um tamanho maior que zero.';
  else if (ml > RECIPIENTE_MAXIMO_ML) erros.tamanho = 'Vai até 5.000 ml (5 L).';
  return { erros, valor: erros.nome || erros.tamanho || ml === null ? null : { nome, ml } };
}

/**
 * A meta que vale no dia e de onde vem. `origem` diz de quem é para o aluno: do treinador (a "Água por dia" da dieta ou a meta
 * do cadastro) ou dele. `fonte` separa as três para o treinador: dieta, cadastro ou aluno.
 */
export interface MetaDeAgua {
  ml: number;
  origem: 'TREINADOR' | 'ALUNO';
  fonte: 'DIETA' | 'CADASTRO' | 'ALUNO';
}

const mlValido = (ml: number | null | undefined): ml is number => typeof ml === 'number' && Number.isFinite(ml) && ml > 0;

/**
 * Precedência (21/12): a "Água por dia" da dieta publicada ganha da meta que o treinador definiu no cadastro, que ganha da meta
 * do aluno. Zero, negativo e valor que não é número valem como "sem meta" naquele degrau.
 */
export function metaQueVale(
  aguaLitrosDoTreinador: number | null | undefined,
  metaMlDoTreinador: number | null | undefined,
  metaMlDoAluno: number | null | undefined,
): MetaDeAgua | null {
  const daDieta = metaEmMl(aguaLitrosDoTreinador);
  if (daDieta !== null) return { ml: daDieta, origem: 'TREINADOR', fonte: 'DIETA' };
  if (mlValido(metaMlDoTreinador)) return { ml: metaMlDoTreinador, origem: 'TREINADOR', fonte: 'CADASTRO' };
  return mlValido(metaMlDoAluno) ? { ml: metaMlDoAluno, origem: 'ALUNO', fonte: 'ALUNO' } : null;
}

/** O texto da origem da meta no cartão do aluno (a dieta e o cadastro do treinador dizem o mesmo). */
export const textoDaOrigemDaMeta = (meta: MetaDeAgua | null) =>
  meta?.origem === 'TREINADOR' ? 'Meta definida pelo seu treinador' : meta ? 'Sua meta' : 'Sem meta de água';

/**
 * A meta digitada pelo aluno, em litros por padrão ("2,5", "2,5 L"); número de 100 para cima sem unidade é lido em ml
 * ("2500"), porque ninguém tem meta de 100 L. Vai de 0,5 L a 10 L.
 */
export function validarMeta(texto: string): { ml: number } | { erro: string } {
  if (!texto.trim()) return { erro: 'Digite a meta em litros, como 2,5.' };
  const semUnidade = /^\s*\d+(?:[.,]\d+)?\s*$/.test(texto);
  const comoLitros = lerVolume(texto, 'L');
  const ml = semUnidade && comoLitros !== null && comoLitros >= 100_000 ? lerVolume(texto, 'ml') : comoLitros;
  if (ml === null) return { erro: 'Use só números, como 2 ou 2,5.' };
  if (ml < META_MINIMA_ML || ml > META_MAXIMA_ML) return { erro: 'A meta vai de 0,5 L a 10 L.' };
  return { ml };
}
