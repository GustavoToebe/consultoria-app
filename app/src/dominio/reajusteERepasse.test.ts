import type { ReajusteResponse, RepasseResponse } from '../api/financeiroTipos';
import {
  avisoDasMantidas, confirmacaoDoReajuste, percentualDigitado, podeReajustar, reajusteParaTela, repasseParaTela, resumoDoReajuste, mesesDoRepasseParaTela,
} from './reajusteERepasse';

const NB = '\u00a0';
const PREVIA: ReajusteResponse = {
  valorNovoCentavos: 12_345, jaNoValor: 2, totalAntesCentavos: 10_001, totalDepoisCentavos: 12_345, repetido: false,
  contratacoes: [{
    contratacaoId: 'c1', versao: 3, alunoNome: 'Aluno Um', valorAntesCentavos: 10_001, valorDepoisCentavos: 12_345,
    cobrancas: [
      { cobrancaId: 'm1', versao: 1, vencimento: '2027-01-05', valorAntesCentavos: 10_001, valorDepoisCentavos: 12_345, mantida: null, pagamentoGeradoDeixaDeValer: true },
      { cobrancaId: 'm2', versao: 2, vencimento: '2027-02-05', valorAntesCentavos: 9_000, valorDepoisCentavos: 9_000, mantida: 'COM_DESCONTO', pagamentoGeradoDeixaDeValer: false },
    ],
  }],
  fora: [{ contratacaoId: 'c2', alunoNome: 'Aluno Dois', valorCentavos: 9_000, motivo: 'VALOR_COMBINADO' }],
};

test('a confirmação leva o valor visto e só o que vai mudar', () => {
  expect(confirmacaoDoReajuste(PREVIA)).toEqual({ valorCentavos: 12_345, contratacoes: [{ id: 'c1', versao: 3 }], cobrancas: [{ id: 'm1', versao: 1 }] });
});

test('antes e depois, quem fica de fora e o resumo', () => {
  const t = reajusteParaTela(PREVIA);
  expect(t.linhas[0]).toMatchObject({ aluno: 'Aluno Um', antes: `R$${NB}100,01`, depois: `R$${NB}123,45` });
  expect(t.linhas[0].detalhe).toBe(
    `Muda a mensalidade em aberto que vence 05/01/2027. A de 05/02/2027 fica em R$${NB}90,00: já tem desconto. O link já gerado deixa de valer.`,
  );
  expect(t.fora).toEqual([{ chave: 'c2', texto: `Aluno Dois (R$${NB}90,00): tem valor combinado.` }]);
  expect(resumoDoReajuste(PREVIA)).toBe('1 contratação muda. 1 fica de fora. 2 já pagam o preço atual.');
});

test('pagamento já gerado que não saiu: o resultado diz quantas ficaram no valor antigo e por quê', () => {
  expect(avisoDasMantidas(PREVIA)).toBeNull();
  const [c] = PREVIA.contratacoes;
  const feito: ReajusteResponse = { ...PREVIA, contratacoes: [{ ...c, cobrancas: [
    { ...c.cobrancas[0], mantida: 'PAGAMENTO_EM_ANDAMENTO', valorDepoisCentavos: 10_001, pagamentoGeradoDeixaDeValer: false },
    { ...c.cobrancas[1], mantida: 'CANCELAMENTO_FALHOU' },
  ] }] };
  expect(avisoDasMantidas(feito)).toBe('2 mensalidades em aberto continuam no valor antigo, por causa do pagamento já gerado. Veja abaixo.');
  expect(reajusteParaTela(feito).linhas[0].detalhe).toBe(
    `Só as próximas mensalidades mudam. A de 05/01/2027 fica em R$${NB}100,01: tem pagamento feito ou em processamento. A de 05/02/2027 fica em R$${NB}90,00: não foi possível cancelar o pagamento já gerado.`,
  );
});

test('só plano recorrente e não arquivado oferece o reajuste', () => {
  expect(podeReajustar({ periodicidade: 'MENSAL', arquivado: false })).toBe(true);
  expect(podeReajustar({ periodicidade: 'PARCELA_UNICA', arquivado: false })).toBe(false);
  expect(podeReajustar({ periodicidade: 'MENSAL', arquivado: true })).toBe(false);
});

test.each([
  ['', null, null], ['33,33', 33.33, null], ['0', 0, null], ['100', 100, null], ['100,01', null, 'De 0 a 100, com até 2 casas.'], [',', null, 'De 0 a 100, com até 2 casas.'],
])('porcentagem digitada %p', (texto, valor, erro) => {
  expect(percentualDigitado(texto)).toEqual({ valor, erro });
});

test('repasse na tela: sem porcentagem é traço, nunca zero', () => {
  const r: RepasseResponse = {
    mes: '2027-01', parcial: true, recebidoCentavos: 3_442, repasseCentavos: 1_145,
    linhas: [
      { usuarioId: 'u1', nome: 'Ana', ativo: true, percentual: 33.33, alunos: 1, recebidoCentavos: 3_435, repasseCentavos: 1_145 },
      { usuarioId: null, nome: 'Sem responsável', ativo: false, percentual: null, alunos: 2, recebidoCentavos: 7, repasseCentavos: null },
    ],
  };
  expect(repasseParaTela(r).map((l) => [l.nome, l.detalhe, l.percentual, l.recebido, l.repasse])).toEqual([
    ['Ana', '1 aluno pagou', '33,33%', `R$${NB}34,35`, `R$${NB}11,45`],
    ['Sem responsável', '2 alunos pagaram', '—', `R$${NB}0,07`, '—'],
  ]);
});

test('primeira porcentagem: o mês atual vem marcado na frente e cada mês mostra o valor da API', () => {
  expect(mesesDoRepasseParaTela([
    { mes: '2027-01', recebidoCentavos: 0, repasseCentavos: null },
    { mes: '2026-12', recebidoCentavos: 3_435, repasseCentavos: 1_145 },
  ], true)).toEqual([
    { valor: '2027-01', titulo: 'Janeiro de 2027 (mês atual)', descricao: 'Nenhum pagamento até agora. Repasse —' },
    { valor: '2026-12', titulo: 'Dezembro de 2026', descricao: `Recebido R$${NB}34,35. Repasse R$${NB}11,45` },
  ]);
});

test('primeira porcentagem: enquanto a API recalcula, o valor velho não aparece', () => {
  expect(mesesDoRepasseParaTela([{ mes: '2027-01', recebidoCentavos: 3_435, repasseCentavos: 1_145 }], false)[0].descricao)
    .toBe(`Recebido R$${NB}34,35. Repasse —`);
});
