import type { ExercicioPlano, Serie } from '../api/tipos';
import { tecnicaVazia } from './editorTreino';
import { carga, serie as serieDeTeste } from './exemplosDeTreino.apoioTeste';
import { seriesParaMarcarTodas } from './marcarTodas';
import type { ValoresDoRascunho } from './rascunhoDaSerie';

const ws = (uid: string, o: Partial<Serie> = {}): Serie => serieDeTeste(uid, { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: carga('CARGA_TRABALHO'), ...o });
const exercicio = (series: Serie[], o: Partial<ExercicioPlano> = {}) => ({ series, unidade: 'kg', modalidade: 'MAQUINA', ...o }) as ExercicioPlano;

type Registro = ValoresDoRascunho & { concluida: boolean };
const pedir = (series: Serie[], o: {
  registros?: Record<string, Registro>; rascunhos?: Record<string, ValoresDoRascunho>; guia?: (s: Serie) => boolean;
  emPlacas?: boolean; pesoDaPlacaKg?: number | null; exercicio?: Partial<ExercicioPlano>;
} = {}) => seriesParaMarcarTodas(exercicio(series, o.exercicio), {
  registroDe: (uid) => o.registros?.[uid], rascunhoDe: (uid) => o.rascunhos?.[uid] ?? null,
  guia: o.guia ?? (() => false), emPlacas: !!o.emPlacas, pesoDaPlacaKg: o.pesoDaPlacaKg ?? null,
});
const valores = (r: ReturnType<typeof seriesParaMarcarTodas>) => r.map((x) => [x.serieUid, x.dados.carga, x.dados.repeticoes, x.dados.concluida]);

describe('Marcar todas', () => {
  it('sem nada digitado marca sem carga nem repetição: a sugestão nunca entra', () => {
    expect(valores(pedir([ws('a'), ws('b')]))).toEqual([['a', null, null, true], ['b', null, null, true]]);
  });

  it('grava só o que o aluno digitou, do rascunho ou do registro desmarcado', () => {
    expect(valores(pedir([ws('a'), ws('b'), ws('c')], {
      rascunhos: { a: { carga: 40, repeticoes: null }, c: { carga: null, repeticoes: 8 } },
      registros: { b: { carga: 42, repeticoes: 6, concluida: false } },
    }))).toEqual([['a', 40, null, true], ['b', 42, 6, true], ['c', null, 8, true]]);
  });

  it('não toca na feita, na guia, na série com etapas, no cardio nem na de número inválido', () => {
    const series = [
      ws('feita'), ws('guia', { tipo: 'WARM_UP' }),
      ws('etapas', { tecnica: { ...tecnicaVazia('CLUSTER'), blocos: [4, 4], pausaSegundos: 20 } }),
      ws('cardio', { cardio: { duracaoMin: 10 } }), ws('invalida'), ws('acima'), ws('livre'),
    ];
    expect(pedir(series, {
      registros: { feita: { carga: 40, repeticoes: 8, concluida: true } },
      rascunhos: { invalida: { carga: 40, repeticoes: 8, invalido: true }, acima: { carga: 2500, repeticoes: 8 } },
      guia: (s) => s.tipo === 'WARM_UP',
    }).map((x) => x.serieUid)).toEqual(['livre']);
    expect(pedir([ws('a')], { exercicio: { modalidade: 'CARDIO' } })).toEqual([]);
  });

  it('exercício sem campo de peso leva só as repetições digitadas', () => {
    expect(valores(pedir([ws('a')], { exercicio: { unidade: 'nenhuma' }, rascunhos: { a: { carga: 5, repeticoes: 12 } } }))).toEqual([['a', null, 12, true]]);
  });

  it('em placas grava a conta das placas digitadas; sem placas, nada de peso', () => {
    const r = pedir([ws('a'), ws('b')], { emPlacas: true, pesoDaPlacaKg: 5, rascunhos: { a: { carga: 30, placas: 6, repeticoes: 8 } } });
    expect(r.map((x) => x.dados)).toMatchObject([
      { carga: 30, placas: 6, pesoDaPlacaKg: 5, repeticoes: 8 }, { carga: null, placas: null, pesoDaPlacaKg: null, repeticoes: null },
    ]);
  });
});
