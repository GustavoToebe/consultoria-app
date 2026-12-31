import type { DiaDeTreino, SerieFeita } from '../api/tipos';
import { datasComRecorde, exerciciosDaEvolucao, forcaDaMarca, naPosicao, ordenarExercicios, tendenciaEntre, tendenciaFalada, textoDaMarca, textoDaTendencia } from './tendenciaDoExercicio';

let n = 0;
const serie = (carga: number | null, repeticoes: number | null, extra: Partial<SerieFeita> = {}): SerieFeita => ({
  id: `s${n++}`, serieUid: 's', tipo: 'WORKING', papel: 'TRABALHO', trabalho: true, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null, ...extra,
});
const dia = (data: string, nome: string, ...series: SerieFeita[]): DiaDeTreino => ({
  data, sessoes: [{ sessaoUid: 'a', sessao: 'A', planoVersaoId: 'v', exercicios: [{ exercicioUid: nome, exercicioId: nome, nome, grupoMuscular: 'Pernas', series }] }],
});
const um = (...dias: DiaDeTreino[]) => exerciciosDaEvolucao(dias)[0];
const texto = (e: ReturnType<typeof um>) => e.tendencia && textoDaTendencia(e.tendencia, 'kg');

describe('tendência do exercício', () => {
  it('mesma carga com menos repetições é queda (35 × 20 → 35 × 12)', () => {
    const e = um(dia('2026-12-09', 'Leg', serie(35, 20)), dia('2026-12-21', 'Leg', serie(35, 12)));
    expect(e.tendencia?.direcao).toBe('CAIU');
    expect(texto(e)).toBe('▼ −8 reps');
    expect(tendenciaFalada(e.tendencia!, 'kg')).toBe('caiu 8 reps');
    expect(textoDaMarca(e.registros[1].melhor, 'kg')).toBe('35 kg × 12');
  });

  it('carga maior com repetições parecidas sobe em kg; igual em tudo é estável', () => {
    expect(texto(um(dia('2026-12-01', 'Leg', serie(35, 12)), dia('2026-12-08', 'Leg', serie(40, 11))))).toBe('▲ +5 kg');
    expect(texto(um(dia('2026-12-01', 'Leg', serie(35, 12)), dia('2026-12-08', 'Leg', serie(35, 12))))).toBe('▬ estável');
    expect(texto(um(dia('2026-12-01', 'Leg', serie(35, 12)), dia('2026-12-08', 'Leg', serie(35, 13))))).toBe('▲ +1 rep');
  });

  it('carga menor com muito mais repetições sobe pelas repetições; carga maior com muito menos cai', () => {
    expect(texto(um(dia('2026-12-01', 'Leg', serie(40, 6)), dia('2026-12-08', 'Leg', serie(37.5, 12))))).toBe('▲ +6 reps');
    expect(texto(um(dia('2026-12-01', 'Leg', serie(40, 15)), dia('2026-12-08', 'Leg', serie(42.5, 8))))).toBe('▼ −7 reps');
  });

  it('até 2% entre cargas diferentes é estável', () => {
    // 40 × 10 = 53,3 e 41 × 9 = 53,3 na estimativa.
    expect(texto(um(dia('2026-12-01', 'Leg', serie(40, 10)), dia('2026-12-08', 'Leg', serie(41, 9))))).toBe('▬ estável');
  });

  it('um dia só não tem tendência; 30 dias comparam as pontas', () => {
    expect(um(dia('2026-12-01', 'Leg', serie(35, 12), serie(35, 10))).tendencia).toBeNull();
    const trinta = Array.from({ length: 30 }, (_, i) => dia(`2026-11-${String(i + 1).padStart(2, '0')}`, 'Leg', serie(30 + i, 10)));
    const e = um(...[...trinta].reverse());
    expect(e.registros).toHaveLength(30);
    expect(texto(e)).toBe('▲ +29 kg');
  });

  it('a melhor série do dia é a de maior estimativa, não a última nem a mais pesada', () => {
    const e = um(dia('2026-12-01', 'Leg', serie(35, 20), serie(40, 5), serie(20, 12)));
    expect(e.registros[0].melhor).toEqual({ carga: 35, repeticoes: 20 });
    expect(e.registros[0].volume).toBe(35 * 20 + 40 * 5 + 20 * 12);
  });

  it('peso do corpo: só repetições, sem volume nem carga', () => {
    const e = um(dia('2026-12-01', 'Barra', serie(null, 8, { unidade: 'nenhuma' })), dia('2026-12-08', 'Barra', serie(null, 10, { unidade: 'nenhuma' })));
    expect(texto(e)).toBe('▲ +2 reps');
    expect(textoDaMarca(e.registros[1].melhor, 'kg')).toBe('10 reps');
    expect(e.registros[1].volume).toBeNull();
  });

  it('do peso do corpo para a carga: compara só os dias com carga', () => {
    const pc = dia('2026-12-01', 'Barra', serie(null, 10));
    expect(um(pc, dia('2026-12-08', 'Barra', serie(10, 8))).tendencia).toBeNull();
    expect(texto(um(pc, dia('2026-12-08', 'Barra', serie(10, 8)), dia('2026-12-15', 'Barra', serie(15, 8))))).toBe('▲ +5 kg');
    expect(tendenciaEntre({ carga: null, repeticoes: 10 }, { carga: 10, repeticoes: 8 })).toBeNull();
  });

  it('placas: conta em placas com o mesmo peso de placa; com outro peso, em kg', () => {
    const p = (placas: number, peso: number) => serie(placas * peso, 12, { placas, pesoDaPlacaKg: peso });
    const e = um(dia('2026-12-01', 'Leg', p(6, 5)), dia('2026-12-08', 'Leg', p(8, 5)));
    expect(texto(e)).toBe('▲ +2 placas');
    expect(textoDaMarca(e.registros[1].melhor, 'kg')).toBe('8 placas × 12');
    expect(texto(um(dia('2026-12-01', 'Leg', p(6, 5)), dia('2026-12-08', 'Leg', p(7, 5))))).toBe('▲ +1 placa');
    expect(texto(um(dia('2026-12-01', 'Leg', p(6, 5)), dia('2026-12-08', 'Leg', p(6, 7.5))))).toBe('▲ +15 kg');
  });

  it('repetições não informadas: compara a carga', () => {
    const e = um(dia('2026-12-01', 'Leg', serie(35, null)), dia('2026-12-08', 'Leg', serie(40, 8)));
    expect(texto(e)).toBe('▲ +5 kg');
    expect(textoDaMarca(e.registros[0].melhor, 'kg')).toBe('35 kg');
  });

  it('em libras, a diferença é a dos números que aparecem', () => {
    const e = um(dia('2026-12-01', 'Leg', serie(20.41, 10)), dia('2026-12-08', 'Leg', serie(22.68, 10)));
    expect(textoDaTendencia(e.tendencia!, 'lb')).toBe('▲ +5 lb');
  });

  it('ignora aquecimento, série não feita e sem número; etapas entram uma a uma; exercício livre aparece', () => {
    const e = exerciciosDaEvolucao([
      dia('2026-12-01', 'Aquecido', serie(100, 5, { trabalho: false, papel: 'AQUECIMENTO' })),
      dia('2026-12-01', 'Não feito', serie(100, 5, { concluida: false })),
      dia('2026-12-01', 'Esteira', serie(null, null)),
      dia('2026-12-01', 'Cluster', serie(50, 14, { etapas: [{ posicao: 1, carga: 50, repeticoes: 6, situacao: 'FEITA' }, { posicao: 2, carga: 50, repeticoes: 4, situacao: 'FEITA' }] })),
      { data: '2026-12-01', sessoes: [{ sessaoUid: 'a', sessao: 'A', planoVersaoId: 'v', exercicios: [{ exercicioUid: 'x', exercicioId: null, nome: 'Livre', series: [serie(10, 10)] }] }] },
    ]);
    expect(e.map((x) => [x.nome, x.registros[0].melhor.repeticoes, x.grupo])).toEqual([['Cluster', 6, 'Pernas'], ['Livre', 10, 'Sem grupo']]);
  });

  it('ordena por recentes, por quem mais evoluiu e por quem caiu; sem tendência no fim', () => {
    const lista = exerciciosDaEvolucao([
      dia('2026-12-01', 'Sobe', serie(40, 10)), dia('2026-12-05', 'Sobe', serie(50, 10)),
      dia('2026-12-01', 'Sobe pouco', serie(40, 10)), dia('2026-12-06', 'Sobe pouco', serie(42.5, 10)),
      dia('2026-12-01', 'Cai', serie(40, 10)), dia('2026-12-04', 'Cai', serie(30, 10)),
      dia('2026-12-20', 'Novo', serie(40, 10)),
    ]);
    const nomes = (o: Parameters<typeof ordenarExercicios>[1]) => ordenarExercicios(lista, o).map((e) => e.nome);
    expect(nomes('RECENTES')).toEqual(['Novo', 'Sobe pouco', 'Sobe', 'Cai']);
    expect(nomes('EVOLUIRAM')).toEqual(['Sobe', 'Sobe pouco', 'Cai', 'Novo']);
    expect(nomes('CAIRAM')).toEqual(['Cai', 'Sobe pouco', 'Sobe', 'Novo']);
  });

  it('recordes pela regra do app: o primeiro dia não conta, empate não conta', () => {
    const e = um(
      dia('2026-12-01', 'Leg', serie(35, 12)), dia('2026-12-02', 'Leg', serie(35, 12)), dia('2026-12-03', 'Leg', serie(40, 12)),
      dia('2026-12-04', 'Leg', serie(35, 13)), dia('2026-12-05', 'Leg', serie(35, 10)),
    );
    expect([...datasComRecorde(e.registros)]).toEqual(['2026-12-03', '2026-12-04']);
  });

  it('posições da alavanca não se misturam: tendência, melhor série, volume e recordes são de uma por vez', () => {
    const na = (id: string, rotulo = id) => ({ montagem: { aparelhoId: 'a', apelido: 'Cadeira', ajustes: [], esquerdo: [], direito: [], perfil: { id, rotulo } } });
    const e = um(
      dia('2026-12-01', 'Leg', serie(80, 10, na('p3', '3')), serie(50, 10, na('p5', '5'))),
      dia('2026-12-08', 'Leg', serie(90, 10, na('p3', '3')), serie(55, 10, na('p5', 'Alongado'))),
      dia('2026-12-10', 'Leg', serie(100, 10)),
      dia('2026-12-15', 'Leg', serie(60, 10, na('p5', 'Alongado'))),
    );
    expect(e.posicoes.map((p) => [p.valor, p.rotulo, p.registros.length])).toEqual([
      ['a|p5', 'Cadeira · Perfil Alongado', 3], ['', 'Sem posição informada', 1], ['a|p3', 'Cadeira · Perfil 3', 2],
    ]);
    // A lista usa a mais recente: 50 → 60, sem ver os 80 e 90 da outra.
    expect(texto(e)).toBe('▲ +10 kg');
    expect(e.registros.map((r) => [r.melhor.carga, r.volume])).toEqual([[50, 500], [55, 550], [60, 600]]);
    expect(texto(naPosicao(e, 'a|p3'))).toBe('▲ +10 kg');
    expect(naPosicao(e, 'a|p3').registros.map((r) => r.melhor.carga)).toEqual([80, 90]);
    expect(naPosicao(e, '').tendencia).toBeNull();
    expect(naPosicao(e, 'sumiu').registros).toBe(e.registros);
    // Os 100 kg sem posição e a primeira vez de cada posição não são recorde.
    expect(e.posicoes.map((p) => [...datasComRecorde(p.registros)])).toEqual([['2026-12-08', '2026-12-15'], [], ['2026-12-08']]);
  });

  it('sem permissão para o nome (só o id da posição), separa igual e numera', () => {
    const e = um(
      dia('2026-12-01', 'Leg', serie(80, 10, { montagem: null, perfilId: 'p3' })), dia('2026-12-02', 'Leg', serie(50, 10, { montagem: null, perfilId: 'p5' })),
      dia('2026-12-08', 'Leg', serie(100, 10, { montagem: null, perfilId: null })), dia('2026-12-15', 'Leg', serie(55, 10, { montagem: null, perfilId: 'p5' })),
    );
    expect(e.posicoes.map((p) => p.rotulo)).toEqual(['Posição 1', 'Sem posição informada', 'Posição 3']);
    expect(texto(e)).toBe('▲ +5 kg');
  });

  it('a estimativa é a de Epley', () => {
    expect(forcaDaMarca({ carga: 60, repeticoes: 10 })).toBeCloseTo(80);
  });
});
