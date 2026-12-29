import type { Exercicio } from '../api/tipos';
import { conferirTreino, ligarExercicio, seriesDoTexto, sessoesConferidas, treinoDoArquivoLido, treinoDoTexto, trocarSeries } from './conferirTreino';
import { lerTreinoDeTexto, procuradorDeExercicio } from './importarTreinoDeTexto';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';

jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const exercicio = (id: string, nome: string, modalidade = 'LIVRE') => ({ id, nome, grupoMuscular: 'Peito', videoUrl: null, modalidade }) as unknown as Exercicio;
const BIBLIOTECA = [exercicio('ex-supino', 'Supino reto'), exercicio('ex-esteira', 'Esteira', 'CARDIO')];
const ler = (texto: string, unica = false) => treinoDoTexto(lerTreinoDeTexto(texto, CONFIGURACAO_PADRAO, BIBLIOTECA), unica);
const TEXTO = 'Treino A\nSupino reto\n3x8 a 10 - WS\nRemada fictícia\nTreino B\nRemada fictícia\n3x8';

it('marca o que está fora da biblioteca e o que ficou sem séries', () => {
  const [a, b] = conferirTreino(ler(TEXTO), CONFIGURACAO_PADRAO);
  expect(a.titulo).toBe('Treino A');
  expect(a.itens.map((i) => [i.nome, i.vinculado, i.duvidas])).toEqual([['Supino reto', true, []], ['Remada fictícia', false, ['Fora da biblioteca', 'Sem séries']]]);
  expect(b.itens[0].duvidas).toEqual(['Fora da biblioteca']);
});

it('cada exercício conjugado diz a combinação no detalhe; o sozinho não', () => {
  const lido = ler('Treino A\nSupino reto\n3x8\nRemada fictícia\n3x8\nCrucifixo fictício\n3x8');
  const [s] = lido.sessoes;
  const comGrupo = { ...lido, sessoes: [{ ...s, grupos: [{ uid: 'g', tecnica: 'SUPERSET' as const }] as typeof s.grupos,
    exercicios: s.exercicios.map((e, i) => (i < 2 ? { ...e, grupoUid: 'g' } : e)) }] };
  expect(conferirTreino(comGrupo, CONFIGURACAO_PADRAO)[0].itens.map((i) => i.detalhe?.startsWith('Superset · '))).toEqual([true, true, false]);
  const semPar = { ...comGrupo, ignorados: [s.exercicios[1].uid] };
  expect(conferirTreino(semPar, CONFIGURACAO_PADRAO)[0].itens[0].detalhe).not.toContain('Superset');
});

it('ligar vale para todas as ocorrências do mesmo nome', () => {
  const lido = ler(TEXTO);
  const novo = ligarExercicio(lido, lido.sessoes[0].exercicios[1].uid, exercicio('ex-remada', 'Remada curvada'));
  expect(novo.sessoes.flatMap((s) => s.exercicios.map((e) => e.exercicioId))).toEqual(['ex-supino', 'ex-remada', 'ex-remada']);
  expect(novo.sessoes[1].exercicios[0]).toMatchObject({ nome: 'Remada curvada' });
  expect(novo.sessoes[1].exercicios[0].series).toHaveLength(3);
});

it('séries digitadas são lidas como no texto; o que não se entende não vira série', () => {
  expect(seriesDoTexto('3x8 a 10 - WS', CONFIGURACAO_PADRAO, false)).toHaveLength(3);
  expect(seriesDoTexto('20 min', CONFIGURACAO_PADRAO, true)?.[0].cardio).toMatchObject({ duracaoMin: 20 });
  expect(seriesDoTexto('três de oito', CONFIGURACAO_PADRAO, false)).toBeNull();
  expect(seriesDoTexto('  ', CONFIGURACAO_PADRAO, false)).toBeNull();
  const lido = ler(TEXTO);
  const uid = lido.sessoes[0].exercicios[1].uid;
  expect(trocarSeries(lido, uid, seriesDoTexto('2x5', CONFIGURACAO_PADRAO, false)!).sessoes[0].exercicios[1].series).toHaveLength(2);
});

it('dia de treino fica só com a primeira sessão e diz isso', () => {
  const lido = ler(TEXTO, true);
  expect(lido.sessoes).toHaveLength(1);
  expect(lido.avisos[0]).toContain('a outra sessão ficou de fora');
});

it('ignorados saem; sessão vazia e grupo de um exercício só também', () => {
  const lido = ler(TEXTO);
  const [a, b] = lido.sessoes;
  a.grupos = [{ uid: 'g', tipo: 'BI_SET' } as never];
  a.exercicios.forEach((e) => { e.grupoUid = 'g'; });
  const pronto = sessoesConferidas({ ...lido, ignorados: [a.exercicios[1].uid, b.exercicios[0].uid] });
  expect(pronto).toHaveLength(1);
  expect(pronto[0].grupos).toEqual([]);
  expect(pronto[0].exercicios.map((e) => [e.nome, e.grupoUid])).toEqual([['Supino reto', null]]);
  expect(sessoesConferidas(lido)).toEqual(lido.sessoes);
});

it('do arquivo: o que a API não ligou tenta o nome na biblioteca', () => {
  const lidas = lerTreinoDeTexto('Supino reto\n3x8', CONFIGURACAO_PADRAO, []).sessoes;
  const lido = treinoDoArquivoLido(lidas, ['aviso'], false, procuradorDeExercicio(BIBLIOTECA));
  expect(lido.sessoes[0].exercicios[0].exercicioId).toBe('ex-supino');
  expect(lido.avisos).toEqual(['aviso']);
});
