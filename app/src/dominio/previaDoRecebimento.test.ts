import { pagamentoDoAluno } from '../aluno/financeiro/pagamentoDoAluno';
import { rotuloDaAcaoDePagamento, TEXTO_COMBINE_COM_O_TREINADOR } from './financeiro';
import { estadoDasFormas, type EstadoDasFormas } from './formasDeRecebimento';
import {
  comInfinitePayDeExemplo, FALTA_OVERTRAINING_PAY, FALTA_PIX, faltaSalvarAInfiniteTag, financeiroDeExemplo, oQueFaltaNaPrevia, podeCompararComInfinitePay,
  resumoDaPrevia, type FormasNaTela, type SituacaoDaPrevia,
} from './previaDoRecebimento';

const HOJE = '2026-11-28';
/** Pix com dados fictícios completos (chave aleatória de mentira). */
const PIX: Partial<EstadoDasFormas> = {
  pix: true, tipoChave: 'ALEATORIA', chave: '123e4567-e89b-12d3-a456-426614174000', nomeRecebedor: 'Treinadora Teste', cidade: 'Cascavel',
};
const formas = (estado: Partial<EstadoDasFormas> = {}, extra: Partial<Omit<FormasNaTela, 'estado'>> = {}): FormasNaTela => ({
  estado: { ...estadoDasFormas(null), ...estado },
  infinitePay: { naInstalacao: true, configurada: true },
  overtrainingPay: { naInstalacao: false, ativa: false },
  ...extra,
});
const exemplo = (f: FormasNaTela, s: SituacaoDaPrevia = 'A_VENCER') => financeiroDeExemplo(s, f, HOJE);
/** Os rótulos dos botões pela regra da Conta do aluno na web, sobre o exemplo. */
const botoes = (f: FormasNaTela) => {
  const dados = exemplo(f);
  const acoes = pagamentoDoAluno(dados, 'web', {}).acoesDaCobranca(dados.abertas[0]);
  return acoes.map((a) => rotuloDaAcaoDePagamento(a, acoes));
};

describe('financeiroDeExemplo', () => {
  it('InfinitePay ligada e configurada: "Pagar"; sem a InfiniteTag ou fora da instalação, nenhum botão', () => {
    expect(botoes(formas())).toEqual(['Pagar']);
    expect(botoes(formas({}, { infinitePay: { naInstalacao: true, configurada: false } }))).toEqual([]);
    expect(botoes(formas({}, { infinitePay: { naInstalacao: false, configurada: true } }))).toEqual([]);
  });

  it('com o link próprio, "Pagar" sozinho ou o nome de cada um com os dois', () => {
    expect(botoes(formas({ linkProprio: true, infinitePay: false }))).toEqual(['Pagar']);
    expect(botoes(formas({ linkProprio: true }))).toEqual(['Pagar pela InfinitePay', 'Pagar pelo link do treinador']);
  });

  it('só o Pix: "Copiar código Pix", que só vale com os dados completos; a chave nunca entra no exemplo', () => {
    const f = formas({ ...PIX, infinitePay: false });
    expect(botoes(f)).toEqual(['Copiar código Pix']);
    expect(JSON.stringify(exemplo(f))).not.toContain(PIX.chave);
    const semDados = formas({ pix: true, infinitePay: false });
    expect(botoes(semDados)).toEqual([]);
    expect(oQueFaltaNaPrevia(semDados)).toEqual([FALTA_PIX]);
  });

  it('Overtraining Pay ligado: "Pagar agora" só com a conta homologada; sem ela, diz o que falta', () => {
    const ligado = { overtrainingPay: true, infinitePay: false };
    expect(botoes(formas(ligado, { overtrainingPay: { naInstalacao: true, ativa: true } }))).toEqual(['Pagar agora']);
    const semHomologar = formas(ligado, { overtrainingPay: { naInstalacao: true, ativa: false } });
    expect(botoes(semHomologar)).toEqual([]);
    expect(oQueFaltaNaPrevia(semHomologar)).toEqual([FALTA_OVERTRAINING_PAY]);
  });

  it('nenhuma forma: o aluno vê a frase de combinar com o treinador', () => {
    const dados = exemplo(formas({ infinitePay: false }));
    expect(pagamentoDoAluno(dados, 'web', {}).modoDePagamento).toBe('combinar');
  });

  it('cada situação tem a cobrança dela: a vencer e vencida em aberto, a paga só no histórico', () => {
    expect(exemplo(formas()).abertas).toEqual([expect.objectContaining({ vencida: false, vencimento: '2026-12-03', competencia: '2026-11-01' })]);
    expect(exemplo(formas(), 'VENCIDA').abertas).toEqual([expect.objectContaining({ vencida: true, vencimento: '2026-11-25' })]);
    expect(exemplo(formas(), 'PAUSADO').abertas).toEqual([expect.objectContaining({ vencida: true, vencimento: '2026-11-08' })]);
    const paga = exemplo(formas(), 'PAGA');
    expect(paga.abertas).toEqual([]);
    expect(paga.historico).toEqual([expect.objectContaining({ situacao: 'PAGA', vencida: false, forma: 'PIX', pagoEm: '2026-11-26' })]);
    // A vencida de um mês que já virou é do mês do vencimento.
    expect(financeiroDeExemplo('VENCIDA', formas(), '2026-12-01').abertas[0].competencia).toBe('2026-11-01');
  });
});

