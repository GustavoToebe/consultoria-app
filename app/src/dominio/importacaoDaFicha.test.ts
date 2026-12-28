import type { GrupoImportavel } from '../servicos/importacaoAssistida';
import {
  comPartes,
  linhaDaAvaliacao,
  linhasEmVolta,
  mapeamentoParaGravar,
  partesIniciais,
  restaurarRevisao,
  revisaoParaSalvar,
  sinaisDoGrupo,
  sugestaoDeLigacao,
  gruposQueGanharamPagina,
} from './importacaoDaFicha';

const grupo = (extra: Partial<GrupoImportavel> = {}): GrupoImportavel => ({
  id: 'g1',
  identificadorOrigem: 'g1',
  nomeDetectado: 'Aluno Exemplo',
  destino: 'CRIAR_ALUNO',
  arquivosOrigem: [],
  pesos: [{ data: '2026-03-02', kg: 80 }],
  pendenciasIds: [],
  estado: 'PRONTO',
  ...extra,
});

const treino = {
  sessoes: [
    {
      exercicios: [
        { uid: 'a', nome: 'Supino Exemplo', series: [{ repsMin: null }] },
        { uid: 'b', nome: 'Remada Exemplo', exercicioId: 'x', series: [{ repsMin: 10 }, { amrap: true }] },
        { uid: 'c', nome: 'Prancha Exemplo', series: [] },
      ],
    },
  ],
};

test('o que trazer recorta o grupo sem perder o cadastro nem a anamnese', () => {
  expect(partesIniciais(undefined)).toEqual(['TREINO', 'DIETA', 'AVALIACOES']);
  expect(partesIniciais('avaliacoes')).toEqual(['AVALIACOES']);
  const g = comPartes(grupo({ treino, anamnese: [{ pergunta: 'Fuma?', resposta: 'Não' }] }), partesIniciais('treinos'));
  expect([g.pesos, g.treino, g.anamnese?.length]).toEqual([[], treino, 1]);
});

test('aponta exercício sem correspondência, sem série e série sem repetições, sem completar', () => {
  const duvida = { id: 'd', tipo: 'EXERCICIO_NAO_RECONHECIDO' as const, termoOriginal: 'Supino Exemplo', trechoOriginal: '', arquivoOrigem: '', ocorrencias: 1, ocorrenciaIds: ['a'], sugestoes: [], resolvida: false };
  expect(sinaisDoGrupo(grupo({ treino }), [duvida])).toEqual([
    'Sem correspondência na biblioteca: Supino Exemplo.',
    'Sem séries no documento: Prancha Exemplo.',
    'Série sem repetições no documento: Supino Exemplo.',
  ]);
  const ligada = { decisaoId: '1', duvidaId: 'd', ocorrenciaIds: ['a'], tipo: 'EXERCICIO', valorExtraido: '', valorAplicado: '', referenciaId: 'e', ativa: true };
  expect(sinaisDoGrupo(grupo({ treino }), [duvida], [ligada])[0]).toBe('Sem séries no documento: Prancha Exemplo.');
});

test('avaliação só mostra o que foi lido', () => {
  expect(linhaDaAvaliacao({ data: '2026-03-02', medidas: { cintura: 80.5 } })).toBe('02/03/2026: Cintura 80,5 cm');
  expect(linhaDaAvaliacao({ data: null, medidas: {} })).toBe('sem data: —');
});

test('origem mostra as linhas em volta do trecho', () => {
  expect(linhasEmVolta('um\ndois\nTrês\nquatro\ncinco', 'tres', 1)).toEqual({ linhas: ['dois', 'Três', 'quatro'], marcada: 1 });
  expect(linhasEmVolta('um\ndois', 'nada', 1).marcada).toBe(-1);
});

test('a anamnese só vai com questionário, ligação e conferência', () => {
  const perguntas = [{ id: 'p1', rotulo: 'Você fuma?', tipo: 'SIM_NAO' }];
  const ligacao = sugestaoDeLigacao(['voce fuma', 'Sono'], perguntas);
  expect(ligacao).toEqual({ 'voce fuma': 'p1' });
  expect(mapeamentoParaGravar('q', ligacao, ['voce fuma', 'Sono'], false)).toBeNull();
  expect(mapeamentoParaGravar(null, ligacao, ['voce fuma'], true)).toBeNull();
  expect(mapeamentoParaGravar('q', ligacao, ['voce fuma', 'Sono'], true)).toEqual({ questionarioId: 'q', perguntas: { 'voce fuma': 'p1' } });
});

test('a revisão volta só com os grupos que ainda existem', () => {
  const salva = revisaoParaSalvar(new Set(['g1', 'sumiu']), new Set(['sumiu']), ['TREINO'], null);
  const voltou = restaurarRevisao(salva, [grupo()]);
  expect([[...voltou.conferidos], [...(voltou.selecionados ?? [])], voltou.partes]).toEqual([['g1'], [], ['TREINO']]);
  expect(restaurarRevisao(null, [grupo()]).selecionados).toBeNull();
});

test('quem ganhou página volta a ser conferido; grupo novo e o que só perdeu página não', () => {
  const g = (id: string, n: number) => ({ id, paginas: Array(n).fill({ arquivoId: 'a' }) }) as unknown as GrupoImportavel;
  expect(gruposQueGanharamPagina([g('1', 1), g('2', 2)], [g('1', 2), g('2', 1), g('3', 1)])).toEqual(['1']);
});
