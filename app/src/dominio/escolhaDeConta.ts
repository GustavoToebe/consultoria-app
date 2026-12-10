import type { ContaDaEscolha, Papel } from '../api/tipos';

/** Regras puras do "Entrar como" (várias contas por e-mail, D4 de `docs/planos/varias-contas-por-email-09-12.md`). */

export const NOME_DO_PAPEL: Readonly<Record<Papel, string>> = { ALUNO: 'Aluno', TREINADOR: 'Treinador' };

/** "Aluno em Consultoria X": o que a conta é, para o cartão e o passo seguinte (código ou senha nova). */
export function descricaoDaConta(conta: Pick<ContaDaEscolha, 'papel' | 'consultoriaNome'>): string {
  return `${NOME_DO_PAPEL[conta.papel]} em ${conta.consultoriaNome.trim()}`;
}

/** Nome acessível do cartão: "Entrar como Aluno em Consultoria X". */
export const rotuloDaConta = (conta: Pick<ContaDaEscolha, 'papel' | 'consultoriaNome'>) => `Entrar como ${descricaoDaConta(conta)}`;

/** Letra no lugar da logo da consultoria que não tem uma (ou cuja imagem não abriu). */
export const inicialDoNome = (nome: string) => nome.trim().charAt(0).toUpperCase();

/** 401 `ESCOLHA_INVALIDA`: o token venceu (5 min), já foi usado ou a conta mudou. A tela volta ao formulário. */
export function escolhaVencida(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && (erro as { codigo?: unknown }).codigo === 'ESCOLHA_INVALIDA';
}

export const TEXTO_ESCOLHA_VENCIDA = 'O tempo para escolher a conta acabou. Entre de novo.';
