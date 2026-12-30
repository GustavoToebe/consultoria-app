import type { Serie } from '../api/tipos';
import { calcularCargasDoExercicio, calcularProgressaoDeTrabalho } from './cargas';
import { cargasPossiveis, type Academia } from './cargasPossiveis';
import { carga, exercicio as exercicioDeTeste, serie as serieDeTeste } from './exemplosDeTreino.apoioTeste';

const serie = (uid: string, tipo: string | null, extra: Partial<Serie>): Serie => serieDeTeste(uid, { tipo, repsMin: 3, repsMax: 6, carga: null, ...extra });
const ws = (uid: string) => serie(uid, 'WORKING', { carga: carga('CARGA_TRABALHO') });
const backOff = (uid: string, p: number) => serie(uid, 'BACK_OFF', { carga: carga('PERCENTUAL_WS', p) });
const fixa = (uid: string, kg: number) => serie(uid, 'WORKING', { carga: { ...carga('CARGA_FIXA'), valorKg: kg } });
const exercicio = (series: Serie[]) => exercicioDeTeste('e', { exercicioId: 'x', nome: 'Supino', modalidade: 'BARRA', series });

// 20/10/5/2,5 por lado: os totais são múltiplos de 5.
const ACADEMIA: Academia = { anilhasKg: [20, 10, 5, 2.5], pilha: { auxiliaresKg: [] }, halteresKg: [] };
const possiveis = cargasPossiveis('BARRA', ACADEMIA)!;
const CONFIG = { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };

describe('cargas com a academia cadastrada', () => {
  it('sem academia a conta é a de sempre (o Back off 90% de 32 → 29)', () => {
    const r = calcularCargasDoExercicio(exercicio([ws('d'), backOff('e', 90)]), 30, { d: 32 }, CONFIG);
    expect(r[1].sugestao).toBe(29);
    expect(r[1].vizinhas).toBeUndefined();
  });

  it('percentual cai na carga que dá para montar mais próxima (empate vai para a menor) e traz as vizinhas', () => {
    const r = calcularCargasDoExercicio(exercicio([ws('d'), backOff('e', 90)]), 60, { d: 60 }, { ...CONFIG, cargasPossiveis: possiveis });
    expect(r[1].sugestao).toBe(55); // 54 → 55
    expect(r[1].vizinhas).toEqual({ abaixo: 50, acima: 60 });
  });

  it('a progressão sobe para a próxima carga que existe', () => {
    const p = calcularProgressaoDeTrabalho(ws('d'), { carga: 50, repeticoes: 6 }, 0.5, 'kg', 'ATINGIR_TOPO', possiveis);
    expect(p?.sugestaoKg).toBe(55);
    expect(p?.progressao).toBe('SUBIR_CARGA');
  });

  it('a progressão em libra com inventário em kg usa o inventário, não o passo da libra', () => {
    const p = calcularProgressaoDeTrabalho(ws('d'), { carga: 50, repeticoes: 6 }, 0.5, 'lb', 'ATINGIR_TOPO', possiveis);
    expect(p?.sugestaoKg).toBe(55);
  });

  it('na máquina de pino sobe para a próxima placa: de 32 para 39, nunca 33', () => {
    const daMaquina = cargasPossiveis('PILHA', null, [25, 32, 39, 45])!;
    expect(calcularProgressaoDeTrabalho(ws('d'), { carga: 32, repeticoes: 6 }, 1, 'kg', 'ATINGIR_TOPO', daMaquina)?.sugestaoKg).toBe(39);
  });

  it('carga fixa do treinador não muda: a mais próxima vai só como dica', () => {
    const r = calcularCargasDoExercicio(exercicio([fixa('f', 53.9)]), null, {}, { ...CONFIG, cargasPossiveis: possiveis });
    expect(r[0].sugestao).toBe(53.9);
    expect(r[0].cargaPossivelMaisProxima).toBe(55);
    expect(r[0].vizinhas).toEqual({ abaixo: 50, acima: 55 });
  });

  it('carga fixa que dá para montar não leva dica', () => {
    const r = calcularCargasDoExercicio(exercicio([fixa('f', 55)]), null, {}, { ...CONFIG, cargasPossiveis: possiveis });
    expect(r[0].sugestao).toBe(55);
    expect(r[0].cargaPossivelMaisProxima).toBeNull();
  });
});
