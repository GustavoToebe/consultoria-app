import { marcaParaTexto } from '../tema/tokens';
import {
  alternarMomento, diasLembrados, emailDoLembrete, envioLigado, estadoDoMomento, lerDiasDigitados, opcoesDeDias, quandoSai, remetenteDoEmail,
  textoDaOpcaoDeDias, valorDoEmail, type DadosDoEmail,
} from './telaDosLembretes';

// Os mesmos dados e frases de `api/src/test/java/.../pagamentos/TextoDoLembreteTest.java`: a prévia repete o texto do servidor.
const DADOS: DadosDoEmail = {
  nomeDoAluno: 'Ana Maria Teste', nomeDaConsultoria: 'Equipe Fictícia', valorCentavos: 123_456, vencimento: '2027-03-05',
  appUrl: 'https://app.teste.local/', emAberto: 1, mensalidade: true,
};

describe('emailDoLembrete (paridade com TextoDoLembrete.java)', () => {
  it('antes, no dia e depois, com o assunto e o link da Conta', () => {
    const antes = emailDoLembrete('ANTES', DADOS);
    expect(antes.paragrafos.join('\n\n')).toBe('Olá, Ana.\n\nA mensalidade de Equipe Fictícia no valor de R$ 1.234,56 vence em 05/03.\n\n'
      + 'Abra o app para ver como pagar: https://app.teste.local/aluno/conta');
    expect(antes.assunto).toBe('Lembrete de mensalidade - Equipe Fictícia');
    expect(antes.link).toBe('https://app.teste.local/aluno/conta');
    expect(emailDoLembrete('NO_DIA', DADOS).paragrafos[1]).toContain('vence hoje (05/03).');
    expect(emailDoLembrete('DEPOIS', DADOS).paragrafos[1])
      .toContain('venceu em 05/03 e ainda está em aberto. Se você já pagou, desconsidere esta mensagem.');
  });

  it('sem nome, sem consultoria e sem endereço do app', () => {
    const e = emailDoLembrete('ANTES', { ...DADOS, nomeDoAluno: '  ', nomeDaConsultoria: null, valorCentavos: 7, vencimento: '2027-01-01', appUrl: null });
    expect(e.paragrafos.join('\n\n')).toBe('Olá.\n\nA mensalidade de sua consultoria no valor de R$ 0,07 vence em 01/01.');
    expect(e.assunto).toBe('Lembrete de mensalidade');
    expect(e.link).toBeNull();
  });

  it('várias em aberto e avulsa', () => {
    expect(emailDoLembrete('DEPOIS', { ...DADOS, emAberto: 3 }).paragrafos).toContain('Você tem 3 cobranças em aberto no total.');
    const avulsa = emailDoLembrete('ANTES', { ...DADOS, mensalidade: false, valorCentavos: 5000 });
    expect(avulsa.paragrafos[1]).toBe('A cobrança de Equipe Fictícia no valor de R$ 50,00 vence em 05/03.');
    expect(avulsa.assunto).toBe('Lembrete de cobrança - Equipe Fictícia');
  });

  it('quebra de linha no nome da consultoria não entra no assunto', () => {
    expect(emailDoLembrete('ANTES', { ...DADOS, nomeDaConsultoria: 'Treino\r\nBcc: x' }).assunto).toBe('Lembrete de mensalidade - Treino Bcc: x');
  });

  it('a cor da marca no papel branco: os mesmos casos de TextoDoLembreteTest.corDaMarcaComoOApp', () => {
    expect(marcaParaTexto('#FFD60A', '#FFFFFF')).toBe('#856F05');
    expect(marcaParaTexto('#1A1A2E', '#FFFFFF')).toBe('#1A1A2E');
    expect(marcaParaTexto('#22C55E', '#FFFFFF')).toBe('#178640');
    expect(marcaParaTexto('#ffffff', '#FFFFFF')).toBe('#707070');
  });

  it('valor como o servidor', () => {
    expect(valorDoEmail(100_000_000)).toBe('R$ 1.000.000,00');
    expect(valorDoEmail(99)).toBe('R$ 0,99');
  });
});

