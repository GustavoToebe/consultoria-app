import { ErroApi } from '@plataforma/web';

import {
  acoesDoAcesso, comMotivoVisivel, contaSemSenha, ehFinanceiroIndisponivel, ROTULO_DA_SENHA, temAcoesNoMenu, errosDoNovoEmail, MENSAGEM_EMAIL_EM_USO, MENSAGEM_FINANCEIRO_INDISPONIVEL,
  MOTIVO_SEM_COBRANCA_VENCIDA, motivoDoAcesso, motivoVisivel, notaDoAcessoDesativado, seloDoMotivo,
  TEXTO_ACESSO_DESATIVADO, TEXTO_ACESSO_PAUSADO, textosDaPausaAutomatica, traduzirErroDoAcesso, ultimoLoginNaLinha,
} from './acessoAoApp';
import { seloDaSituacao } from './cabecalhoDaFicha';
import { seloDoAcesso } from './cadastroDoAluno';
import { selosDeExcecaoDoAluno } from './selosDaLinhaDeAluno';

// Acesso ao app: desativar (25/11) e pausar por atraso (26/11), um cartão e um selo.
describe('selo e nota do acesso desativado ou pausado', () => {
  const agora = new Date('2026-11-25T15:00:00Z');
  test('motivo: o da API, nulo sem ele', () => {
    expect(motivoDoAcesso({ acessoDesativadoMotivo: 'MANUAL' })).toBe('MANUAL');
    expect(motivoDoAcesso({ acessoDesativadoMotivo: 'ATRASO' })).toBe('ATRASO');
    expect(motivoDoAcesso({ acessoDesativadoMotivo: null })).toBeNull();
    expect(motivoDoAcesso({})).toBeNull();
  });
  test('selo: pausado âmbar, desativado neutro com o ponto, as mesmas palavras de todo lugar', () => {
    expect(seloDoMotivo('ATRASO')).toEqual({ texto: TEXTO_ACESSO_PAUSADO, tipo: 'atencao' });
    expect(seloDoMotivo('MANUAL')).toEqual({ texto: TEXTO_ACESSO_DESATIVADO, tipo: 'neutro', ponto: true });
    expect(seloDoMotivo(null)).toBeNull();
    expect([TEXTO_ACESSO_PAUSADO, TEXTO_ACESSO_DESATIVADO]).toEqual(['Acesso pausado', 'Acesso desativado']);
  });
  test('nota: a data de Brasília sem o ano corrente, no selo nunca', () => {
    expect(notaDoAcessoDesativado('MANUAL', '2026-11-20T12:00:00Z', agora)).toBe('Desativado em 20/11. O aluno não entra até ser reativado. Nada foi apagado.');
    // 01:30 UTC de 20/11 ainda é 19/11 em Brasília.
    expect(notaDoAcessoDesativado('MANUAL', '2026-11-20T01:30:00Z', agora)).toMatch(/^Desativado em 19\/11\./);
    expect(notaDoAcessoDesativado('ATRASO', '2025-12-30T12:00:00Z', agora)).toBe('Pausado em 30/12/2025 por cobrança vencida. O aluno só vê as cobranças em aberto; o acesso volta ao quitar.');
  });
  test('nota sem data ou com data malformada: só a frase', () => {
    expect(notaDoAcessoDesativado('MANUAL', null, agora)).toBe('O aluno não entra até ser reativado. Nada foi apagado.');
    expect(notaDoAcessoDesativado('ATRASO', 'ontem', agora)).toMatch(/^O aluno só vê as cobranças em aberto/);
  });
});

