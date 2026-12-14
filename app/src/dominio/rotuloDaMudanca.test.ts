import type { ConteudoTreino } from '../api/tipos';
import { acaoDoAtalho } from './atalhosDeDesfazer';
import { exercicio, serie, sessao } from './exemplosDeTreino.apoioTeste';
import { rotuloDaMudancaNoTreino, rotuloDasSeries } from './rotuloDaMudanca';

const treino = (series = [serie('s1'), serie('s2')], nome = 'Supino'): ConteudoTreino => ({
  objetivo: null, orientacoes: null, sessoes: [sessao('a', [exercicio('e1', { nome, series }), exercicio('e2')])],
});

describe('rotuloDasSeries', () => {
  const a = [serie('s1'), serie('s2')];
  test('estrutura: somar, tirar, mover, substituir e trocar o tipo têm nome próprio e não juntam', () => {
    expect(rotuloDasSeries(a, [...a, serie('s3')])).toEqual({ rotulo: 'Série adicionada' });
    expect(rotuloDasSeries(a, [a[0]])).toEqual({ rotulo: 'Série removida' });
    expect(rotuloDasSeries(a, [a[1], a[0]])).toEqual({ rotulo: 'Série movida' });
    expect(rotuloDasSeries(a, [serie('x1'), serie('x2')])).toEqual({ rotulo: 'Séries substituídas' });
    expect(rotuloDasSeries(a, [{ ...a[0], tipo: 'FEEDER' }, a[1]])).toEqual({ rotulo: 'Tipo da série trocado' });
  });
  test('campo: "Série alterada" com chave (a digitação junta)', () => {
    expect(rotuloDasSeries(a, [{ ...a[0], repsMin: 8 }, a[1]], 'series:e1')).toEqual({ rotulo: 'Série alterada', chave: 'series:e1:campo' });
    expect(rotuloDasSeries(a, a)).toBeNull();
  });
});

describe('rotuloDaMudancaNoTreino', () => {
  test('acha a mudança no exercício certo', () => {
    const antes = treino();
    const s = antes.sessoes[0];
    const comSerie = { ...antes, sessoes: [{ ...s, exercicios: [{ ...s.exercicios[0], series: [...s.exercicios[0].series, serie('s3')] }, s.exercicios[1]] }] };
    expect(rotuloDaMudancaNoTreino(antes, comSerie)?.rotulo).toBe('Série adicionada');
    const nome = { ...antes, sessoes: [{ ...s, exercicios: [{ ...s.exercicios[0], nome: 'Supino reto' }, s.exercicios[1]] }] };
    expect(rotuloDaMudancaNoTreino(antes, nome)).toEqual({ rotulo: 'Exercício alterado', chave: 'exercicio:e1' });
    const trocado = { ...antes, sessoes: [{ ...s, exercicios: [{ ...s.exercicios[0], exercicioId: 'outro' }, s.exercicios[1]] }] };
    expect(rotuloDaMudancaNoTreino(antes, trocado)?.rotulo).toBe('Exercício trocado');
    const movido = { ...antes, sessoes: [{ ...s, exercicios: [s.exercicios[1], s.exercicios[0]] }] };
    expect(rotuloDaMudancaNoTreino(antes, movido)?.rotulo).toBe('Exercício movido');
    const semUm = { ...antes, sessoes: [{ ...s, exercicios: [s.exercicios[0]] }] };
    expect(rotuloDaMudancaNoTreino(antes, semUm)?.rotulo).toBe('Exercício removido');
    expect(rotuloDaMudancaNoTreino(antes, { ...antes, sessoes: [...antes.sessoes, sessao('b')] })?.rotulo).toBe('Sessão adicionada');
    expect(rotuloDaMudancaNoTreino(antes, antes)).toBeNull();
  });

  test('treino por semanas: semana adicionada e removida, e a série mudada na Semana 2 tem o nome dela', () => {
    const umaSo = treino();
    const semana2 = { sessoes: [sessao('b', [exercicio('e9', { series: [serie('s9')] })])] };
    const duas: ConteudoTreino = { ...umaSo, sessoes: [], semanas: [{ sessoes: umaSo.sessoes }, semana2] };
    expect(rotuloDaMudancaNoTreino(umaSo, duas)).toEqual({ rotulo: 'Semana adicionada' });
    expect(rotuloDaMudancaNoTreino(duas, umaSo)).toEqual({ rotulo: 'Semana removida' });
    const s = semana2.sessoes[0];
    const comSerie: ConteudoTreino = { ...duas, semanas: [duas.semanas![0], { sessoes: [{ ...s, exercicios: [{ ...s.exercicios[0], series: [...s.exercicios[0].series, serie('s10')] }] }] }] };
    expect(rotuloDaMudancaNoTreino(duas, comSerie)?.rotulo).toBe('Série adicionada');
  });
});

describe('acaoDoAtalho', () => {
  const t = (extra: Partial<Parameters<typeof acaoDoAtalho>[0]>) => acaoDoAtalho({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false, emCampo: false, ...extra });
  test('Ctrl/Cmd+Z desfaz; Ctrl+Shift+Z e Ctrl+Y refazem', () => {
    expect(t({})).toBe('desfazer');
    expect(t({ ctrlKey: false, metaKey: true })).toBe('desfazer');
    expect(t({ key: 'Z', shiftKey: true })).toBe('refazer');
    expect(t({ key: 'y' })).toBe('refazer');
  });
  test('dentro de campo de texto, sem Ctrl ou com Alt, o editor não age', () => {
    expect(t({ emCampo: true })).toBeNull();
    expect(t({ ctrlKey: false })).toBeNull();
    expect(t({ altKey: true })).toBeNull();
    expect(t({ key: 'x' })).toBeNull();
  });
});
