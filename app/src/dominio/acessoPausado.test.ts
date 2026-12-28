import { ErroApi } from '@plataforma/web';

import type { CobrancaDoAluno } from '../api/financeiroTipos';
import {
  acaoDeLinkPreferida, acaoPrincipalDoPausado, AVISO_AINDA_PAUSADO_SEM_PAGAR, avisoAoVerificar, bloqueiaOAcesso, CODIGO_ACESSO_PAUSADO,
  cobrancasDoAcessoPausado, ehAcessoPausado, mensagemDoAcessoPausado, ordenarCobrancasParaRegularizacao, seloDaProxima, seloDaVencida,
  textoDaQuantidadeDeVencidas, textoDoAvisoDePausa,
} from './acessoPausado';

const cobranca = (id: string, extra: Partial<CobrancaDoAluno> = {}): CobrancaDoAluno => ({
  id, tipo: 'MENSALIDADE', competencia: '2026-09-05', vencimento: '2026-09-05', valorCentavos: 27_900, situacao: 'ABERTA', vencida: true,
  pagoEm: null, forma: null, descricao: null, cobrancaAutomatica: null, ...extra,
});

describe('ehAcessoPausado', () => {
  it('reconhece 403 ACESSO_PAUSADO_POR_ATRASO', () => {
    expect(ehAcessoPausado(new ErroApi(403, CODIGO_ACESSO_PAUSADO, 'Acesso pausado'))).toBe(true);
  });

  it('ignora outros status, outros códigos e erros comuns', () => {
    expect(ehAcessoPausado(new ErroApi(403, 'ACESSO_NEGADO', 'Sem permissão'))).toBe(false);
    expect(ehAcessoPausado(new ErroApi(409, CODIGO_ACESSO_PAUSADO, 'Outro status'))).toBe(false);
    expect(ehAcessoPausado(new Error('falha de rede'))).toBe(false);
    expect(ehAcessoPausado(null)).toBe(false);
  });
});

describe('ordenarCobrancasParaRegularizacao', () => {
  it('coloca cobranças vencidas primeiro e ordena pelo vencimento mais antigo', () => {
    const entrada = [
      { id: 'futura-2', vencida: false, vencimento: '2026-12-05' },
      { id: 'vencida-recente', vencida: true, vencimento: '2026-10-05' },
      { id: 'futura-1', vencida: false, vencimento: '2026-11-05' },
      { id: 'vencida-antiga', vencida: true, vencimento: '2026-09-05' },
    ];
    expect(ordenarCobrancasParaRegularizacao(entrada).map((c) => c.id)).toEqual([
      'vencida-antiga',
      'vencida-recente',
      'futura-1',
      'futura-2',
    ]);
  });
});

describe('textoDoAvisoDePausa', () => {
  it('N dias, 1 dia (singular) e hoje, com o valor no formato de moeda', () => {
    expect(textoDoAvisoDePausa({ diasRestantes: 3, valorCentavos: 25_000 })).toBe('Seu acesso será pausado em 3 dias se a mensalidade de R$\u00a0250,00 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: 1, valorCentavos: 123_456 })).toBe('Seu acesso será pausado em 1 dia se a mensalidade de R$\u00a01.234,56 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: 0, valorCentavos: 9_990 })).toBe('Seu acesso será pausado hoje se a mensalidade de R$\u00a099,90 não for paga');
    expect(textoDoAvisoDePausa({ diasRestantes: -1, valorCentavos: 9_990 })).toMatch(/pausado hoje/);
  });

  it('só informa: sem chamada de pagamento nem outro meio (regra das lojas, a mesma de `informacaoDaCobranca`)', () => {
    for (const diasRestantes of [0, 1, 3]) {
      expect(textoDoAvisoDePausa({ diasRestantes, valorCentavos: 25_000 })).not.toMatch(/treinador|pagar|pague|pagu|link|site/i);
    }
  });
});

