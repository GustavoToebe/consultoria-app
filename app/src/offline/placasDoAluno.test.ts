import { aposEnvio, corpoDoPendente, definirNoAparelho, fundirDoServidor, lerPlacasSalvas, placasDoExercicio, SEM_PLACAS } from './placasDoAluno';

const T0 = new Date('2026-12-01T10:00:00.000Z');
const depois = (ms: number) => new Date(T0.getTime() + ms);

describe('placas por exercício (D5)', () => {
  it('sem preferência ou sem exercício: em kg, peso não informado', () => {
    expect(placasDoExercicio({}, 'x1')).toEqual({ emPlacas: false, pesoDaPlacaKg: null });
    expect(placasDoExercicio({ x1: { emPlacas: true, pesoDaPlacaKg: 7.5, alteradoEm: T0.toISOString() } }, null)).toEqual({ emPlacas: false, pesoDaPlacaKg: null });
  });

  it('mudança do aluno entra na hora e na fila; parciais do mesmo exercício se juntam campo a campo', () => {
    const a = definirNoAparelho(SEM_PLACAS, 'x1', { emPlacas: true }, T0);
    expect(placasDoExercicio(a.porExercicio, 'x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: null });
    const b = definirNoAparelho(a, 'x1', { pesoDaPlacaKg: 7.5 }, depois(1000));
    expect(placasDoExercicio(b.porExercicio, 'x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 7.5 });
    expect(b.pendentes).toEqual([{ exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 7.5, alteradoEm: depois(1000).toISOString() }]);
    expect(corpoDoPendente(b.pendentes[0])).toEqual({ emPlacas: true, pesoDaPlacaKg: 7.5, alteradoNoAparelhoEm: depois(1000).toISOString() });
    // Só o peso: o corpo não leva `emPlacas` (ausente mantém no servidor).
    expect(corpoDoPendente(definirNoAparelho(SEM_PLACAS, 'x2', { pesoDaPlacaKg: 5 }, T0).pendentes[0])).toEqual({ pesoDaPlacaKg: 5, alteradoNoAparelhoEm: T0.toISOString() });
    expect(definirNoAparelho(a, 'x1', {}, T0)).toBe(a);
  });

  it('o alteradoEm novo é sempre depois do último visto (relógio atrasado)', () => {
    const doServidor = fundirDoServidor(SEM_PLACAS, [{ exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 5, alteradoEm: depois(60_000).toISOString() }]);
    const r = definirNoAparelho(doServidor, 'x1', { emPlacas: false }, T0);
    expect(Date.parse(r.porExercicio.x1.alteradoEm)).toBeGreaterThan(depois(60_000).getTime());
  });

  it('servidor: o mais novo vence; empate ou mais antigo fica o do aparelho; nada mudou devolve o mesmo objeto', () => {
    const local = definirNoAparelho(SEM_PLACAS, 'x1', { emPlacas: true, pesoDaPlacaKg: 10 }, depois(5000));
    const antigo = fundirDoServidor(local, [{ exercicioId: 'x1', emPlacas: false, pesoDaPlacaKg: null, alteradoEm: T0.toISOString() }]);
    expect(antigo).toBe(local);
    const novo = fundirDoServidor(local, [
      { exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 12.5, alteradoEm: depois(9000).toISOString() },
      { exercicioId: 'x2', emPlacas: true, pesoDaPlacaKg: null, alteradoEm: T0.toISOString() },
    ]);
    expect(placasDoExercicio(novo.porExercicio, 'x1').pesoDaPlacaKg).toBe(12.5);
    expect(placasDoExercicio(novo.porExercicio, 'x2').emPlacas).toBe(true);
    // A fila não muda: o pendente vai e o servidor o ignora por ser mais antigo.
    expect(novo.pendentes).toBe(local.pendentes);
  });

  it('depois do envio: sai da fila só se não mudou durante o PUT; a resposta entra pelo mais novo; recusa definitiva tira sem resposta', () => {
    const a = definirNoAparelho(SEM_PLACAS, 'x1', { emPlacas: true }, T0);
    const enviado = a.pendentes[0];
    const aceito = aposEnvio(a, enviado, { exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: null, alteradoEm: enviado.alteradoEm });
    expect(aceito.pendentes).toEqual([]);
    expect(aceito.porExercicio).toEqual(a.porExercicio);
    // Mudou no meio do envio: o pendente novo fica para a próxima volta.
    const mudou = definirNoAparelho(a, 'x1', { pesoDaPlacaKg: 6 }, depois(10));
    expect(aposEnvio(mudou, enviado, null).pendentes).toEqual(mudou.pendentes);
    // Recusa definitiva (422/404): sai sem resposta e o estado do aparelho fica.
    const recusado = aposEnvio(a, enviado, null);
    expect(recusado.pendentes).toEqual([]);
    expect(placasDoExercicio(recusado.porExercicio, 'x1').emPlacas).toBe(true);
    // Servidor tinha algo mais novo (o treinador mudou o peso): devolve o gravado e ele vence.
    const ignorado = aposEnvio(a, enviado, { exercicioId: 'x1', emPlacas: false, pesoDaPlacaKg: 8, alteradoEm: depois(60_000).toISOString() });
    expect(placasDoExercicio(ignorado.porExercicio, 'x1')).toEqual({ emPlacas: false, pesoDaPlacaKg: 8 });
  });

  it('PUT parcial: a resposta com o mesmo alteradoEm traz o campo que não foi enviado; se mexeu durante o PUT, vale o local', () => {
    // Aparelho com peso 5; o servidor tinha peso 10 (outro aparelho); o aluno liga as placas e o PUT leva só `emPlacas`.
    const base = fundirDoServidor(SEM_PLACAS, [{ exercicioId: 'x1', emPlacas: false, pesoDaPlacaKg: 5, alteradoEm: T0.toISOString() }]);
    const ligou = definirNoAparelho(base, 'x1', { emPlacas: true }, depois(1000));
    const enviado = ligou.pendentes[0];
    expect(corpoDoPendente(enviado)).toEqual({ emPlacas: true, alteradoNoAparelhoEm: enviado.alteradoEm });
    const doServidor = { exercicioId: 'x1', emPlacas: true, pesoDaPlacaKg: 10, alteradoEm: enviado.alteradoEm };
    const depoisDoPut = aposEnvio(ligou, enviado, doServidor);
    expect(placasDoExercicio(depoisDoPut.porExercicio, 'x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 10 });
    expect(depoisDoPut.pendentes).toEqual([]);
    // Mexeu no peso durante o PUT: o pendente novo fica e o valor do aparelho vale.
    const mexeu = definirNoAparelho(ligou, 'x1', { pesoDaPlacaKg: 7.5 }, depois(1010));
    const r = aposEnvio(mexeu, enviado, doServidor);
    expect(placasDoExercicio(r.porExercicio, 'x1')).toEqual({ emPlacas: true, pesoDaPlacaKg: 7.5 });
    expect(r.pendentes).toEqual(mexeu.pendentes);
  });

  it('lê o documento guardado; nada ou ilegível vira vazio', () => {
    expect(lerPlacasSalvas(null)).toBe(SEM_PLACAS);
    expect(lerPlacasSalvas('lixo')).toBe(SEM_PLACAS);
    expect(lerPlacasSalvas({ porExercicio: null, pendentes: 'x' })).toEqual(SEM_PLACAS);
    const salvas = definirNoAparelho(SEM_PLACAS, 'x1', { emPlacas: true }, T0);
    expect(lerPlacasSalvas(JSON.parse(JSON.stringify(salvas)))).toEqual(salvas);
  });
});
