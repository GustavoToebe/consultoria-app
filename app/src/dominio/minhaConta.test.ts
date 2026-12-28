import {
  competenciaParaTela,
  contatosOrdenados,
  enderecoParaTela,
  estadoDoConsumoParaTela,
  fracaoDoConsumo,
  mostrarPagarNaConta,
  periodicidadeParaTela,
  podePagar,
  resumoFinanceiro,
  situacaoComercialParaTela,
  situacaoDaCobrancaParaTela,
  usoParaTela,
  tomDoUso,
  tomDoUsoPorContagem,
  estadoPorContagem,
  faturasDaMaisRecente,
  secaoDaAbaAntiga,
  valorDaAssinatura,
  nomeDoContato,
} from './minhaConta';
import type { CobrancaDaConta } from '../api/tipos';

const cobranca = (situacao: CobrancaDaConta['situacao'], vencida = false): CobrancaDaConta => ({
  id: 'x', competenciaInicio: '2026-09-01', competenciaFim: '2026-09-30', vencimento: '2026-09-10',
  valor: 150, situacao, vencida, pagoEm: null,
});

describe('rótulos da contratação', () => {
  it('periodicidade em português; ausente = "—"', () => {
    expect(periodicidadeParaTela('MENSAL')).toBe('Mensal');
    expect(periodicidadeParaTela('ANUAL')).toBe('Anual');
    expect(periodicidadeParaTela(null)).toBe('—');
  });
  it('situação comercial: ativa verde, inadimplente/bloqueada vermelho, resto neutro ou âmbar', () => {
    expect(situacaoComercialParaTela('ATIVA')).toEqual({ texto: 'Ativa', tipo: 'sucesso' });
    expect(situacaoComercialParaTela('TRIAL').tipo).toBe('atencao');
    expect(situacaoComercialParaTela('INADIMPLENTE').tipo).toBe('perigo');
    expect(situacaoComercialParaTela('BLOQUEADA').tipo).toBe('perigo');
    expect(situacaoComercialParaTela('CANCELADA').tipo).toBe('neutro');
    expect(situacaoComercialParaTela(null)).toEqual({ texto: '—', tipo: 'neutro' });
  });
});

describe('cobranças', () => {
  it('vencida vence a situação gravada', () => {
    expect(situacaoDaCobrancaParaTela(cobranca('ABERTA', true))).toEqual({ texto: 'Vencida', tipo: 'perigo' });
    expect(situacaoDaCobrancaParaTela(cobranca('ABERTA'))).toEqual({ texto: 'A vencer', tipo: 'atencao' });
    expect(situacaoDaCobrancaParaTela(cobranca('PAGA'))).toEqual({ texto: 'Paga', tipo: 'sucesso' });
    expect(situacaoDaCobrancaParaTela(cobranca('CANCELADA')).tipo).toBe('neutro');
    expect(situacaoDaCobrancaParaTela(cobranca('ISENTA')).texto).toBe('Isenta');
  });
  it('competência de um mês e de vários', () => {
    expect(competenciaParaTela('2026-09-01', '2026-09-30')).toBe('Setembro/2026');
    expect(competenciaParaTela('2026-07-01', '2026-09-30')).toBe('Julho/2026 a Setembro/2026');
  });
  it('resumo separa as vencidas das abertas no prazo', () => {
    const lista = [cobranca('PAGA'), cobranca('ABERTA', true), cobranca('ABERTA'), cobranca('ISENTA')];
    expect(resumoFinanceiro(lista)).toEqual({ emAberto: 1, vencidas: 1 });
    expect(resumoFinanceiro([])).toEqual({ emAberto: 0, vencidas: 0 });
  });
});

describe('cadastro', () => {
  it('endereço sem partes vazias', () => {
    expect(enderecoParaTela({
      logradouro: 'Rua Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Cidade', uf: 'SP', cep: '00000-000',
    })).toEqual(['Rua Exemplo, 100 - Centro', 'Cidade/SP - 00000-000']);
    expect(enderecoParaTela({
      logradouro: null, numero: null, complemento: null, bairro: null, cidade: 'Cidade', uf: null, cep: null,
    })).toEqual(['Cidade']);
    expect(enderecoParaTela(null)).toEqual([]);
  });
  it('contato principal primeiro, sem perder a ordem dos outros', () => {
    const c = (nome: string, principal: boolean) => ({ nome, email: null, telefone: null, principal });
    expect(contatosOrdenados([c('A', false), c('B', true), c('C', false)]).map((x) => x.nome)).toEqual(['B', 'A', 'C']);
    expect(contatosOrdenados(null)).toEqual([]);
  });
});

describe('consumo do plano', () => {
  it('estado vira texto e selo', () => {
    expect(estadoDoConsumoParaTela('DISPONIVEL').tipo).toBe('sucesso');
    expect(estadoDoConsumoParaTela('ATENCAO').tipo).toBe('atencao');
    expect(estadoDoConsumoParaTela('ATINGIDO').tipo).toBe('atencao');
    expect(estadoDoConsumoParaTela('EXCEDIDO').tipo).toBe('perigo');
    expect(estadoDoConsumoParaTela('SEM_LIMITE_CONFIGURADO')).toEqual({ texto: 'Sem limite configurado', tipo: 'neutro' });
  });
  it('uso: "12 de 150" ou só o número sem limite', () => {
    expect(usoParaTela({ usado: 12, limite: 150 })).toBe('12 de 150');
    expect(usoParaTela({ usado: 12, limite: null })).toBe('12');
    expect(usoParaTela({ usado: 0, limite: 0 })).toBe('0 de 0');
  });
  it('fração da barra: limitada a 1 e ausente sem limite', () => {
    expect(fracaoDoConsumo({ usado: 75, limite: 150 })).toBe(0.5);
    expect(fracaoDoConsumo({ usado: 200, limite: 150 })).toBe(1);
    expect(fracaoDoConsumo({ usado: 5, limite: null })).toBeNull();
    expect(fracaoDoConsumo({ usado: 0, limite: 0 })).toBeNull();
  });
});

