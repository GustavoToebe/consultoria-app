import { ErroApi } from '@plataforma/web';

import { perfilDoEu } from './perfilDaSessao';
import {
  bloqueioDaEntrada, bloqueioDoTeste, ehAtrasoDePagamento, ehTesteEncerrado, MENSAGEM_DO_ALUNO_PAUSADO, soParaAssinar, TEXTOS_DO_FIM_NA_ENTRADA,
} from './testeEncerrado';
import type { EuResponse } from '../api/tipos';

const EQUIPE = 'O período de teste desta consultoria terminou. Fale com o administrador da consultoria.';
const ALUNO = 'O acesso do seu treinador está suspenso. Fale com ele.';
const bloqueado = (mensagem: string, campo: string | null = 'TESTE_ENCERRADO') =>
  new ErroApi(403, 'ACESSO_BLOQUEADO', mensagem, campo ? [{ field: campo, message: mensagem }] : []);

describe('teste encerrado', () => {
  it('o /eu do Administrador bloqueado marca o perfil só para assinar', () => {
    expect(soParaAssinar({ bloqueio: { motivo: 'TESTE_ENCERRADO' } })).toBe(true);
    expect(soParaAssinar({ bloqueio: { motivo: 'OUTRO' } })).toBe(false);
    expect(soParaAssinar({})).toBe(false);
    const eu = { usuario: { id: 'u', nome: 'Fulana', papel: 'TREINADOR' }, marca: {}, bloqueio: { motivo: 'TESTE_ENCERRADO' } } as unknown as EuResponse;
    expect(perfilDoEu(eu).testeEncerrado).toBe(true);
    expect(perfilDoEu({ ...eu, bloqueio: undefined }).testeEncerrado).toBe(false);
    expect(perfilDoEu(eu).testeJaUsado).toBe(false);
    expect(perfilDoEu({ ...eu, bloqueio: { motivo: 'TESTE_ENCERRADO', testeJaUsado: true } }).testeJaUsado).toBe(true);
    expect(perfilDoEu({ ...eu, bloqueio: { motivo: 'OUTRO', testeJaUsado: true } }).testeJaUsado).toBe(false);
  });

  it('reconhece só o 403 com o motivo do teste encerrado', () => {
    expect(ehTesteEncerrado(bloqueado(EQUIPE))).toBe(true);
    expect(ehTesteEncerrado(bloqueado('Suspensa.', null))).toBe(false);
    expect(ehTesteEncerrado(new ErroApi(401, 'NAO_AUTENTICADO', 'x'))).toBe(false);
    expect(ehTesteEncerrado(new Error('x'))).toBe(false);
  });

  it('diz às telas do fim se é aluno e qual o contato público do treinador', () => {
    const doAluno = (...extras: { field: string; message: string }[]) => new ErroApi(403, 'ACESSO_BLOQUEADO', ALUNO,
      [{ field: 'TESTE_ENCERRADO', message: ALUNO }, { field: 'PAPEL', message: 'ALUNO' }, ...extras]);
    expect(bloqueioDoTeste(doAluno({ field: 'WHATSAPP_DO_TREINADOR', message: '45999998888' })))
      .toEqual({ aluno: true, whatsappDoTreinador: '45999998888' });
    expect(bloqueioDoTeste(doAluno())).toEqual({ aluno: true, whatsappDoTreinador: null });
    expect(bloqueioDoTeste(bloqueado(EQUIPE))).toEqual({ aluno: false, whatsappDoTreinador: null });
    expect(bloqueioDoTeste(bloqueado('Em atraso.', 'ATRASO_PAGAMENTO'))).toBeNull();
    expect(bloqueioDaEntrada(doAluno(), 'ALUNO')).toBe(ALUNO);
  });

  it('o atraso do pagamento entra só para pagar, sem virar teste encerrado', () => {
    const eu = { usuario: { id: 'u', nome: 'Fulana', papel: 'TREINADOR' }, marca: {}, bloqueio: { motivo: 'ATRASO_PAGAMENTO' } } as unknown as EuResponse;
    expect(perfilDoEu(eu).pagamentoAtrasado).toBe(true);
    expect(perfilDoEu(eu).testeEncerrado).toBe(false);
    expect(perfilDoEu({ ...eu, bloqueio: undefined }).pagamentoAtrasado).toBe(false);
    expect(ehAtrasoDePagamento(bloqueado('Em atraso.', 'ATRASO_PAGAMENTO'))).toBe(true);
    expect(ehAtrasoDePagamento(bloqueado(EQUIPE))).toBe(false);
    expect(ehTesteEncerrado(bloqueado('Em atraso.', 'ATRASO_PAGAMENTO'))).toBe(false);
  });

  it('a entrada mostra a mensagem do servidor de qualquer bloqueio da consultoria', () => {
    expect(bloqueioDaEntrada(bloqueado(EQUIPE), 'TREINADOR')).toBe(EQUIPE);
    expect(bloqueioDaEntrada(bloqueado(ALUNO), 'ALUNO')).toBe(ALUNO);
    expect(bloqueioDaEntrada(bloqueado('O acesso desta consultoria está suspenso.', null), 'TREINADOR')).toBe('O acesso desta consultoria está suspenso.');
  });

  it('sem mensagem, o texto do público; outro erro não é bloqueio', () => {
    expect(bloqueioDaEntrada(new ErroApi(403, 'ACESSO_BLOQUEADO', ''), 'ALUNO')).toBe(ALUNO);
    expect(bloqueioDaEntrada(new ErroApi(401, 'CREDENCIAIS_INVALIDAS', 'x'), 'ALUNO')).toBeNull();
    expect(bloqueioDaEntrada(new ErroApi(403, 'PERMISSAO_NEGADA', 'x'), 'TREINADOR')).toBeNull();
    expect(bloqueioDaEntrada(null, 'TREINADOR')).toBeNull();
  });
});

it('a tela do aluno e a mensagem pronta não falam de teste, plano nem dinheiro', () => {
  const { titulo, subtitulo, itens } = TEXTOS_DO_FIM_NA_ENTRADA.aluno;
  expect([titulo, subtitulo, ...itens, MENSAGEM_DO_ALUNO_PAUSADO].join(' '))
    .not.toMatch(/teste|plano|pag(ar|amento)|cobran|assin|fatura|regulariz|venc|R\$/i);
});
