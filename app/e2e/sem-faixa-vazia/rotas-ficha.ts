import { fixarHoje } from '../aluno';
import { ACESSO_TOTAL } from './base';
import { ID_DA_FICHA } from './dados-a/ficha';
import { apiDaFichaComContratos, apiDaFichaSemDados, apiDaFichaSemTreinoNaSemana } from './dados-a/ficha-sem-dados';
import type { RotaDoPainel } from './tipos';

/**
 * As seis abas da ficha do aluno no teste-guarda "sem faixa vazia" além das de `rotas-a.ts` (11/12, pedido do Gustavo: a
 * aba Acompanhamento deixava uma faixa embaixo da coluna da esquerda e o guarda não pegava). Por que não pegava: a entrada
 * do Acompanhamento só media o aluno com troca na semana (a prova de "tela pronta" era o texto de uma troca), e com troca
 * o cartão Trocas era o último da pilha da esquerda e esticava; sem troca (o caso real) ele não desenha nada e o
 * crescimento caía nele. Não havia entrada com o aluno sem dados nem a aba Contratos. Aqui: Contratos com dados, o
 * Acompanhamento sem treino, recorde nem troca na semana e as seis abas com o aluno recém-cadastrado. Só dados fictícios.
 */
const ARQUIVO = 'treinador/alunos/[id]';
const eu = { permissoes: [...ACESSO_TOTAL, 'ALUNO_ANONIMIZAR', 'ALUNO_EXPORTAR', 'CONTRATO_ALTERAR', 'REGISTRO_REAGIR', 'REGRA_ATENCAO_ALTERAR'] };
const aba = (nome: string, valor: string, api: RotaDoPainel['api'], pronta: RotaDoPainel['pronta']): RotaDoPainel =>
  ({ arquivo: ARQUIVO, nome, caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=${valor}`, api, preparar: fixarHoje, eu, pronta });

const ABAS_SEM_DADOS: [string, string, RotaDoPainel['pronta']][] = [
  ['Resumo', 'resumo', 'Nenhum peso registrado.'],
  ['Planos', 'planos', 'Sem pastas'],
  // O último cartão posto nas pilhas com o vazio (as Trocas sem troca vêm depois e não desenham nada).
  ['Acompanhamento', 'acompanhamento', 'Nenhum recorde nos últimos 7 dias.'],
  ['Evolução', 'evolucao', 'Nenhum registro de peso.'],
  ['Contratos', 'contratos', 'Nenhum contrato gerado para este aluno.'],
  ['Ficha do aluno', 'ficha', /^Acesso ao app$/],
];

export const ROTAS_DA_FICHA: RotaDoPainel[] = [
  aba('Ficha · Contratos', 'contratos', apiDaFichaComContratos(), 'Contrato trimestral'),
  aba('Ficha · Acompanhamento (sem treino na semana)', 'acompanhamento', apiDaFichaSemTreinoNaSemana(), 'Nenhum recorde nos últimos 7 dias.'),
  ...ABAS_SEM_DADOS.map(([rotulo, valor, pronta]) => aba(`Ficha sem dados · ${rotulo}`, valor, apiDaFichaSemDados(), pronta)),
];