describe('pagar cobrança', () => {
  it('só aberta, com valor e fora da prévia', () => {
    expect(podePagar(cobranca('ABERTA'), false)).toBe(true);
    expect(podePagar(cobranca('ABERTA', true), false)).toBe(true);
    expect(podePagar(cobranca('ABERTA'), true)).toBe(false);
    expect(podePagar(cobranca('PAGA'), false)).toBe(false);
    expect(podePagar({ ...cobranca('ABERTA'), valor: 0 }, false)).toBe(false);
  });

  it('regra das lojas: no celular sem a chave da plataforma não há Pix nem cartão, só informação', () => {
    const aberta = cobranca('ABERTA');
    expect(mostrarPagarNaConta(aberta, false, 'web', {})).toBe(true);
    expect(mostrarPagarNaConta(aberta, false, 'ios', {})).toBe(false);
    expect(mostrarPagarNaConta(aberta, false, 'android', { pagarNoIos: true })).toBe(false);
    expect(mostrarPagarNaConta(aberta, false, 'ios', { pagarNoAndroid: true })).toBe(false);
    expect(mostrarPagarNaConta(aberta, false, 'ios', { pagarNoIos: true })).toBe(true);
    expect(mostrarPagarNaConta(aberta, false, 'android', { pagarNoAndroid: true })).toBe(true);
    expect(mostrarPagarNaConta(cobranca('PAGA'), false, 'web', {})).toBe(false);
    expect(mostrarPagarNaConta(aberta, true, 'android', { pagarNoAndroid: true })).toBe(false);
  });
});

describe('página única (14/12)', () => {
  it('cor da barra de uso segue o estado da API: verde, âmbar a partir de 80%, vermelho no limite; sem limite, sem barra', () => {
    expect(tomDoUso('DISPONIVEL')).toBe('sucesso');
    expect(tomDoUso('ATENCAO')).toBe('atencao');
    expect(tomDoUso('ATINGIDO')).toBe('perigo');
    expect(tomDoUso('EXCEDIDO')).toBe('perigo');
    expect(tomDoUso('SEM_LIMITE_CONFIGURADO')).toBeNull();
  });
  it('pela contagem, a mesma regra da API: 80% arredondado para cima, igual = atingido, acima = excedido', () => {
    expect(estadoPorContagem(119, 150)).toBe('DISPONIVEL');
    expect(estadoPorContagem(120, 150)).toBe('ATENCAO');
    expect(estadoPorContagem(5, 7)).toBe('DISPONIVEL');
    expect(estadoPorContagem(6, 7)).toBe('ATENCAO');
    expect(estadoPorContagem(5, 5)).toBe('ATINGIDO');
    expect(estadoPorContagem(6, 5)).toBe('EXCEDIDO');
    expect(estadoPorContagem(0, 0)).toBe('ATINGIDO');
    expect(estadoPorContagem(3, null)).toBe('SEM_LIMITE_CONFIGURADO');
    expect(tomDoUsoPorContagem(160, 200)).toBe('atencao');
    expect(tomDoUsoPorContagem(200, 200)).toBe('perigo');
    expect(tomDoUsoPorContagem(10, 200)).toBe('sucesso');
    expect(tomDoUsoPorContagem(3, null)).toBeNull();
  });
  it('faturas da mais recente para a mais antiga, sem mexer na lista recebida', () => {
    const antiga = { ...cobranca('PAGA'), id: 'a', vencimento: '2026-08-10' };
    const nova = { ...cobranca('ABERTA'), id: 'n', vencimento: '2026-10-10' };
    const lista = [antiga, nova];
    expect(faturasDaMaisRecente(lista).map((c) => c.id)).toEqual(['n', 'a']);
    expect(lista.map((c) => c.id)).toEqual(['a', 'n']);
  });
  it('aba antiga leva à seção de mesmo nome; outra coisa, a nenhuma', () => {
    expect(secaoDaAbaAntiga('faturas')).toBe('faturas');
    expect(secaoDaAbaAntiga('cadastro')).toBe('cadastro');
    expect(secaoDaAbaAntiga('assinatura')).toBe('assinatura');
    expect(secaoDaAbaAntiga('outra')).toBeNull();
    expect(secaoDaAbaAntiga(undefined)).toBeNull();
  });
  it('valor da assinatura com a periodicidade; sem valor, "—"', () => {
    expect(valorDaAssinatura(0, 'MENSAL')).toBe('R$\u00a00,00 / mês');
    expect(valorDaAssinatura(1200, 'ANUAL')).toBe('R$\u00a01.200,00 / ano');
    expect(valorDaAssinatura(199, null)).toBe('R$\u00a0199,00');
    expect(valorDaAssinatura(null, 'MENSAL')).toBe('—');
  });
  it('contato principal chamado "Principal" fica sem nome (só o selo)', () => {
    expect(nomeDoContato({ nome: 'Principal', principal: true })).toBeNull();
    expect(nomeDoContato({ nome: 'Ana', principal: true })).toBe('Ana');
    expect(nomeDoContato({ nome: 'Principal', principal: false })).toBe('Principal');
    expect(nomeDoContato({ nome: '  ', principal: false })).toBeNull();
  });
});