describe('tela do acesso pausado (21/12)', () => {
  it('bloqueia só a aberta vencida que não é da Kiwify (espelho de RegraDaPausaAutomatica.maisAntigaVencida); a de saída também', () => {
    expect(bloqueiaOAcesso(cobranca('a'))).toBe(true);
    expect(bloqueiaOAcesso(cobranca('s', { tipo: 'SAIDA' }))).toBe(true);
    expect(bloqueiaOAcesso(cobranca('f', { vencida: false }))).toBe(false);
    expect(bloqueiaOAcesso(cobranca('k', { cobrancaAutomatica: 'KIWIFY' }))).toBe(false);
    expect(bloqueiaOAcesso(cobranca('p', { situacao: 'PAGA' }))).toBe(false);
  });

  it('separa vencidas (a mais antiga primeiro) e próximas, e soma só as que bloqueiam', () => {
    const { vencidas, proximas, totalCentavos } = cobrancasDoAcessoPausado([
      cobranca('futura', { vencida: false, vencimento: '2026-12-25', valorCentavos: 25_000 }),
      cobranca('recente', { vencimento: '2026-10-05', valorCentavos: 10_000 }),
      cobranca('kiwify', { cobrancaAutomatica: 'KIWIFY', valorCentavos: 99_900 }),
      cobranca('antiga', { vencimento: '2026-09-05', valorCentavos: 27_900 }),
    ]);
    expect(vencidas.map((c) => c.id)).toEqual(['antiga', 'recente']);
    expect(proximas.map((c) => c.id)).toEqual(['kiwify', 'futura']);
    expect(totalCentavos).toBe(37_900);
  });

  it('sem vencida que bloqueia o total é zero e a lista vem vazia', () => {
    expect(cobrancasDoAcessoPausado([cobranca('f', { vencida: false })])).toMatchObject({ vencidas: [], totalCentavos: 0 });
    expect(cobrancasDoAcessoPausado([])).toEqual({ vencidas: [], proximas: [], totalCentavos: 0 });
  });

  it('quantidade no singular e no plural', () => {
    expect(textoDaQuantidadeDeVencidas(1)).toBe('1 cobrança vencida');
    expect(textoDaQuantidadeDeVencidas(3)).toBe('3 cobranças vencidas');
  });

  it('tempo relativo pelo dia dado (Brasília), sem âmbar nas próximas', () => {
    expect(seloDaVencida('2026-09-25', '2026-12-21')).toBe('Vencida há 87 dias');
    expect(seloDaVencida('2026-12-20', '2026-12-21')).toBe('Vencida há 1 dia');
    expect(seloDaVencida('2026-12-21', '2026-12-21')).toBe('Vencida hoje');
    expect(seloDaProxima({ vencimento: '2026-12-25', cobrancaAutomatica: null }, '2026-12-21')).toBe('Vence em 4 dias');
    expect(seloDaProxima({ vencimento: '2026-12-22', cobrancaAutomatica: null }, '2026-12-21')).toBe('Vence amanhã');
    expect(seloDaProxima({ vencimento: '2026-12-21', cobrancaAutomatica: null }, '2026-12-21')).toBe('Vence hoje');
    expect(seloDaProxima({ vencimento: '2026-10-05', cobrancaAutomatica: 'KIWIFY' }, '2026-12-21')).toBe('Cobrança automática');
    // No celular sem a chave da loja (D16) não cita a forma: só a data.
    expect(seloDaProxima({ vencimento: '2026-12-01', cobrancaAutomatica: 'KIWIFY' }, '2026-12-21', false)).toBe('Venceu há 20 dias');
    expect(seloDaProxima({ vencimento: '2026-12-20', cobrancaAutomatica: 'KIWIFY' }, '2026-12-21', false)).toBe('Venceu há 1 dia');
    expect(seloDaProxima({ vencimento: '2026-12-25', cobrancaAutomatica: 'KIWIFY' }, '2026-12-21', false)).toBe('Vence em 4 dias');
  });

  it('mensagem do WhatsApp com o mês de cada vencida (a avulsa pelo vencimento), sem repetir', () => {
    expect(mensagemDoAcessoPausado([cobranca('a')])).toBe('Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026.');
    expect(mensagemDoAcessoPausado([
      cobranca('a', { competencia: '2026-08-05' }), cobranca('b'), cobranca('c', { competencia: null, vencimento: '2026-10-12' }), cobranca('d'),
    ])).toBe('Oi! Meu acesso está pausado e quero regularizar as cobranças de 08/2026, 09/2026 e 10/2026.');
    expect(mensagemDoAcessoPausado([])).toBe('Oi! Meu acesso está pausado e quero regularizar.');
  });

  it('ação principal: pagar com link (Overtraining Pay > InfinitePay > link do treinador); só Pix ou nada = contato; sem vencida = verificar', () => {
    expect(acaoDeLinkPreferida(['COPIAR_PIX', 'PAGAR_INFINITEPAY', 'PAGAR_OVERTRAINING_PAY'])).toBe('PAGAR_OVERTRAINING_PAY');
    expect(acaoDeLinkPreferida(['COPIAR_PIX', 'PAGAR_LINK_PROPRIO'])).toBe('PAGAR_LINK_PROPRIO');
    expect(acaoDeLinkPreferida(['COPIAR_PIX'])).toBeNull();
    expect(acaoPrincipalDoPausado([{ id: 'a', acoes: ['PAGAR_INFINITEPAY'] }, { id: 'b', acoes: [] }, { id: 'c', acoes: ['PAGAR_LINK_PROPRIO'] }])).toEqual({
      tipo: 'pagar', porCobranca: [{ id: 'a', acao: 'PAGAR_INFINITEPAY' }, { id: 'c', acao: 'PAGAR_LINK_PROPRIO' }],
    });
    expect(acaoPrincipalDoPausado([{ id: 'a', acoes: ['COPIAR_PIX'] }, { id: 'b', acoes: [] }])).toEqual({ tipo: 'contato' });
    expect(acaoPrincipalDoPausado([])).toEqual({ tipo: 'verificar' });
  });

  it('aviso ao verificar pelo meio oferecido; sem boleto; no celular sem o "Pagar" só informa', () => {
    expect(avisoAoVerificar([['PAGAR_INFINITEPAY']], true)).toBe('Ainda não recebemos a confirmação. Pagamentos por Pix ou cartão costumam ser confirmados em minutos.');
    expect(avisoAoVerificar([['PAGAR_OVERTRAINING_PAY']], true)).toMatch(/em minutos\.$/);
    expect(avisoAoVerificar([[]], true)).toBe('Ainda não recebemos a confirmação. Seu treinador confirma o pagamento feito direto a ele quando receber, e o acesso volta sozinho.');
    expect(avisoAoVerificar([['COPIAR_PIX', 'PAGAR_LINK_PROPRIO']], true)).toMatch(/^Ainda não recebemos a confirmação\. Seu treinador confirma/);
    expect(avisoAoVerificar([['PAGAR_INFINITEPAY', 'COPIAR_PIX']], true)).toMatch(/em minutos\. Seu treinador confirma/);
    expect(avisoAoVerificar([['PAGAR_INFINITEPAY']], false)).toBe(AVISO_AINDA_PAUSADO_SEM_PAGAR);
    for (const pode of [true, false]) expect(avisoAoVerificar([['PAGAR_OVERTRAINING_PAY'], []], pode)).not.toMatch(/boleto/i);
    expect(AVISO_AINDA_PAUSADO_SEM_PAGAR).not.toMatch(/pagar|pague|pagamento|link|treinador/i);
  });
});