describe('ajuda a quem ainda não configurou', () => {
  const semTag = { infinitePay: { naInstalacao: true, configurada: false } };
  it('falta a InfiniteTag só com a InfinitePay ligada e a configuração já carregada', () => {
    expect(faltaSalvarAInfiniteTag(formas({}, semTag))).toBe(true);
    expect(faltaSalvarAInfiniteTag(formas({ infinitePay: false }, semTag))).toBe(false);
    expect(faltaSalvarAInfiniteTag(formas({}, { infinitePay: { naInstalacao: true, configurada: undefined } }))).toBe(false);
    expect(faltaSalvarAInfiniteTag(formas())).toBe(false);
  });

  it('a comparação some com a InfinitePay valendo, fora da instalação e com o Overtraining Pay valendo', () => {
    expect(podeCompararComInfinitePay(formas({ infinitePay: false }))).toBe(true);
    expect(podeCompararComInfinitePay(formas({}, semTag))).toBe(true);
    expect(podeCompararComInfinitePay(formas())).toBe(false);
    expect(podeCompararComInfinitePay(formas({}, { infinitePay: { naInstalacao: false, configurada: false } }))).toBe(false);
    expect(podeCompararComInfinitePay(formas({ infinitePay: false, overtrainingPay: true }, { overtrainingPay: { naInstalacao: true, ativa: true } }))).toBe(false);
  });

  it('"Ver como ficaria" mostra o botão de pagar sem mexer no que está na tela', () => {
    const f = formas({ infinitePay: false }, semTag);
    expect(botoes(comInfinitePayDeExemplo(f))).toEqual(['Pagar']);
    expect(f.estado.infinitePay).toBe(false);
  });
});

it('o resumo do leitor de tela diz a situação e os botões', () => {
  expect(resumoDaPrevia('A_VENCER', ['PAGAR_INFINITEPAY'])).toBe('Prévia, A vencer: botões Pagar.');
  expect(resumoDaPrevia('PAUSADO', ['PAGAR_INFINITEPAY', 'COPIAR_PIX'])).toBe('Prévia, Acesso pausado: botões Pagar agora, Copiar código Pix.');
  expect(resumoDaPrevia('VENCIDA', [])).toBe(`Prévia, Vencida: ${TEXTO_COMBINE_COM_O_TREINADOR}`);
  expect(resumoDaPrevia('PAGA', [])).toMatch(/^Prévia, Paga: .*histórico/);
});
