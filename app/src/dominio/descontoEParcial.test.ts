import type { DescontoPorNResponse } from '../api/financeiroTipos';
import {
  AVISO_DO_LINK_ANTIGO, avisoDoRecebidoAoCancelar, confirmacaoDoDesconto, descontoParaTela, parcialParaTela, podeDarDesconto, textoDoDescontoPendente,
  textoDoRecebido,
} from './descontoEParcial';
import { competenciaNaLista } from './competenciaNaLista';
import { ehDoContratoFechado } from './contratoFechado';
import { podeDesfazerBaixa, podeMarcarContestacao, podeMarcarEstorno } from './financeiro';
import { origemDaCobranca } from './folhaDaCobranca';

const item = {
  cobrancaId: 'c1', versao: 3, competencia: '2027-01-05', vencimento: '2027-01-05', valorAntesCentavos: 10_001,
  valorDepoisCentavos: 9_001, mantida: null, pagamentoGeradoDeixaDeValer: false,
} as const;
const previa: DescontoPorNResponse = {
  contratacao: null,
  cobrancas: [
    item,
    { ...item, cobrancaId: 'c2', valorDepoisCentavos: 10_001, mantida: 'PAGA_EM_PARTE' },
    { ...item, cobrancaId: null, versao: null, competencia: '2027-02-05' },
  ],
  pendentes: 1, totalAntesCentavos: 30_003, totalDepoisCentavos: 28_003, repetido: false,
};

test('a confirmação leva só as abertas que a prévia descontou', () => {
  expect(confirmacaoDoDesconto({ quantidade: 2, percentual: 10, versao: 4 }, previa, 'p1')).toEqual({
    quantidade: 2, percentual: 10, versao: 4, pedidoId: 'p1', vistas: [{ cobrancaId: 'c1', versao: 3 }],
  });
});

test('a prévia mostra antes, depois, o que ainda vai ser gerado e por que uma fica de fora', () => {
  const tela = descontoParaTela(previa);
  expect(tela.linhas.map((l) => [l.aindaVaiSerGerada, l.aviso])).toEqual([
    [false, null], [false, 'Não muda: já recebeu parte do pagamento.'], [true, null],
  ]);
  expect(tela.totalDepois).toMatch(/280,03/);
});

test('só oferece desconto na recorrente ativa, sem contrato e sem outro pendente', () => {
  const base = { situacao: 'ATIVA', periodicidade: 'MENSAL', contrato: null, desconto: null } as const;
  const pendente = { pedidoId: 'p', valorCentavos: null, percentual: 7.5, quantidade: 3, restantes: 2 };
  expect(podeDarDesconto(base)).toBe(true);
  expect(podeDarDesconto({ ...base, situacao: 'PAUSADA' })).toBe(false);
  expect(podeDarDesconto({ ...base, periodicidade: 'PARCELA_UNICA' })).toBe(false);
  expect(podeDarDesconto({ ...base, desconto: pendente })).toBe(false);
  expect(textoDoDescontoPendente(pendente)).toBe('Desconto de 7,5% nas próximas 2 mensalidades a gerar.');
});

test('o parcial avisa o link antigo só quando há link, e o recebido some quando não há', () => {
  const p = {
    valorAtualCentavos: 10_001, recebidoCentavos: 3_334, restanteCentavos: 6_667, vencimento: '2027-01-05',
    jaRecebidoCentavos: 0, linkDeixaDeValer: true,
  };
  expect(parcialParaTela(p).avisos).toContain(AVISO_DO_LINK_ANTIGO);
  expect(parcialParaTela({ ...p, linkDeixaDeValer: false }).avisos).toHaveLength(1);
  expect(parcialParaTela(p).jaRecebido).toBeNull();
  expect(textoDoRecebido({})).toBeNull();
});

test('a linha do parcial tem contratação mas não é de contrato fechado', () => {
  const linha = { competencia: null, tipo: 'AVULSA', contratacaoId: 'k', parcialDeId: 'c1' } as const;
  expect(ehDoContratoFechado(linha)).toBe(false);
  expect(competenciaNaLista(linha).texto).toBe('Parcial');
});

test('a linha do parcial só se desfaz com a original aberta; fora disso, só se contesta ou estorna', () => {
  const parte = { situacao: 'PAGA', provedor: 'MANUAL', parcialDeId: 'c1', parcialDeSituacao: 'ABERTA' } as const;
  expect([podeDesfazerBaixa(parte), podeMarcarContestacao(parte), podeMarcarEstorno(parte)]).toEqual([true, false, false]);
  for (const parcialDeSituacao of ['PAGA', 'CANCELADA', 'ESTORNADA', 'RENEGOCIADA'] as const) {
    const fora = { ...parte, parcialDeSituacao };
    expect([podeDesfazerBaixa(fora), podeMarcarContestacao(fora), podeMarcarEstorno(fora)]).toEqual([false, true, true]);
  }
  const comum = { ...parte, parcialDeId: null, parcialDeSituacao: null };
  expect([podeDesfazerBaixa(comum), podeMarcarContestacao(comum), podeMarcarEstorno(comum)]).toEqual([true, true, true]);
});

test('cancelar diz que o já recebido em parte continua pago, somando as escolhidas', () => {
  expect(avisoDoRecebidoAoCancelar([{}, { recebidoEmParteCentavos: null }])).toBeNull();
  expect(avisoDoRecebidoAoCancelar([{}, { recebidoEmParteCentavos: 4_000 }, { recebidoEmParteCentavos: 1_050 }]))
    .toMatch(/^Os R\$\s50,50 já recebidos em parte continuam pagos\.$/);
});

test('a origem da linha do parcial diz o que ela é, com o plano, e não "Avulsa"', () => {
  const linha = { tipo: 'AVULSA', contratacaoId: 'k', parcialDeId: 'c1', descricao: 'Pagamento parcial (10/2026)', planoNome: 'Só treino' } as const;
  expect(origemDaCobranca(linha)).toBe('Pagamento parcial (10/2026) · Só treino');
  expect(origemDaCobranca({ ...linha, contratacaoId: null, planoNome: null })).toBe('Pagamento parcial (10/2026)');
});
