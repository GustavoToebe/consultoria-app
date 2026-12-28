import { ErroApi } from '@plataforma/web';

import {
  acessoAoAssinar, documentoParaEnviar, erroDaAssinatura, erroDoDocumento, limitesDoPlano, manterTentativa, mascaraDoDocumento,
  nomeDaFuncionalidade, oferecerPlanos, pedidoDeAssinatura, precoDoPlano, tentativaPara,
} from './assinatura';

const erro = (status: number, codigo: string | null, mensagem = 'Mensagem do servidor.') => new ErroApi(status, codigo, mensagem);

describe('oferecerPlanos', () => {
  it('oferece em teste, com o teste encerrado e sem contratação', () => {
    expect(oferecerPlanos({ situacaoComercial: 'TRIAL', testeEncerrado: false, contaExiste: true })).toBe(true);
    expect(oferecerPlanos({ situacaoComercial: 'BLOQUEADA', testeEncerrado: true, contaExiste: true })).toBe(true);
    expect(oferecerPlanos({ situacaoComercial: null, testeEncerrado: false, contaExiste: false })).toBe(true);
  });
  it('não oferece com plano contratado', () => {
    expect(oferecerPlanos({ situacaoComercial: 'ATIVA', testeEncerrado: false, contaExiste: true })).toBe(false);
    expect(oferecerPlanos({ situacaoComercial: 'INADIMPLENTE', testeEncerrado: false, contaExiste: true })).toBe(false);
  });
});

describe('acessoAoAssinar', () => {
  const ligado = { pagarNoIos: true, pagarNoAndroid: true };
  const desligado = { pagarNoIos: false, pagarNoAndroid: false };
  it('libera o administrador na web', () => {
    expect(acessoAoAssinar({ administrador: true, suporte: false, plataforma: 'web', chaves: desligado })).toEqual({ pode: true });
  });
  it('no celular segue a chave da plataforma (regra das lojas)', () => {
    expect(acessoAoAssinar({ administrador: true, suporte: false, plataforma: 'ios', chaves: desligado }).pode).toBe(false);
    expect(acessoAoAssinar({ administrador: true, suporte: false, plataforma: 'android', chaves: desligado }).pode).toBe(false);
    expect(acessoAoAssinar({ administrador: true, suporte: false, plataforma: 'android', chaves: ligado }).pode).toBe(true);
  });
  it('recusa com motivo o suporte e quem não é administrador', () => {
    const suporte = acessoAoAssinar({ administrador: true, suporte: true, plataforma: 'web', chaves: ligado });
    expect(suporte).toEqual({ pode: false, motivo: expect.stringContaining('suporte') });
    const membro = acessoAoAssinar({ administrador: false, suporte: false, plataforma: 'web', chaves: ligado });
    expect(membro).toEqual({ pode: false, motivo: 'Só o administrador da consultoria pode assinar um plano.' });
  });
});

describe('textos do plano', () => {
  it('preço mensal com e sem valor por aluno', () => {
    expect(precoDoPlano({ baseMensal: 99, valorPorAluno: 2.5 })).toBe('R$\u00a099,00 por mês + R$\u00a02,50 por aluno ativo');
    expect(precoDoPlano({ baseMensal: 1490, valorPorAluno: 0 })).toBe('R$\u00a01.490,00 por mês');
  });
  it('limites: nulo é sem limite, nunca zero', () => {
    expect(limitesDoPlano({ limiteAlunos: 50, limiteEquipe: 3 })).toBe('Até 50 alunos · até 3 na equipe');
    expect(limitesDoPlano({ limiteAlunos: 1, limiteEquipe: null })).toBe('Até 1 aluno · equipe sem limite');
    expect(limitesDoPlano({ limiteAlunos: null, limiteEquipe: 0 })).toBe('Alunos sem limite · até 0 na equipe');
  });
  it('funcionalidade do catálogo ganha nome; a desconhecida fica como veio', () => {
    expect(nomeDaFuncionalidade('PDF')).toBe('PDF do treino e da dieta');
    expect(nomeDaFuncionalidade('Suporte por e-mail')).toBe('Suporte por e-mail');
  });
});

