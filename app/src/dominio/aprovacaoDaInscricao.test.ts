import {
  avisosDaAprovacao, corpoDaAprovacao, erroDoEmailDaAprovacao, errosDaAprovacao, linkDasBoasVindas, mensagemDeBoasVindas, modosDeAprovacao, MODOS_DE_APROVACAO,
  podeAprovar, type FormularioDaAprovacao,
} from './inscricoes';

const PLANO = 19990;
const f = (parcial: Partial<FormularioDaAprovacao> = {}): FormularioDaAprovacao => ({
  email: '', modo: 'COBRAR_DEPOIS', planoId: 'p1', valor: '', motivoValor: '', anamneseId: null, ...parcial,
});

describe('aprovar aluno', () => {
  it('só de etapa aberta; os três modos existem na ordem da folha', () => {
    expect(['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO'].every((s) => podeAprovar(s as never))).toBe(true);
    expect(['ACEITA', 'RECUSADA', 'DESISTIU'].some((s) => podeAprovar(s as never))).toBe(false);
    expect(MODOS_DE_APROVACAO.map((m) => m.valor)).toEqual(['PAGO_AGORA', 'COBRAR_DEPOIS', 'TESTE', 'CORTESIA']);
  });
  it('sem Financeiro ligado ou sem FINANCEIRO_ALTERAR, só a cortesia', () => {
    expect(modosDeAprovacao({ financeiroLigado: true, financeiroAlterar: true })).toEqual(['PAGO_AGORA', 'COBRAR_DEPOIS', 'TESTE', 'CORTESIA']);
    expect(modosDeAprovacao({ financeiroLigado: true, financeiroAlterar: false })).toEqual(['TESTE', 'CORTESIA']);
    expect(modosDeAprovacao({ financeiroLigado: false, financeiroAlterar: true })).toEqual(['TESTE', 'CORTESIA']);
  });
  it('e-mail de acesso: vazio vale (o da inscrição), preenchido precisa ser válido', () => {
    expect(erroDoEmailDaAprovacao('')).toBeNull();
    expect(erroDoEmailDaAprovacao(' ana@exemplo.test ')).toBeNull();
    expect(erroDoEmailDaAprovacao('ana@')).toBe('Informe um e-mail válido, como nome@exemplo.com.');
    expect(errosDaAprovacao(f({ email: 'x' }), PLANO).email).toBeDefined();
  });
  it('pagamento confirmado exige o plano; cortesia e cobrar depois sem plano passam', () => {
    expect(errosDaAprovacao(f({ modo: 'PAGO_AGORA', planoId: null }), null)).toEqual({ planoId: 'Escolha o plano para registrar o pagamento.' });
    expect(errosDaAprovacao(f({ modo: 'COBRAR_DEPOIS', planoId: null }), null)).toEqual({});
    expect(errosDaAprovacao(f({ modo: 'CORTESIA', planoId: null }), null)).toEqual({});
  });
  it('valor diferente do plano exige o motivo; igual ao plano, não; zero e inválido são erro', () => {
    expect(errosDaAprovacao(f({ valor: '199,90' }), PLANO)).toEqual({});
    expect(errosDaAprovacao(f({ valor: '150,00' }), PLANO)).toEqual({ motivoValor: 'Explique por que o valor é diferente do plano.' });
    expect(errosDaAprovacao(f({ valor: '150,00', motivoValor: 'Desconto combinado' }), PLANO)).toEqual({});
    expect(errosDaAprovacao(f({ valor: '150,00', motivoValor: 'x'.repeat(201) }), PLANO).motivoValor).toBe('Use até 200 caracteres.');
    expect(errosDaAprovacao(f({ valor: '0' }), PLANO).valor).toMatch(/maior que zero/);
    expect(errosDaAprovacao(f({ valor: 'abc' }), PLANO).valor).toMatch(/Valor inválido/);
    expect(errosDaAprovacao(f({ modo: 'CORTESIA', valor: 'abc' }), PLANO)).toEqual({});
  });
  it('corpo: cortesia nunca leva plano nem valor; valor igual ao do plano vai nulo; em centavos inteiros', () => {
    expect(corpoDaAprovacao(f({ modo: 'CORTESIA', valor: '10,00', anamneseId: 'q1' }), 3, PLANO))
      .toEqual({ versao: 3, email: null, modoFinanceiro: 'CORTESIA', anamneseQuestionarioId: 'q1' });
    expect(corpoDaAprovacao(f({ modo: 'PAGO_AGORA', email: ' ana@exemplo.test ', valor: '199,90' }), 4, PLANO))
      .toEqual({ versao: 4, email: 'ana@exemplo.test', modoFinanceiro: 'PAGO_AGORA', anamneseQuestionarioId: null, planoComercialId: 'p1' });
    const diferente = corpoDaAprovacao(f({ modo: 'PAGO_AGORA', valor: '150,5', motivoValor: ' Desconto ' }), 1, PLANO);
    expect(diferente.valorCentavos).toBe(15050);
    expect(Number.isInteger(diferente.valorCentavos)).toBe(true);
    expect(diferente.motivoValor).toBe('Desconto');
    expect(corpoDaAprovacao(f({ planoId: null }), 1, null)).toEqual({ versao: 1, email: null, modoFinanceiro: 'COBRAR_DEPOIS', anamneseQuestionarioId: null });
    // Teste: sem plano nem valor, com os dias; o treino pendente só vai quando marcado.
    expect(errosDaAprovacao(f({ modo: 'TESTE', diasDeTeste: '91' }), PLANO).diasDeTeste).toBeDefined();
    expect(corpoDaAprovacao(f({ modo: 'TESTE', diasDeTeste: '7', valor: '10,00', entregarTreino: false }), 2, PLANO))
      .toEqual({ versao: 2, email: null, modoFinanceiro: 'TESTE', anamneseQuestionarioId: null, diasDeTeste: 7, entregarTreino: false });
  });
});