// Sem FINANCEIRO_LER o atraso não aparece (26/11): o ATRASO vira MANUAL antes de qualquer selo, nota ou ação.
describe('motivoVisivel', () => {
  test('ATRASO sem FINANCEIRO_LER é MANUAL; com ele, o que veio; o resto não muda', () => {
    expect(motivoVisivel('ATRASO', false)).toBe('MANUAL');
    expect(motivoVisivel('ATRASO', true)).toBe('ATRASO');
    expect(motivoVisivel('MANUAL', false)).toBe('MANUAL');
    expect(motivoVisivel(null, false)).toBeNull();
    expect(motivoVisivel(undefined, false)).toBeNull();
  });
  test('comMotivoVisivel troca só o motivo e devolve o mesmo objeto quando nada muda', () => {
    const atraso = { id: 'a', acessoDesativadoMotivo: 'ATRASO' as const };
    expect(comMotivoVisivel(atraso, false)).toEqual({ id: 'a', acessoDesativadoMotivo: 'MANUAL' });
    expect(atraso.acessoDesativadoMotivo).toBe('ATRASO');
    expect(comMotivoVisivel(atraso, true)).toBe(atraso);
    const livre = { id: 'b', acessoDesativadoMotivo: null };
    expect(comMotivoVisivel(livre, false)).toBe(livre);
  });
  test('ATRASO sem FINANCEIRO_LER nunca vira "Acesso pausado", a nota de cobrança vencida nem a ação de pausa', () => {
    const base = { ativo: true, anonimizado: false, temAcesso: true, aguardandoPrimeiroAcesso: false };
    const aluno = comMotivoVisivel({ ...base, acessoDesativadoMotivo: 'ATRASO' as const }, false);
    const motivo = motivoDoAcesso(aluno);
    expect(seloDoAcesso(aluno)).toEqual({ texto: TEXTO_ACESSO_DESATIVADO, tipo: 'neutro', ponto: true });
    expect(seloDaSituacao(aluno).texto).toBe(TEXTO_ACESSO_DESATIVADO);
    expect(selosDeExcecaoDoAluno({ ativo: true, temAcesso: true, acessoDesativadoMotivo: motivo })).toEqual([
      { texto: TEXTO_ACESSO_DESATIVADO, tipo: 'neutro', ponto: true }]);
    expect(notaDoAcessoDesativado(motivo!, '2026-11-20T12:00:00Z', new Date('2026-11-25T15:00:00Z'))).not.toMatch(/Pausado|cobrança vencida/);
    // Sem FINANCEIRO_LER a tela também não pode pausar nem reativar pelo Financeiro.
    expect(acoesDoAcesso(aluno, { convite: true, financeiro: false, pausarVisivel: false }, null)).toEqual({ reativar: 'desativacao', pausar: null, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false });
  });
});

