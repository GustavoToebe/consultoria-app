import type { PendenciaDeCobranca } from '../api/financeiroTipos';
import { fichaDaCobranca, pendenciaMaisAtrasada, textoDaPendenciaDeCobranca } from './pendenciasDeCobranca';

const p = (extra: Partial<PendenciaDeCobranca> = {}): PendenciaDeCobranca => ({
  tipo: 'ATRASO', alunoId: 'a1', alunoNome: 'Ana Fictícia Souza', cobrancaId: 'c1', diasDeAtraso: 5, ultimoLembreteEm: null, ...extra,
});

describe('pendenciaMaisAtrasada', () => {
  it('escolhe a de maior atraso, sem depender da ordem da API', () => {
    const itens = [p({ alunoId: 'a1', diasDeAtraso: 4 }), p({ alunoId: 'a2', diasDeAtraso: 30 }), p({ alunoId: 'a3', diasDeAtraso: 12 })];
    expect(pendenciaMaisAtrasada(itens)?.alunoId).toBe('a2');
  });
  it('lista vazia ou ausente: nenhuma', () => {
    expect(pendenciaMaisAtrasada([])).toBeNull();
    expect(pendenciaMaisAtrasada(null)).toBeNull();
  });
});

describe('textoDaPendenciaDeCobranca', () => {
  it('sem pagamento depois do último lembrete: cobrar pelo WhatsApp, com o primeiro nome e os dias', () => {
    expect(textoDaPendenciaDeCobranca(p({ tipo: 'SEM_PAGAMENTO_APOS_LEMBRETE', diasDeAtraso: 12 })))
      .toEqual({ texto: 'Cobrar Ana pelo WhatsApp (venceu há 12 dias).', acao: 'Abrir WhatsApp' });
  });
  it('atraso: o aluno está atrasado há N dias, com a ficha como ação', () => {
    expect(textoDaPendenciaDeCobranca(p({ diasDeAtraso: 7 }))).toEqual({ texto: 'Ana está com o pagamento atrasado há 7 dias.', acao: 'Ver ficha' });
  });
  it('singular de um dia', () => {
    expect(textoDaPendenciaDeCobranca(p({ diasDeAtraso: 1 })).texto).toBe('Ana está com o pagamento atrasado há 1 dia.');
    expect(textoDaPendenciaDeCobranca(p({ tipo: 'SEM_PAGAMENTO_APOS_LEMBRETE', diasDeAtraso: 1 })).texto).toBe('Cobrar Ana pelo WhatsApp (venceu há 1 dia).');
  });
  it('sem nome (anonimizado ou ausente): texto genérico, nunca "null"', () => {
    expect(textoDaPendenciaDeCobranca(p({ alunoNome: null })).texto).toBe('Um aluno está com o pagamento atrasado há 5 dias.');
    expect(textoDaPendenciaDeCobranca(p({ tipo: 'SEM_PAGAMENTO_APOS_LEMBRETE', alunoNome: '  ' })).texto).toBe('Cobrar o aluno pelo WhatsApp (venceu há 5 dias).');
  });
  it('nunca leva valor em dinheiro', () => {
    for (const tipo of ['ATRASO', 'SEM_PAGAMENTO_APOS_LEMBRETE'] as const) expect(textoDaPendenciaDeCobranca(p({ tipo })).texto).not.toMatch(/R\$|\d+,\d{2}/);
  });
});

it('a ficha abre na aba do Plano contratado', () => {
  expect(fichaDaCobranca(p({ alunoId: 'a/1' }))).toBe('/treinador/alunos/a%2F1?aba=ficha');
});