describe('documento', () => {
  it('máscara de CPF até 11 dígitos e de CNPJ depois (também o alfanumérico)', () => {
    expect(mascaraDoDocumento('52998224725')).toBe('529.982.247-25');
    expect(mascaraDoDocumento('5299')).toBe('529.9');
    expect(mascaraDoDocumento('11222333000181')).toBe('11.222.333/0001-81');
    expect(mascaraDoDocumento('12abc345')).toBe('12.ABC.345');
  });
  it('valida pelo pacote da plataforma', () => {
    expect(erroDoDocumento('')).toBe('Informe o CPF ou o CNPJ de quem vai pagar.');
    expect(erroDoDocumento('529.982.247-25')).toBeNull();
    expect(erroDoDocumento('529.982.247-24')).toBe('CPF inválido. Confira os números.');
    expect(erroDoDocumento('11.222.333/0001-81')).toBeNull();
    expect(erroDoDocumento('11.222.333/0001-80')).toBe('CNPJ inválido. Confira os caracteres.');
    expect(erroDoDocumento('1234')).toBe('Digite os 11 números do CPF ou os 14 caracteres do CNPJ.');
  });
  it('vai à API sem pontuação', () => {
    expect(documentoParaEnviar('11.222.333/0001-81')).toBe('11222333000181');
  });
});

describe('pedido e idempotência', () => {
  it('sempre mensal, com o aceite; documento só quando informado', () => {
    expect(pedidoDeAssinatura('PRO', null)).toEqual({ planoCodigo: 'PRO', periodicidade: 'MENSAL', aceiteTermos: true });
    expect(pedidoDeAssinatura('PRO', '529.982.247-25')).toEqual({ planoCodigo: 'PRO', periodicidade: 'MENSAL', aceiteTermos: true, documento: '52998224725' });
  });
  it('repete a chave com o mesmo corpo e troca quando o corpo muda', () => {
    let n = 0;
    const gerar = () => `chave-${++n}`;
    const primeira = tentativaPara(null, pedidoDeAssinatura('PRO', null), gerar);
    expect(primeira.chave).toBe('chave-1');
    expect(tentativaPara(primeira, pedidoDeAssinatura('PRO', null), gerar)).toBe(primeira);
    expect(tentativaPara(primeira, pedidoDeAssinatura('BASICO', null), gerar).chave).toBe('chave-2');
    expect(tentativaPara(primeira, pedidoDeAssinatura('PRO', '52998224725'), gerar).chave).toBe('chave-3');
  });
  it('guarda a tentativa quando o resultado é incerto (sem resposta ou 5xx), não nas respostas definitivas', () => {
    expect(manterTentativa(erro(0, 'SEM_CONEXAO'))).toBe(true);
    expect(manterTentativa(erro(502, 'CENTRAL_INDISPONIVEL'))).toBe(true);
    expect(manterTentativa(erro(503, 'CENTRAL_INDISPONIVEL'))).toBe(true);
    expect(manterTentativa(erro(500, null))).toBe(true);
    expect(manterTentativa(erro(409, 'ASSINATURA_PENDENTE'))).toBe(false);
    expect(manterTentativa(erro(422, 'DOCUMENTO_OBRIGATORIO'))).toBe(false);
    expect(manterTentativa(new Error('x'))).toBe(false);
  });
});

describe('erroDaAssinatura', () => {
  it.each([
    ['DOCUMENTO_OBRIGATORIO', 'documento'], ['DOCUMENTO_INVALIDO', 'documento'], ['DOCUMENTO_DIVERGENTE', 'documento'],
    ['DOCUMENTO_EM_USO', 'documento'], ['ASSINATURA_PENDENTE', 'pendente'], ['TROCA_IMEDIATA_PENDENTE', 'pendente'],
    ['CENTRAL_INDISPONIVEL', 'tentarDeNovo'], ['PAGAMENTO_INDISPONIVEL', 'tentarDeNovo'], ['IDEMPOTENCY_KEY_CONFLITO', 'tentarDeNovo'],
    ['PLANO_NAO_ASSINAVEL', 'planos'], ['PERIODICIDADE_INDISPONIVEL', 'geral'], ['CONTRATACAO_NAO_EM_TESTE', 'conta'],
    ['PERIODO_JA_COBRADO', 'conta'],
  ])('%s → %s', (codigo, tipo) => {
    const e = erroDaAssinatura(erro(409, codigo));
    expect(e.tipo).toBe(tipo);
    expect(e.texto).not.toBe('Mensagem do servidor.');
  });
  it('sem conexão promete que repetir não cria outra cobrança', () => {
    expect(erroDaAssinatura(erro(0, 'SEM_CONEXAO'))).toEqual({ tipo: 'tentarDeNovo', texto: expect.stringContaining('não será criada outra cobrança') });
  });
  it('5xx sem código é tentar de novo; o resto usa a mensagem do servidor', () => {
    expect(erroDaAssinatura(erro(502, null)).tipo).toBe('tentarDeNovo');
    expect(erroDaAssinatura(erro(403, 'PERMISSAO_NEGADA', 'Sem permissão.'))).toEqual({ tipo: 'geral', texto: 'Sem permissão.' });
    expect(erroDaAssinatura(new Error('x')).tipo).toBe('geral');
  });
});