describe('acoesDoAcesso', () => {
  const ativo = { ativo: true, anonimizado: false, temAcesso: true, acessoDesativadoMotivo: null } as const;
  const tudo = { convite: true, financeiro: true, pausarVisivel: true };
  test('acesso normal: pausar (com cobrança vencida) e desativar no ⋯, sem reativar', () => {
    expect(acoesDoAcesso(ativo, tudo, true)).toEqual({ reativar: null, pausar: { motivo: null }, desativar: true, pausaAutomatica: null, senha: 'NOVA', conviteNaLinha: false });
  });
  test('sem cobrança vencida: pausar desabilitado com o motivo; sem saber (null), habilitado', () => {
    expect(acoesDoAcesso(ativo, tudo, false).pausar).toEqual({ motivo: MOTIVO_SEM_COBRANCA_VENCIDA });
    expect(acoesDoAcesso(ativo, tudo, null).pausar).toEqual({ motivo: null });
  });
  test('cada ação só com a sua permissão', () => {
    expect(acoesDoAcesso(ativo, { ...tudo, financeiro: false }, true)).toEqual({ reativar: null, pausar: null, desativar: true, pausaAutomatica: null, senha: 'NOVA', conviteNaLinha: false });
    expect(acoesDoAcesso(ativo, { ...tudo, convite: false }, true)).toEqual({ reativar: null, pausar: { motivo: null }, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false });
    // Financeiro desligado: sem a cobrança vencida para conferir, o pausar some.
    expect(acoesDoAcesso(ativo, { ...tudo, pausarVisivel: false }, null).pausar).toBeNull();
  });
  test('MANUAL: só o reativar da equipe (ALUNO_CONVITE); nada no ⋯', () => {
    const manual = { ...ativo, acessoDesativadoMotivo: 'MANUAL' } as const;
    expect(acoesDoAcesso(manual, tudo, true)).toEqual({ reativar: 'desativacao', pausar: null, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false });
    expect(acoesDoAcesso(manual, { ...tudo, convite: false }, true).reativar).toBeNull();
  });
  test('ATRASO: o reativar do Financeiro e, no ⋯, só desativar (troca para MANUAL)', () => {
    const atraso = { ...ativo, acessoDesativadoMotivo: 'ATRASO' } as const;
    expect(acoesDoAcesso(atraso, tudo, true)).toEqual({ reativar: 'pausa', pausar: null, desativar: true, pausaAutomatica: null, senha: 'NOVA', conviteNaLinha: false });
    expect(acoesDoAcesso(atraso, { ...tudo, financeiro: false }, true).reativar).toBeNull();
    // Pausado sem conta (a API deixa): reativar ainda aparece; desativar não (409 ALUNO_SEM_ACESSO).
    expect(acoesDoAcesso({ ...atraso, temAcesso: false }, tudo, true)).toEqual({ reativar: 'pausa', pausar: null, desativar: false, pausaAutomatica: null, senha: 'EMAIL_E_SENHA', conviteNaLinha: false });
  });
  test('sem conta: nada a pausar nem desativar', () => {
    expect(acoesDoAcesso({ ...ativo, temAcesso: false }, tudo, true)).toEqual({ reativar: null, pausar: null, desativar: false, pausaAutomatica: null, senha: 'EMAIL_E_SENHA', conviteNaLinha: false });
  });
  test('pausa automática: o item só com FINANCEIRO_ALTERAR, o financeiro à vista e o campo vindo na ficha', () => {
    expect(acoesDoAcesso({ ...ativo, pausaAutomaticaNunca: false }, tudo, true).pausaAutomatica).toEqual({ nunca: false });
    expect(acoesDoAcesso({ ...ativo, pausaAutomaticaNunca: true }, tudo, true).pausaAutomatica).toEqual({ nunca: true });
    // Pausado por atraso também (vale para depois de quitar); ausente = sem saber, sem item.
    expect(acoesDoAcesso({ ...ativo, acessoDesativadoMotivo: 'ATRASO', pausaAutomaticaNunca: false }, tudo, true).pausaAutomatica).toEqual({ nunca: false });
    expect(acoesDoAcesso(ativo, tudo, true).pausaAutomatica).toBeNull();
    for (const sem of [{ financeiro: false }, { pausarVisivel: false }]) {
      expect(acoesDoAcesso({ ...ativo, pausaAutomaticaNunca: true }, { ...tudo, ...sem }, true).pausaAutomatica).toBeNull();
    }
    expect(acoesDoAcesso({ ...ativo, temAcesso: false, pausaAutomaticaNunca: false }, tudo, true).pausaAutomatica).toBeNull();
    expect(acoesDoAcesso({ ...ativo, acessoDesativadoMotivo: 'MANUAL', pausaAutomaticaNunca: false }, tudo, true).pausaAutomatica).toBeNull();
    expect(acoesDoAcesso({ ...ativo, ativo: false, pausaAutomaticaNunca: false }, tudo, true).pausaAutomatica).toBeNull();
    expect(textosDaPausaAutomatica(false).rotulo).toBe('Nunca pausar automaticamente este aluno');
    expect(textosDaPausaAutomatica(true).rotulo).toBe('Voltar a pausar automaticamente');
  });
  test('inativo ou anonimizado: nenhuma ação, nem reativar', () => {
    expect(acoesDoAcesso({ ...ativo, ativo: false, acessoDesativadoMotivo: 'MANUAL' }, tudo, true)).toEqual({ reativar: null, pausar: null, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false });
    expect(acoesDoAcesso({ ...ativo, anonimizado: true, acessoDesativadoMotivo: 'ATRASO' }, tudo, true)).toEqual({ reativar: null, pausar: null, desativar: false, pausaAutomatica: null, senha: null, conviteNaLinha: false });
  });
});

