import type { Carga } from '../api/tipos';
import { problemasDaMetodologia, type MetodologiaEmEdicao } from './edicaoMetodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { celulasInvalidasDaRegra, resultadoDaRegra, resumoDaPrescricaoPadrao, seloDaPrescricaoPadrao } from './prescricaoPadraoDoTipo';

const carga = (parte: Partial<Carga>): Carga => ({ modo: 'PERCENTUAL_WS', percentualMin: null, percentualMax: null, ...parte });
const tipo = (cargaPadrao: Carga | null, reps: [number | null, number | null] | null = [10, 15], rir: number | null = null) => ({
  repeticoes: reps ? { min: reps[0], max: reps[1] } : null,
  cargaPadrao,
  esforcoPadrao: rir == null ? null : { rir, rpe: null },
});

describe('resumo da prescrição padrão (linha "Séries novas")', () => {
  test('percentual único', () => {
    expect(resumoDaPrescricaoPadrao(tipo(carga({ percentualMin: 85 }), [3, 3]), 'Working set')).toBe('3 reps · 85% da Working set');
  });
  test('faixa de percentual, com travessão nas reps e no %', () => {
    expect(resumoDaPrescricaoPadrao(tipo(carga({ percentualMin: 85, percentualMax: 90 }), [3, 5], 2), 'WS')).toBe('3–5 reps · 85–90% da WS · 2 RIR');
  });
  test('máximo vazio = percentual único', () => {
    expect(resumoDaPrescricaoPadrao(tipo(carga({ percentualMin: 70, percentualMax: null })), 'WS')).toBe('10–15 reps · 70% da WS');
  });
  test('carga fixa', () => {
    expect(resumoDaPrescricaoPadrao(tipo({ modo: 'CARGA_FIXA', percentualMin: null, percentualMax: null, valorKg: 22.5 }), 'WS')).toBe('10–15 reps · 22,5 kg');
  });
  test('sem sugestão (nula ou NENHUMA)', () => {
    expect(resumoDaPrescricaoPadrao(tipo(null), 'WS')).toBe('10–15 reps · sem sugestão de carga');
    expect(resumoDaPrescricaoPadrao(tipo(carga({ modo: 'NENHUMA' }), null), 'WS')).toBe('sem sugestão de carga');
  });
  test('carga de trabalho, até a falha', () => {
    expect(resumoDaPrescricaoPadrao(tipo({ modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null }, [3, 6], 0), 'WS')).toBe('3–6 reps · carga de trabalho · até a falha');
  });
  test('acima da anterior: automático, em % e em kg', () => {
    expect(resumoDaPrescricaoPadrao(tipo(carga({ modo: 'ACIMA_DA_ANTERIOR' }), [6, 8]), 'WS')).toBe('6–8 reps · acima da série anterior (máquina 5–10%, livre 1–5%)');
    expect(resumoDaPrescricaoPadrao(tipo(carga({ modo: 'ACIMA_DA_ANTERIOR', percentualMin: 2, percentualMax: 4 }), [6, 8]), 'WS')).toBe('6–8 reps · 2–4% acima da série anterior');
    expect(resumoDaPrescricaoPadrao(tipo(carga({ modo: 'ACIMA_DA_ANTERIOR', kgMin: 2, kgMax: 4 }), [6, 8]), 'WS')).toBe('6–8 reps · acima da série anterior (+2–4 kg)');
  });
  test('campo incompleto fica de fora', () => {
    expect(resumoDaPrescricaoPadrao(tipo(carga({ percentualMin: null }), [10, null]), 'WS')).toBe('');
  });
});

describe('selo do cabeçalho recolhido', () => {
  test('sem "sem sugestão de carga" e nulo sem nada', () => {
    expect(seloDaPrescricaoPadrao(tipo(null), 'WS')).toBe('10–15 reps');
    expect(seloDaPrescricaoPadrao(tipo(null, null), 'WS')).toBeNull();
    expect(seloDaPrescricaoPadrao(CONFIGURACAO_PADRAO.tipos[1], 'WS')).toBe('3–5 reps · 85% da WS');
  });
});

describe('resultado de cada linha da regra', () => {
  test('percentual único, faixa e máximo vazio', () => {
    expect(resultadoDaRegra([{ min: 50, max: null }, { min: 70, max: 70 }, { min: 85, max: 90 }], 'WS')).toBe('50% · 70% · 85–90% da WS');
  });
  test('linha toda igual aparece uma vez; sem nada, "—"', () => {
    expect(resultadoDaRegra([{ min: 80, max: null }, { min: 80, max: null }], 'WS')).toBe('80% da WS');
    expect(resultadoDaRegra([{ min: null, max: null }], 'WS')).toBe('—');
  });
});

describe('células fora da regra', () => {
  test('máximo menor que o mínimo, fora de 1 a 200 e mínimo vazio', () => {
    expect(celulasInvalidasDaRegra([{ min: 70, max: 60 }, { min: 70, max: null }, { min: 0, max: null }, { min: null, max: 80 }, { min: 85, max: 201 }]))
      .toEqual([true, false, true, true, true]);
  });
  test('a validação acusa a linha sempre que alguma célula é inválida, e só então', () => {
    const casos = [[{ min: 70, max: 60 }], [{ min: 70, max: null }], [{ min: null, max: null }], [{ min: 85, max: 90 }]];
    for (const faixas of casos) {
      const m = structuredClone(CONFIGURACAO_PADRAO) as unknown as MetodologiaEmEdicao;
      m.tipos[1].regraPercentuais = { '1': faixas };
      expect(!!problemasDaMetodologia(m)['tipos[1].regraPercentuais.1']).toBe(celulasInvalidasDaRegra(faixas).some(Boolean));
    }
  });
});