describe('boas-vindas no WhatsApp', () => {
  const liberado = { acessoLiberado: true, emailDeAcesso: 'ana@exemplo.test', anamneseLink: 'https://overtraining.app/anamnese#codigo=abc123' };
  it('traz as instruções do código e o link da anamnese, sem emoji', () => {
    const m = mensagemDeBoasVindas(liberado, { nome: 'Ana Souza', consultoria: 'Equipe Fictícia' });
    expect(m).toBe(
      'Oi, Ana! Seu cadastro na Equipe Fictícia foi aprovado.\n\n'
      + 'Para entrar no app: abra https://overtraining.app/aluno/entrar, digite o e-mail ana@exemplo.test e toque em receber o código. '
      + 'Enviamos um código de 6 dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.\n\n'
      + 'Antes de começar, responda a anamnese por este link (ele vale uma vez): https://overtraining.app/anamnese#codigo=abc123',
    );
    expect(m).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('sem acesso liberado não promete o código; sem anamnese não cita link', () => {
    const m = mensagemDeBoasVindas({ acessoLiberado: false, emailDeAcesso: null, anamneseLink: null }, { nome: null, consultoria: null });
    expect(m).toBe('Oi! Seu cadastro na sua consultoria foi aprovado.\n\nEm seguida enviamos o seu acesso ao app.');
  });
  it('wa.me/55 com a mensagem; sem WhatsApp válido, sem link', () => {
    expect(linkDasBoasVindas('(45) 99999-8888', 'Oi')).toBe('https://wa.me/5545999998888?text=Oi');
    expect(linkDasBoasVindas(null, 'Oi')).toBeNull();
  });
  it('avisos: e-mail em uso, sem e-mail e anamnese que não saiu', () => {
    const base = { emailEmUso: false, acessoLiberado: true, conviteContingencia: false, anamneseId: 'a1', anamneseLink: 'l' };
    expect(avisosDaAprovacao(base, true)).toEqual([]);
    expect(avisosDaAprovacao({ ...base, emailEmUso: true, acessoLiberado: false, conviteContingencia: true }, true)[0]).toMatch(/já é de outra conta/);
    expect(avisosDaAprovacao({ ...base, acessoLiberado: false, conviteContingencia: true }, true)[0]).toMatch(/faltou o e-mail/);
    expect(avisosDaAprovacao({ ...base, anamneseId: null, anamneseLink: null }, true)).toEqual(['A anamnese não foi enviada. Envie pela ficha do aluno.']);
    expect(avisosDaAprovacao({ ...base, anamneseId: null, anamneseLink: null }, false)).toEqual([]);
  });
});