// 05/12: a senha volta para a linha Senha e o ⋯ fica com a pausa e o desativar; 10/12: o convite da conta sem senha vai para a
// linha Convite (saiu do ⋯).
describe('senha na linha e itens do ⋯ por estado', () => {
  const base = { ativo: true, anonimizado: false, temAcesso: true, acessoDesativadoMotivo: null, aguardandoPrimeiroAcesso: false } as const;
  const tudo = { convite: true, financeiro: true, pausarVisivel: true };
  const semSenha = { ...base, temSenhaDefinida: false };
  const comSenha = { ...base, temSenhaDefinida: true };
  test('sem conta: "Definir e-mail e senha" na linha; nada no ⋯ (o convite tem a linha própria)', () => {
    const a = acoesDoAcesso({ ...base, temAcesso: false }, tudo, null);
    expect(a.senha).toBe('EMAIL_E_SENHA');
    expect(ROTULO_DA_SENHA[a.senha!]).toBe('Definir e-mail e senha');
    expect(a.conviteNaLinha).toBe(false);
    expect(temAcoesNoMenu(a)).toBe(false);
  });
  test('conta sem senha: "Definir senha provisória" e o convite nas linhas; o ⋯ fica com o desativar', () => {
    const a = acoesDoAcesso(semSenha, tudo, true);
    expect(ROTULO_DA_SENHA[a.senha!]).toBe('Definir senha provisória');
    expect(a.conviteNaLinha).toBe(true);
    expect(temAcoesNoMenu({ ...a, desativar: false, pausar: null, pausaAutomatica: null })).toBe(false);
    expect(temAcoesNoMenu(a)).toBe(true);
  });
  test('com senha (ou provisória pendente, ou o campo ausente): "Definir nova senha" e sem convite', () => {
    for (const aluno of [comSenha, { ...semSenha, aguardandoPrimeiroAcesso: true }, base]) {
      const a = acoesDoAcesso(aluno, tudo, true);
      expect(ROTULO_DA_SENHA[a.senha!]).toBe('Definir nova senha');
      expect(a.conviteNaLinha).toBe(false);
    }
    expect(contaSemSenha({ ...semSenha, aguardandoPrimeiroAcesso: true })).toBe(false);
    expect(contaSemSenha({ ...semSenha, temAcesso: false })).toBe(false);
  });
  test('com senha e só o convite (sem financeiro): o ⋯ ainda tem o desativar', () => {
    expect(temAcoesNoMenu(acoesDoAcesso(comSenha, { ...tudo, financeiro: false }, true))).toBe(true);
  });
  test('pausado por atraso (pela equipe ou pela pausa automática, o mesmo ATRASO): a senha e o convite (sem senha) seguem nas linhas; o ⋯ tem o desativar', () => {
    const atrasoSemSenha = acoesDoAcesso({ ...semSenha, acessoDesativadoMotivo: 'ATRASO' }, tudo, true);
    expect(atrasoSemSenha).toMatchObject({ reativar: 'pausa', pausar: null, desativar: true, senha: 'PROVISORIA', conviteNaLinha: true });
    const atrasoComSenha = acoesDoAcesso({ ...comSenha, acessoDesativadoMotivo: 'ATRASO' }, tudo, true);
    expect(atrasoComSenha).toMatchObject({ senha: 'NOVA', conviteNaLinha: false, desativar: true });
  });
  test('acesso desativado (MANUAL): sem senha, sem convite e sem ⋯; só o reativar', () => {
    for (const aluno of [semSenha, comSenha]) {
      const a = acoesDoAcesso({ ...aluno, acessoDesativadoMotivo: 'MANUAL' }, tudo, true);
      expect(a).toMatchObject({ reativar: 'desativacao', senha: null, conviteNaLinha: false });
      expect(temAcoesNoMenu(a)).toBe(false);
    }
  });
  test('sem ALUNO_CONVITE: sem senha, convite nem desativar; o ⋯ só com o Financeiro', () => {
    const a = acoesDoAcesso(semSenha, { ...tudo, convite: false }, true);
    expect(a).toMatchObject({ senha: null, conviteNaLinha: false, desativar: false });
    expect(temAcoesNoMenu(a)).toBe(true);
    const nada = acoesDoAcesso(semSenha, { convite: false, financeiro: false, pausarVisivel: false }, true);
    expect(nada.senha).toBeNull();
    expect(temAcoesNoMenu(nada)).toBe(false);
  });
});

describe('errosDoNovoEmail', () => {
  const atual = 'aluno@exemplo.test';
  test('vazio, formato e confirmação vazia', () => {
    expect(errosDoNovoEmail('', '', atual)).toEqual({ email: 'Informe o novo e-mail.', confirmacao: 'Repita o novo e-mail.' });
    expect(errosDoNovoEmail('sem-arroba', 'sem-arroba', atual).email).toBe('Informe um e-mail válido, como nome@exemplo.com.');
    expect(errosDoNovoEmail(`${'a'.repeat(250)}@x.test`, '', atual).email).toBe('Informe um e-mail válido, como nome@exemplo.com.');
  });
  test('igual ao atual, sem diferença de caixa nem espaços', () => {
    expect(errosDoNovoEmail('  ALUNO@exemplo.test ', 'aluno@exemplo.test', atual).email).toBe('Este já é o e-mail de acesso do aluno. Informe outro.');
  });
  test('os dois precisam ser iguais (caixa não conta)', () => {
    expect(errosDoNovoEmail('novo@exemplo.test', 'outro@exemplo.test', atual)).toEqual({ confirmacao: 'Os dois e-mails não são iguais.' });
    expect(errosDoNovoEmail('novo@exemplo.test', ' NOVO@exemplo.test', atual)).toEqual({});
    expect(errosDoNovoEmail('novo@exemplo.test', 'novo@exemplo.test', null)).toEqual({});
  });
});

