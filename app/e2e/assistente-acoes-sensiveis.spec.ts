import { expect, test, type Page, type Route } from '@playwright/test';

import type { CobrancaResponse } from '../src/api/financeiroTipos';
import type { AcaoDoAgente, PublicacaoDoAgente, RequisicaoDaAcao } from '../src/api/tipos';
import { abrir, botao, campo, capturar, enviar, mensagem, painel, PERMISSOES, RESPOSTA } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';
import { ALUNO_ID, PLANO_ID } from './editor-inspetor.dados';

/**
 * Ações sensíveis do assistente (`docs/planos/assistente-acoes-sensiveis.md`, passo 5): o cartão com as duas confirmações, a
 * requisição única com o cabeçalho da proposta e o que a tela diz quando não dá para saber se foi feito. API simulada, só dados
 * fictícios. Capturas em `E2E_CAPTURAS` quando a variável existe.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const COBRANCA_ID = 'e0000000-0000-4000-8000-000000000001';
const PROPOSTA_ID = '90000000-0000-4000-8000-000000000001';
const daqui = (minutos: number) => new Date(Date.now() + minutos * 60_000).toISOString();

const VENCIMENTO: AcaoDoAgente = {
  id: PROPOSTA_ID, acao: 'COBRANCA_VENCIMENTO', area: 'DINHEIRO', alunoId: ALUNO_ID, titulo: 'Mudar o vencimento de uma cobrança',
  alvo: 'Aluna Fictícia · cobrança 01/2027 · vencimento 10/01/2027',
  efeito: ['Novo vencimento: 20/01/2027.', 'O link de pagamento atual deixa de valer; gere outro se precisar.', 'Os lembretes pendentes são refeitos pela data nova.', 'Sem outra cobrança vencida, uma pausa de acesso por atraso sai sozinha.'],
  exigeNome: false, situacao: 'PROPOSTA', expiraEm: '',
};
const EXCLUSAO: AcaoDoAgente = {
  ...VENCIMENTO, acao: 'TREINO_EXCLUIR', area: 'EXCLUSAO', titulo: 'Excluir um treino nunca publicado', alvo: 'Aluna Fictícia · treino "Treino de novembro"',
  efeito: ['O plano sai da ficha e não há como trazê-lo de volta pela tela.', 'O aluno nunca o viu: ele não foi publicado.'], exigeNome: true,
};
const REQUISICAO: Record<'vencimento' | 'exclusao', RequisicaoDaAcao> = {
  vencimento: { metodo: 'POST', caminho: `/cobrancas/${COBRANCA_ID}/vencimento`, corpo: { vencimento: '2027-01-20', versao: 4 } },
  exclusao: { metodo: 'DELETE', caminho: `/planos-treino/${PLANO_ID}?versao=3`, corpo: null },
};
const cobranca = (p: Partial<CobrancaResponse> = {}): CobrancaResponse => ({
  id: COBRANCA_ID, contratacaoId: 'c1', alunoId: ALUNO_ID, alunoNome: 'Aluna Fictícia', planoNome: 'Plano mensal', competencia: '2027-01', vencimento: '2027-01-20', valorCentavos: 25000,
  situacao: 'ABERTA', vencida: false, diasDeAtraso: null, forma: null, provedor: null, pagoEm: null, baixaPor: null, baixaPorNome: null, observacao: null, motivo: null, versao: 5, tipo: 'MENSALIDADE', descricao: null, ...p,
});

/** O servidor da proposta: a situação anda como na API; `executar` é a rota comum. */
async function comProposta(page: Page, o: {
  largura: number; tema?: 'CLARO' | 'ESCURO'; acao: AcaoDoAgente; requisicao: RequisicaoDaAcao; permissoes?: string[]; rotas?: RespostasApi;
  executar?: (route: Route, atual: { acao: AcaoDoAgente }) => Promise<void> | void;
}) {
  const atual = { acao: { ...o.acao, expiraEm: o.acao.expiraEm || daqui(15) } };
  const cabecalhos: (string | undefined)[] = [];
  const caminho = o.requisicao.caminho.split('?')[0];
  const api = await abrir(page, {
    largura: o.largura, tema: o.tema, permissoes: o.permissoes ?? [...PERMISSOES, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR', 'ALUNO_CONVITE'],
    rotas: {
      'POST /agente/conversas/{id}/mensagens': (_p, r) => json(r, { ...RESPOSTA, resposta: 'Confira o cartão abaixo. Nada foi feito ainda.', etapas: [], alteracoes: [], acoes: [atual.acao] }),
      'GET /agente/propostas/{id}': (_p, r) => json(r, atual.acao),
      'POST /agente/propostas/{id}/confirmar': (p, r) => {
        const etapa = (p.corpo as { etapa: number }).etapa;
        atual.acao = { ...atual.acao, situacao: etapa === 1 ? 'CONFIRMADA' : 'LIBERADA' };
        return json(r, etapa === 1 ? atual.acao : { requisicao: o.requisicao });
      },
      'POST /agente/propostas/{id}/recusar': (_p, r) => { atual.acao = { ...atual.acao, situacao: 'RECUSADA' }; return json(r, atual.acao); },
      [`${o.requisicao.metodo} ${caminho}`]: async (_p, r) => {
        cabecalhos.push(await r.request().headerValue('X-Treinos-Agente-Proposta') ?? undefined);
        if (o.executar) return o.executar(r, atual);
        atual.acao = { ...atual.acao, situacao: 'EXECUTADA', alvo: atual.acao.alvo?.replace('10/01/2027', '20/01/2027') ?? null };
        return o.requisicao.metodo === 'DELETE' ? r.fulfill({ status: 204 }) : json(r, cobranca());
      },
      [`GET /alunos/${ALUNO_ID}/cobrancas`]: { corpo: [cobranca()] },
      ...o.rotas,
    },
  });
  await botao(page).click();
  await campo(page).fill('Mude para dia 20 o vencimento da Aluna Fictícia');
  await enviar(page).click();
  const cartao = painel(page, o.largura).getByTestId('acao-sensivel');
  await expect(cartao).toBeVisible();
  return { api, atual, cabecalhos, cartao, feitas: () => api.pedidos.filter((p) => p.metodo === o.requisicao.metodo && p.caminho === caminho) };
}
const etapas = (pedidos: { caminho: string; corpo: unknown }[]) => pedidos.filter((p) => p.caminho.endsWith('/confirmar')).map((p) => p.corpo);

for (const largura of [390, 1280, 2560]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura} px, ${tema.toLowerCase()}: vencimento com duas confirmações, uma requisição e o que ficou gravado`, async ({ page }) => {
      const { api, cabecalhos, cartao, feitas } = await comProposta(page, { largura, tema, acao: VENCIMENTO, requisicao: REQUISICAO.vencimento });
      await expect(cartao.getByText('Falta confirmar')).toBeVisible();
      await expect(cartao.getByText('• Novo vencimento: 20/01/2027.')).toBeVisible();
      await expect(cartao.getByText(/^Nada muda antes de você confirmar duas vezes\. Vale até \d\d:\d\d\.$/)).toBeVisible();
      await cartao.getByRole('button', { name: /^Recusar/ }).scrollIntoViewIfNeeded();
      await capturar(page, `vencimento-1-cartao-${largura}-${tema}`);

      await cartao.getByRole('button', { name: /^Continuar/ }).click();
      const janela = page.getByRole('alertdialog', { name: 'Mudar o vencimento?' });
      await expect(janela.getByText(VENCIMENTO.alvo!)).toBeVisible();
      await expect(janela.getByText('• Novo vencimento: 20/01/2027.')).toBeVisible();
      await capturar(page, `vencimento-2-confirmacao-${largura}-${tema}`);
      expect(feitas()).toEqual([]);
      await janela.getByRole('button', { name: 'Mudar vencimento' }).click();

      await expect(cartao.getByText('Feito', { exact: true })).toBeVisible();
      await expect(cartao.getByText('R$ 250,00 · vence 20/01/2027')).toBeVisible();
      await expect(cartao.getByText('Aluna Fictícia · cobrança 01/2027 · vencimento 20/01/2027')).toBeVisible();
      await expect(cartao.getByRole('button')).toHaveCount(0);
      await capturar(page, `vencimento-3-feito-${largura}-${tema}`);
      expect(etapas(api.pedidos)).toEqual([{ etapa: 1 }, { etapa: 2 }]);
      expect(feitas().map((p) => p.corpo)).toEqual([REQUISICAO.vencimento.corpo]);
      expect(cabecalhos).toEqual([PROPOSTA_ID]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(api.naoTratadas.filter((x) => /agente|cobrancas/.test(x))).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`${largura} px, ${tema.toLowerCase()}: excluir só com o nome digitado; a ficha abre no lugar do plano excluído`, async ({ page }) => {
      let recusar = true;
      const { api, atual, cartao, feitas } = await comProposta(page, {
        largura, tema, acao: EXCLUSAO, requisicao: REQUISICAO.exclusao,
        rotas: {
          'POST /agente/propostas/{id}/confirmar': (p, r) => {
            const { etapa } = p.corpo as { etapa: number };
            if (etapa === 1) { atual.acao = { ...atual.acao, situacao: 'CONFIRMADA' }; return json(r, atual.acao); }
            if (recusar) { recusar = false; return json(r, erroApi(422, 'O nome digitado não é o do aluno.', 'NOME_NAO_CONFERE', [{ field: 'nomeDigitado', message: 'Digite o nome do aluno como aparece no cartão.' }]).corpo, 422); }
            return json(r, { requisicao: REQUISICAO.exclusao });
          },
        },
      });
      await cartao.getByRole('button', { name: /^Continuar/ }).click();
      const janela = page.getByRole('alertdialog', { name: 'Excluir o treino?' });
      const excluir = janela.getByRole('button', { name: /^Excluir treino/ });
      await expect(excluir).toBeDisabled();
      const nome = janela.getByRole('textbox', { name: /^Digite o nome do aluno para confirmar: Aluna Fictícia/ });
      await nome.fill('sim');
      await expect(excluir).toBeDisabled();
      await capturar(page, `exclusao-1-sem-nome-${largura}-${tema}`);
      await nome.fill('aluna ficticia');
      await excluir.click();
      // O servidor confere de novo: a recusa fica no campo e a janela não fecha.
      await expect(janela.getByText('Digite o nome do aluno como aparece no cartão.')).toBeVisible();
      await expect(nome).toHaveValue('aluna ficticia');
      expect(feitas()).toEqual([]);
      await capturar(page, `exclusao-2-recusado-${largura}-${tema}`);
      await excluir.click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
      await expect(page.getByText('Treino excluído.')).toBeVisible();
      expect(etapas(api.pedidos).at(-1)).toEqual({ etapa: 2, nomeDigitado: 'aluna ficticia' });
      expect(feitas()).toHaveLength(1);
      expect(feitas()[0].busca.get('versao')).toBe('3');
      expect(feitas()[0].corpo).toBeNull();
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`${largura} px: a conexão cai na hora de fazer: não repete, confere e mostra o que ficou`, async ({ page }) => {
    const { atual, cartao, feitas } = await comProposta(page, {
      largura, acao: VENCIMENTO, requisicao: REQUISICAO.vencimento,
      executar: (r, a) => { a.acao = { ...a.acao, situacao: 'EXECUTANDO' }; return r.abort(); },
    });
    await cartao.getByRole('button', { name: /^Continuar/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
    await expect(cartao.getByText('Sem resposta', { exact: true })).toBeVisible();
    await expect(cartao.getByText(/Não faça de novo: confira a situação\./)).toBeVisible();
    await expect(cartao.getByRole('button', { name: /^(Continuar|Recusar)/ })).toHaveCount(0);
    await capturar(page, `sem-resposta-${largura}`);
    atual.acao = { ...atual.acao, situacao: 'EXECUTADA' };
    await cartao.getByRole('button', { name: 'Conferir situação' }).click();
    await expect(cartao.getByText('Feito', { exact: true })).toBeVisible();
    await expect(cartao.getByText('R$ 250,00 · vence 20/01/2027')).toBeVisible();
    expect(feitas()).toHaveLength(1);
  });

  test(`${largura} px: executando depois do prazo diz que não sabe e leva a conferir`, async ({ page }) => {
    const { cartao, feitas } = await comProposta(page, { largura, acao: { ...VENCIMENTO, situacao: 'EXECUTANDO', expiraEm: daqui(-1) }, requisicao: REQUISICAO.vencimento });
    await expect(cartao.getByText('Não sabemos se foi feito. Confira antes de pedir de novo.')).toBeVisible();
    await expect(cartao.getByRole('button', { name: 'Conferir situação' })).toBeVisible();
    await capturar(page, `incerta-${largura}`);
    await cartao.getByRole('button', { name: 'Abrir cobranças do aluno' }).click();
    await expect(page).toHaveURL(new RegExp(`/treinador/financeiro\\?aba=cobrancas&alunoId=${ALUNO_ID}`));
    expect(feitas()).toEqual([]);
  });
}

test('mudou entre as confirmações: a janela fecha, o cartão mostra o de agora e as duas confirmações recomeçam', async ({ page }) => {
  let mudou = false;
  const { api, atual, cartao, feitas } = await comProposta(page, {
    largura: 1280, acao: VENCIMENTO, requisicao: REQUISICAO.vencimento,
    rotas: {
      'POST /agente/propostas/{id}/confirmar': (p, r) => {
        if ((p.corpo as { etapa: number }).etapa === 1) { atual.acao = { ...atual.acao, situacao: 'CONFIRMADA' }; return json(r, atual.acao); }
        if (mudou) return json(r, { requisicao: REQUISICAO.vencimento });
        mudou = true;
        atual.acao = { ...atual.acao, alvo: 'Aluna Fictícia · cobrança 01/2027 · vencimento 12/01/2027' };
        return json(r, erroApi(409, 'Isto mudou depois do cartão. Confira a situação atual antes de confirmar.', 'CONFLITO_EDICAO').corpo, 409);
      },
    },
  });
  await cartao.getByRole('button', { name: /^Continuar/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(cartao.getByText('Isto mudou depois do cartão. Confira a situação atual antes de confirmar.')).toBeVisible();
  await expect(cartao.getByText('Aluna Fictícia · cobrança 01/2027 · vencimento 12/01/2027')).toBeVisible();
  await expect(cartao.getByRole('button', { name: /^Continuar/ })).toBeInViewport({ ratio: 1 });
  await capturar(page, 'mudou-1280');
  expect(feitas()).toEqual([]);
  await cartao.getByRole('button', { name: /^Continuar/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
  await expect(cartao.getByText('Feito', { exact: true })).toBeVisible();
  expect(etapas(api.pedidos)).toEqual([{ etapa: 1 }, { etapa: 2 }, { etapa: 1 }, { etapa: 2 }]);
  expect(feitas()).toHaveLength(1);
});

test('a rota comum recusa: diz o motivo, não repete nem renova a sessão', async ({ page }) => {
  for (const [status, motivo] of [[403, 'Seu perfil não permite esta ação.'], [401, 'Sessão expirada.']] as const) {
    const { api, cartao, feitas } = await comProposta(page, {
      largura: 1280, acao: VENCIMENTO, requisicao: REQUISICAO.vencimento, executar: (r) => json(r, erroApi(status, motivo).corpo, status),
    });
    const antes = api.pedidos.length;
    await cartao.getByRole('button', { name: /^Continuar/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
    await expect(cartao.getByText('Não foi feito', { exact: true })).toBeVisible();
    await expect(cartao.getByText(motivo)).toBeVisible();
    await expect(cartao.getByText('Se ainda precisar, peça de novo ao assistente.')).toBeVisible();
    if (status === 403) await capturar(page, 'recusada-pela-rota-1280');
    expect(feitas()).toHaveLength(1);
    expect(api.pedidos.slice(antes).filter((p) => p.caminho === '/auth/refresh')).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('recusar encerra; sem a permissão só dá para recusar; vencida não oferece nada', async ({ page }) => {
  const { cartao, feitas } = await comProposta(page, { largura: 390, acao: { ...VENCIMENTO, alvo: null, efeito: [] }, requisicao: REQUISICAO.vencimento });
  await expect(cartao.getByText('Seu perfil não mostra os dados desta ação.')).toBeVisible();
  await expect(cartao.getByRole('button', { name: /^Continuar/ })).toHaveCount(0);
  await cartao.getByRole('button', { name: /^Recusar/ }).click();
  await expect(cartao.getByText('Recusada', { exact: true })).toBeVisible();
  await expect(cartao.getByText('Nada mudou.')).toBeVisible();
  await expect(cartao).toBeFocused();
  await capturar(page, 'recusada-390');
  expect(feitas()).toEqual([]);
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  const vencida = await comProposta(page, { largura: 390, acao: { ...VENCIMENTO, expiraEm: daqui(-1) }, requisicao: REQUISICAO.vencimento });
  await expect(vencida.cartao.getByText('Venceu', { exact: true })).toBeVisible();
  await expect(vencida.cartao.getByRole('button')).toHaveCount(0);
  await capturar(page, 'vencida-390');
});

test('feito, mas sem conseguir ler o que ficou gravado: avisa e lê de novo', async ({ page }) => {
  let falhar = true;
  const { cartao, feitas } = await comProposta(page, {
    largura: 1280, acao: { ...VENCIMENTO, acao: 'COBRANCA_PAGAMENTO', titulo: 'Registrar pagamento recebido', efeito: ['Pagamento em 20/12/2026, por Pix direto.', 'A cobrança passa a constar como paga. É só o registro: nenhum dinheiro é movido.'] },
    requisicao: { metodo: 'POST', caminho: `/cobrancas/${COBRANCA_ID}/baixa-manual`, corpo: { data: '2026-12-20', forma: 'PIX_DIRETO', versao: 4 } },
    rotas: { [`GET /alunos/${ALUNO_ID}/cobrancas`]: (_p, r) => (falhar ? json(r, erroApi(500, 'Erro interno.').corpo, 500) : json(r, [cobranca({ situacao: 'PAGA', pagoEm: '2026-12-20', forma: 'PIX_DIRETO' })])) },
  });
  await cartao.getByRole('button', { name: /^Continuar/ }).click();
  await page.getByRole('alertdialog', { name: 'Registrar o pagamento?' }).getByRole('button', { name: 'Registrar pagamento' }).click();
  await expect(cartao.getByText('A ação foi feita, mas não deu para ler o que ficou gravado.')).toBeVisible();
  await capturar(page, 'gravado-com-erro-1280');
  falhar = false;
  await cartao.getByRole('button', { name: 'Ler de novo' }).click();
  await expect(cartao.getByText(/R\$ 250,00 · paga em 20\/12(\/2026)? · Pix direto/)).toBeVisible();
  expect(feitas()).toHaveLength(1);
});

for (const largura of [390, 1280]) {
  test(`${largura} px: publicar e excluir na mesma resposta: cada um só com o próprio toque, e o plano excluído não oferece mais publicar`, async ({ page }) => {
    const PUBLICACAO: PublicacaoDoAgente = { tipo: 'TREINO', planoId: PLANO_ID, alunoId: ALUNO_ID, titulo: 'Treino de novembro', versao: 3, aPublicar: true };
    const { api, cabecalhos, cartao, feitas } = await comProposta(page, {
      largura, acao: EXCLUSAO, requisicao: REQUISICAO.exclusao,
      rotas: {
        'POST /agente/conversas/{id}/mensagens': (_p, r) => json(r, {
          ...RESPOSTA, resposta: 'Confira os cartões. Nada foi feito ainda.', etapas: [], alteracoes: [], publicacoes: [PUBLICACAO], acoes: [{ ...EXCLUSAO, expiraEm: daqui(15) }],
        }),
      },
    });
    const publicar = painel(page, largura).getByRole('button', { name: 'Publicar treino: Treino de novembro' });
    await expect(publicar).toBeVisible();
    await capturar(page, `publicar-e-excluir-${largura}`);
    expect(feitas()).toEqual([]);
    await cartao.getByRole('button', { name: /^Continuar/ }).click();
    const janela = page.getByRole('alertdialog', { name: 'Excluir o treino?' });
    await janela.getByRole('textbox').fill('Aluna Fictícia');
    await janela.getByRole('button', { name: /^Excluir treino/ }).click();
    await expect(page.getByText('Treino excluído.')).toBeVisible();
    if (largura < 768) await botao(page).click();
    await expect(painel(page, largura).getByText('Nada a publicar')).toBeVisible();
    await expect(publicar).toHaveCount(0);
    await capturar(page, `publicar-e-excluir-feito-${largura}`);
    expect(cabecalhos).toEqual([PROPOSTA_ID]);
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/publicar'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px: reabrir a conversa traz a ação como está no servidor e não faz nada sozinha`, async ({ page }) => {
    const CONVERSA = 'b0000000-0000-4000-8000-0000000000aa';
    const { api, feitas } = await comProposta(page, {
      largura, acao: VENCIMENTO, requisicao: REQUISICAO.vencimento,
      rotas: {
        'GET /agente/conversas': { corpo: [{ id: CONVERSA, titulo: 'Mude o vencimento', alunoContextoId: ALUNO_ID, criadoEm: '2026-12-21T12:00:00Z', atualizadoEm: '2026-12-21T12:01:00Z' }] },
        [`GET /agente/conversas/${CONVERSA}`]: (_p, r) => json(r, { id: CONVERSA, alunoContextoId: ALUNO_ID, mensagens: [
          mensagem('m1', 'USUARIO', 'Mude o vencimento'),
          mensagem('m2', 'ASSISTENTE', 'Cartão antigo.', { acoes: [{ ...VENCIMENTO, id: `${PROPOSTA_ID.slice(0, -1)}2`, situacao: 'EXECUTADA', expiraEm: daqui(-60) }] }),
          mensagem('m3', 'USUARIO', 'Mude de novo'),
          mensagem('m4', 'ASSISTENTE', 'Cartão em aberto.', { acoes: [{ ...VENCIMENTO, situacao: 'CONFIRMADA', expiraEm: daqui(10) }] }),
        ] }),
      },
    });
    await page.getByRole('button', { name: 'Mais opções do assistente' }).click();
    await page.getByRole('button', { name: /^Conversas/ }).click();
    await page.getByRole('dialog', { name: 'Conversas' }).getByRole('button', { name: /^Mude o vencimento/ }).click();
    const [feito, aberto] = [0, 1].map((i) => painel(page, largura).getByTestId('acao-sensivel').nth(i));
    await expect(feito.getByText('Feito', { exact: true })).toBeVisible();
    await expect(feito.getByRole('button')).toHaveCount(0);
    await capturar(page, `acao-na-conversa-reaberta-${largura}`);
    expect(api.pedidos.filter((p) => p.caminho.startsWith('/agente/propostas'))).toEqual([]);
    expect(feitas()).toEqual([]);
    // As duas confirmações valem inteiras: recomeça pela primeira.
    await aberto.getByRole('button', { name: /^Continuar/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Mudar vencimento' }).click();
    await expect(aberto.getByText('Feito', { exact: true })).toBeVisible();
    expect(etapas(api.pedidos)).toEqual([{ etapa: 1 }, { etapa: 2 }]);
    expect(feitas()).toHaveLength(1);
  });
}
