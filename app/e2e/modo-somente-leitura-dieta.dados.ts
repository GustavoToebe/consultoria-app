import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, Refeicao } from '../src/api/tipos';

/** Dados fictícios da visualização da dieta (Frente 4, passo 4): o spec `modo-somente-leitura-dieta` e as capturas. */

export const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000f4';
export const PLANO_ID = 'p0000000-0000-4000-8000-0000000000f4';
export const MODELO_DIETA = 'r0000000-0000-4000-8000-0000000000f4';
export const MODELO_REFEICAO = 'r0000000-0000-4000-8000-0000000000f5';

const item = (uid: string, nome: string, quantidade: number | null, valores: [number, number, number, number] | null, observacao: string | null = null): ItemDieta => ({
  uid, alimentoId: valores ? `alimento-${uid}` : null, nome, quantidade, unidade: 'g', manual: !valores, observacao,
  kcal: valores?.[0] ?? null, proteina: valores?.[1] ?? null, carboidrato: valores?.[2] ?? null, gordura: valores?.[3] ?? null, fibra: valores ? 1.5 : null,
});
export const CAFE: Refeicao = {
  uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: 'Observação fictícia do café.', modoDePreparo: 'Bater tudo no liquidificador.\nServir gelado.',
  opcoes: [
    { uid: 'cafe-a', rotulo: 'A', itens: [item('pao', 'Pão fictício', 50, [133, 4.2, 24.8, 1.6]), item('ovo', 'Ovo fictício', 100, [146, 13.3, 0.6, 9.5], 'Mexido, sem óleo.')] },
    { uid: 'cafe-b', rotulo: 'B', itens: [item('aveia', 'Aveia fictícia', 40, [158, 5.6, 26.6, 3.4])] },
  ],
};
export const ALMOCO: Refeicao = {
  uid: 'almoco', nome: 'Almoço', horario: '12:30', observacao: null, modoDePreparo: null,
  opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [item('arroz', 'Arroz fictício', 150, [192, 3.8, 42, 0.3]), item('tempero', 'Tempero fictício', null, null)] }],
};
export const DIETA: ConteudoDieta = {
  objetivo: 'Objetivo fictício', dataInicio: null, profissional: 'Profissional fictício', aguaLitros: 3,
  refeicoes: [CAFE, ALMOCO], variacoes: [],
  orientacoes: [{ titulo: 'Hidratação', texto: 'Texto fictício de orientação.' }],
  observacoes: 'Observação geral fictícia.',
  suplementacao: [{ uid: 's1', nome: 'Creatina fictícia', dose: '5 g', horario: 'Pós-treino', observacao: '', link: 'https://exemplo.invalid/creatina', cupom: 'FICTICIO10' }],
  ergogenicos: null,
};
export const ERGOGENICOS: NonNullable<ConteudoDieta['ergogenicos']> = [
  { uid: 'e1', nome: 'Medicação fictícia', principioAtivo: 'Princípio fictício', concentracao: '10 mg', dose: '1 comprimido', horario: 'Manhã', observacao: '', prescricao: 'Prescrição fictícia' },
];
export const POR_DIA: ConteudoDieta = {
  ...DIETA, refeicoes: [], variacoes: [
    { uid: 'v-treino', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: [CAFE] },
    { uid: 'v-descanso', rotulo: 'Descanso', dias: [2, 4, 6], refeicoes: [ALMOCO] },
  ],
};

export const detalhe = (rascunho: ConteudoDieta, versaoPublicada = 1): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-02', fim: '2026-11-29', ativo: true,
    versaoPublicada, publicadoEm: versaoPublicada ? '2026-11-01T12:00:00Z' : null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho,
  versoes: versaoPublicada ? [{ id: 'v0000000-0000-4000-8000-0000000000f4', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }] : [],
});

const receita = (id: string, tipo: 'PLANO_DIETA' | 'REFEICAO', nome: string, conteudo: ConteudoDieta): Receita =>
  ({ id, tipo, origem: 'CONSULTORIA', nome, descricao: 'Descrição fictícia do modelo.', conteudo, ordem: 1, pastaId: null, versao: 1 });
export const MODELOS: Record<string, Receita> = {
  [MODELO_DIETA]: receita(MODELO_DIETA, 'PLANO_DIETA', 'Dieta fictícia base', DIETA),
  [MODELO_REFEICAO]: receita(MODELO_REFEICAO, 'REFEICAO', 'Almoço fictício', { ...DIETA, refeicoes: [ALMOCO] }),
};