describe('traduzirErroDoAcesso', () => {
  test('e-mail em uso vai para o campo, com o texto do app', () => {
    expect(traduzirErroDoAcesso(new ErroApi(409, 'EMAIL_EM_USO', 'Conflito.'))).toEqual({ campos: { email: MENSAGEM_EMAIL_EM_USO }, mensagem: null });
  });
  test('recusas pelo código, não pelo texto da API', () => {
    expect(traduzirErroDoAcesso(new ErroApi(409, 'ACESSO_DESATIVADO', 'x')).mensagem).toMatch(/^O acesso deste aluno está desativado\./);
    expect(traduzirErroDoAcesso(new ErroApi(409, 'ALUNO_SEM_ACESSO', 'x')).mensagem).toMatch(/ainda não tem conta/);
    expect(traduzirErroDoAcesso(new ErroApi(409, 'ALUNO_INATIVO', 'x')).mensagem).toMatch(/^Aluno inativo: reative pelo menu ⋯ do aluno/);
    // 26/11: pausar quem a equipe desativou e pausar sem cobrança vencida, pelo código.
    expect(traduzirErroDoAcesso(new ErroApi(409, 'ACESSO_JA_DESATIVADO', 'x')).mensagem).toBe('O acesso deste aluno foi desativado pela equipe. Só "Reativar acesso", em Acesso ao app, o libera.');
    expect(traduzirErroDoAcesso(new ErroApi(409, 'SEM_COBRANCA_VENCIDA', 'x')).mensagem).toMatch(/não tem cobrança vencida em aberto/);
  });
  test('outro erro: a mensagem da API', () => {
    expect(traduzirErroDoAcesso(new ErroApi(500, null, 'Falhou no servidor.'))).toEqual({ campos: {}, mensagem: 'Falhou no servidor.' });
  });
});

// ficha: acesso ao app (24/11)
describe('503 FINANCEIRO_INDISPONIVEL ao pausar', () => {
  test('é reconhecido pelo código e tem o texto fixo do toast; outros erros não', () => {
    expect(MENSAGEM_FINANCEIRO_INDISPONIVEL).toBe('Não foi possível verificar as cobranças agora. Tente de novo em instantes.');
    expect(ehFinanceiroIndisponivel(new ErroApi(503, 'FINANCEIRO_INDISPONIVEL', 'Desligado.'))).toBe(true);
    expect(ehFinanceiroIndisponivel(new ErroApi(409, 'SEM_COBRANCA_VENCIDA', 'x'))).toBe(false);
    expect(ehFinanceiroIndisponivel(new ErroApi(500, null, 'x'))).toBe(false);
    expect(ehFinanceiroIndisponivel(new Error('x'))).toBe(false);
  });
});

describe('ultimoLoginNaLinha', () => {
  // 23/11/2026 12:00 em Brasília.
  const agora = new Date('2026-11-23T15:00:00Z');

  test('hoje e ontem com a hora de Brasília; a data completa na dica', () => {
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: '2026-11-23T13:05:00Z' }, agora)).toEqual({ rotulo: 'Último login', texto: 'Hoje, 10:05', exata: '23/11/2026 às 10:05' });
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: '2026-11-22T21:38:00Z' }, agora)).toEqual({ rotulo: 'Último login', texto: 'Ontem, 18:38', exata: '22/11/2026 às 18:38' });
  });

  test('a virada do dia é a de Brasília, não a do UTC', () => {
    // 01:00 UTC de 23/11 ainda é 22h de 22/11 em Brasília.
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: '2026-11-23T01:00:00Z' }, agora).texto).toBe('Ontem, 22:00');
  });

  test('mais longe: data curta e hora; o ano só se for outro', () => {
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: '2026-11-17T15:30:00Z' }, agora).texto).toBe('17/11 12:30');
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: '2025-12-30T15:30:00Z' }, agora).texto).toBe('30/12/2025 12:30');
  });

  test('ACESSO diz "Último acesso ao app"; login nunca é chamado de acesso', () => {
    expect(ultimoLoginNaLinha({ tipo: 'ACESSO', em: '2026-11-23T13:05:00Z' }, agora).rotulo).toBe('Último acesso ao app');
  });

  test('nunca entrou, instante malformado ou tipo desconhecido: "Último login" sem texto', () => {
    const vazio = { rotulo: 'Último login', texto: null, exata: null };
    expect(ultimoLoginNaLinha(null, agora)).toEqual(vazio);
    expect(ultimoLoginNaLinha(undefined, agora)).toEqual(vazio);
    expect(ultimoLoginNaLinha({ tipo: 'LOGIN', em: 'ontem' }, agora)).toEqual(vazio);
    expect(ultimoLoginNaLinha({ tipo: 'OUTRO' as never, em: '2026-11-23T12:00:00Z' }, agora)).toEqual(vazio);
  });
});