describe('remetenteDoEmail', () => {
  it('o nome de Contato vence; sem ele, o da consultoria; sem nenhum, só o app', () => {
    expect(remetenteDoEmail('Time Fictício', 'Consultoria X', 'Overtraining')).toBe('Time Fictício via Overtraining');
    expect(remetenteDoEmail('  ', 'Consultoria X', 'Overtraining')).toBe('Consultoria X via Overtraining');
    expect(remetenteDoEmail(null, null, 'Overtraining')).toBe('Overtraining');
  });
});

describe('momentos (antes, no dia, depois)', () => {
  const dias = { diasAntes: 3, noDia: true, diasDepois: 5 };

  it('o interruptor desliga com 0 e religa nos dias lembrados', () => {
    const lembrados = diasLembrados(dias);
    const sem = alternarMomento(dias, 'ANTES', lembrados);
    expect(sem.diasAntes).toBe(0);
    expect(envioLigado(sem, 'ANTES')).toBe(false);
    expect(alternarMomento(sem, 'ANTES', diasLembrados(sem, lembrados)).diasAntes).toBe(3);
    expect(alternarMomento(dias, 'NO_DIA', lembrados).noDia).toBe(false);
    expect(alternarMomento({ ...dias, diasDepois: 0 }, 'DEPOIS', lembrados).diasDepois).toBe(5);
  });

  it('salvo em 0 religa no padrão da API (3)', () => {
    const zerado = { diasAntes: 0, noDia: false, diasDepois: 1 };
    const lembrados = diasLembrados(zerado);
    expect(lembrados).toEqual({ antes: 3, depois: 1 });
    expect(envioLigado(zerado, 'ANTES')).toBe(false);
    expect(envioLigado(zerado, 'NO_DIA')).toBe(false);
    expect(envioLigado(zerado, 'DEPOIS')).toBe(true);
  });

  it('o estado do momento: com os lembretes desligados, o ligado diz "Ligado quando ativar", nunca "Ligado"', () => {
    expect(estadoDoMomento(true, true)).toBe('Ligado');
    expect(estadoDoMomento(true, false)).toBe('Desligado');
    expect(estadoDoMomento(false, true)).toBe('Ligado quando ativar');
    expect(estadoDoMomento(false, false)).toBe('Desligado');
  });

  it('quando sai, para a linha da prévia', () => {
    expect(quandoSai('ANTES', 3)).toBe('3 dias antes');
    expect(quandoSai('NO_DIA', 3)).toBe('no dia');
    expect(quandoSai('DEPOIS', 1)).toBe('1 dia depois');
  });
});

describe('dias "digite ou escolha"', () => {
  it('opções de 1 ao máximo: o 0 ("não manda") é o interruptor do momento', () => {
    const opcoes = opcoesDeDias(15, 'ANTES');
    expect(opcoes).toHaveLength(15);
    expect(opcoes[0]).toEqual({ valor: 1, rotulo: '1 dia antes' });
    expect(opcoes[14].rotulo).toBe('15 dias antes');
    expect(opcoesDeDias(30, 'DEPOIS')[2].rotulo).toBe('3 dias depois');
    expect(textoDaOpcaoDeDias(1, 'DEPOIS')).toBe('1 dia depois');
  });

  it('lê de 1 ao máximo; o 0, fora da faixa ou texto não é número', () => {
    expect(lerDiasDigitados(' 0 ', 15)).toBeNull();
    expect(lerDiasDigitados(' 1 ', 15)).toBe(1);
    expect(lerDiasDigitados('15', 15)).toBe(15);
    expect(lerDiasDigitados('16', 15)).toBeNull();
    expect(lerDiasDigitados('30', 30)).toBe(30);
    expect(lerDiasDigitados('-1', 30)).toBeNull();
    expect(lerDiasDigitados('3 dias', 30)).toBeNull();
    expect(lerDiasDigitados('', 30)).toBeNull();
  });
});
