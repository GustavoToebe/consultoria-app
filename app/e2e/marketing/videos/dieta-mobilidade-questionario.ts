import type { ConteudoQuestionario, QuestionarioDetalhe } from '../../../src/api/tipos';

/**
 * Cópia do questionário de atualização da Consultoria Aurora da fatia 02 (teste 07), que não o exporta. O P08 parte dele
 * sem a pergunta de comentários livres e a adiciona na tela; o final é igual ao da rodada 1.
 */
export const QUESTIONARIO_ATUALIZACAO_ID = 'q1000000-0000-4000-8000-000000000007';

export const CONTEUDO_ATUALIZACAO_AURORA: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [
    'Responda em jejum, no mesmo dia da semana sempre que possível.',
    'Registre suas percepções reais sobre sono, energia e aderência para ajustarmos o próximo bloco.',
  ],
  secoes: [
    {
      uid: 'sec-rotina',
      titulo: 'Rotina e recuperação',
      descricao: 'Acompanhe peso, sono e disposição para ajustar volume e carga no próximo ciclo.',
      perguntas: [
        { id: 'peso', tipo: 'PESO', rotulo: 'Peso em jejum (kg)', obrigatoria: true },
        {
          id: 'sono',
          tipo: 'NOTA',
          rotulo: 'Qualidade do sono na semana',
          rotuloCurto: 'Sono',
          obrigatoria: true,
          ajuda: '0 = muito ruim, 10 = reparador todas as noites.',
          destaque: true,
          min: 0,
          max: 10,
        },
        {
          id: 'energia',
          tipo: 'NOTA',
          rotulo: 'Disposição e energia nos treinos',
          rotuloCurto: 'Energia',
          obrigatoria: true,
          destaque: true,
          min: 0,
          max: 10,
        },
      ],
    },
    {
      uid: 'sec-aderencia',
      titulo: 'Aderência e sinais físicos',
      perguntas: [
        {
          id: 'aderencia_dieta',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Aderência ao plano alimentar',
          rotuloCurto: 'Dieta',
          obrigatoria: true,
          ajuda: 'Considere as refeições principais e a hidratação ao longo dos últimos 14 dias.',
          destaque: true,
          opcoes: [
            { id: 'integral', rotulo: 'Segui integralmente' },
            { id: 'maior_parte', rotulo: 'Segui na maior parte dos dias' },
            { id: 'parcial', rotulo: 'Tive dificuldades na semana' },
          ],
        },
        {
          id: 'dor_articular',
          tipo: 'SIM_NAO',
          rotulo: 'Sentiu algum desconforto articular nos treinos?',
          rotuloCurto: 'Dor articular',
          obrigatoria: true,
          destaque: true,
        },
        {
          id: 'detalhe_dor',
          tipo: 'TEXTO_LONGO',
          rotulo: 'Descreva o local e o movimento em que percebeu o desconforto',
          obrigatoria: false,
          mostrarSe: { perguntaId: 'dor_articular', valores: ['sim'] },
        },
      ],
    },
    {
      uid: 'sec-ajustes',
      titulo: 'Comentários livres',
      perguntas: [
        {
          id: 'ajustes_ciclo',
          tipo: 'TEXTO_LONGO',
          rotulo: 'O que funcionou bem e o que gostaria de ajustar no próximo ciclo?',
          obrigatoria: false,
        },
      ],
    },
  ],
};

export const QUESTIONARIO_ATUALIZACAO_DETALHE: QuestionarioDetalhe = {
  id: QUESTIONARIO_ATUALIZACAO_ID,
  nome: 'Check-in quinzenal da Consultoria Aurora',
  descricao: 'Acompanhamento de rotina, aderência alimentar e sinais de recuperação.',
  finalidade: 'ATUALIZACAO',
  padrao: true,
  arquivado: false,
  versaoPublicada: 2,
  publicadoEm: '2026-11-18T14:00:00-03:00',
  alteradoDesdePublicacao: false,
  rascunhoAlteradoEm: '2026-11-18T14:00:00-03:00',
  uso: { alunos: 9, pastas: 12, envios: 34 },
  versao: 2,
  rascunho: CONTEUDO_ATUALIZACAO_AURORA,
  versoes: [
    { numero: 1, publicadoEm: '2026-09-10T10:00:00-03:00' },
    { numero: 2, publicadoEm: '2026-11-18T14:00:00-03:00' },
  ],
};
