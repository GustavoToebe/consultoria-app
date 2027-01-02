import { expect, test, type Locator, type Page } from '@playwright/test';

import type { FinanceiroDoAluno } from '../src/api/financeiroTipos';
import type { AlunoDetalhe, AlunoResumo } from '../src/api/tipos';
import { CLARO } from '../src/tema/tokens';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import {
  ALUNO_FINANCEIRO_ID,
  COBRANCA_ATRASADA,
  estadoFinanceiro,
  LINK_DE_PAGAMENTO,
  PERMISSOES_FINANCEIRO,
  RECEBIMENTO_CONFIGURADO,
  rotasDoFinanceiro,
  sessaoComFinanceiro,
} from './financeiro-falso';

/**
 * Fase 2 (Pausar acesso do aluno por atraso, refeita em 26/11 sobre o "Desativar acesso": motivo `ATRASO`): tela exclusiva
 * do aluno pausado com cobranças em aberto e revalidação em "Verificar meu acesso"; no treinador, o selo "Acesso pausado"
 * (âmbar) com as mesmas palavras na lista, no cabeçalho e no cartão Acesso ao app, "Reativar acesso" na Situação e o ⋯
 * "Ações do acesso" com "Pausar acesso até quitar" (desabilitado sem cobrança vencida nas cobranças do aluno) e "Desativar
 * acesso"; desde 30/11, "Nunca pausar automaticamente este aluno" e o desfazer no mesmo ⋯ (`docs/planos/inadimplencia.md`); e
 * pausar/reativar na DetalheDaCobranca vencida (que fecha a cada ação; 23/12). Só dados fictícios.
 */

const ALUNO_ID = ALUNO_FINANCEIRO_ID;

const FINANCEIRO_PAUSADO: FinanceiroDoAluno = {
  plano: {
    contratacaoId: 'ct-1',
    planoNome: 'Consultoria Mensal',
    valorCentavos: 25_000,
    periodicidade: 'MENSAL',
    situacao: 'ATIVA',
    proximoVencimento: '2026-10-05',
    terminoVigencia: null,
    diasRestantesVigencia: null,
    linkDePagamento: null,
  },
  abertas: [
    {
      id: 'c0000000-0000-4000-8000-000000000021',
      tipo: 'MENSALIDADE',
      competencia: '2026-10-05',
      vencimento: '2026-10-05',
      valorCentavos: 25_000,
      situacao: 'ABERTA',
      vencida: true,
      pagoEm: null,
      forma: null,
      descricao: null,
      cobrancaAutomatica: null,
    },
  ],
  historico: [],
  pagamentoOnline: true,
  formasDePagamento: ['INFINITEPAY', 'MANUAL'],
};

const ALUNO_DETALHE_BASE: AlunoDetalhe = {
  id: ALUNO_ID,
  nome: 'Carlos Atrasado',
  email: 'carlos@exemplo.test',
  telefone: '(11) 99999-1111',
  objetivo: null,
  ativo: true,
  temAcesso: true,
  acessoDesativadoEm: null,
  acessoDesativadoMotivo: null,
  conviteExpiraEm: null,
  versao: 1,
  diasAtualizacao: null,
  anonimizado: false,
  emailDeAcesso: 'carlos@exemplo.test',
  aguardandoPrimeiroAcesso: false,
};

async function capturar(page: Page, nome: string) {
  const pasta = process.env.SWARM_CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: `${pasta}/${nome}.png`, fullPage: false });
}

const rgbCss = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
/** O "●" do selo (6 x 6 px, só desenho): cor do ponto, do texto ao lado e do fundo da pílula (o mesmo de `acesso-aluno.spec.ts`). */
const pontosDoSelo = (el: Locator) => el.locator('[aria-hidden="true"]').evaluateAll((els) => els
  .filter((e) => (e as HTMLElement).offsetWidth === 6 && (e as HTMLElement).offsetHeight === 6)
  .map((e) => ({ ponto: getComputedStyle(e).backgroundColor, texto: getComputedStyle(e.nextElementSibling!).color, pilula: getComputedStyle(e.parentElement!).backgroundColor })));

/** A caixa do desenho (o primeiro filho do botão), não a do alvo de toque: no `IconeBotao compacto` o alvo tem 6 px a mais de cada lado. */
const desenhoDe = (botao: Locator) => botao.evaluate((el) => {
  const r = (el.firstElementChild ?? el).getBoundingClientRect();
  return { direita: r.right, meio: r.top + r.height / 2 };
});

/** Sessão do treinador com o financeiro ligado e a ficha do aluno fictício (o `aluno()` é lido a cada pedido). */
async function rotasDoTreinador(page: Page, aluno: () => AlunoDetalhe, permissoes: string[] = [...PERMISSOES_TREINADOR, ...PERMISSOES_FINANCEIRO]): Promise<RespostasApi> {
  const resumoLista = (): AlunoResumo => {
    const a = aluno();
    // Como a API: `diasDeAtraso` nulo sem FINANCEIRO_LER; o pausado por atraso tem cobrança vencida (12 dias).
    const diasDeAtraso = permissoes.includes('FINANCEIRO_LER') && a.acessoDesativadoMotivo === 'ATRASO' ? 12 : null;
    return { id: a.id, nome: a.nome, ativo: a.ativo, temAcesso: a.temAcesso, acessoDesativadoMotivo: a.acessoDesativadoMotivo, diasDeAtraso, planoAtivo: null, ultimoRegistro: null, tags: [] };
  };
  return {
    ...(await sessao(page, TREINADOR, { pagamentosHabilitados: true, permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { diasAtualizacaoPadrao: 30 } },
    'GET /questionarios/opcoes': { corpo: [] },
    // A ficha pré-carrega as outras abas 800 ms depois de abrir (texto D, 15/12): as listas que este spec não confere vêm vazias.
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/avaliacoes-fisicas`]: { corpo: [] },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': (_p, route) => json(route, { itens: [resumoLista()], total: 1 }),
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, aluno()),
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: { status: 404, corpo: { status: 404, message: 'Sem foto.', codigo: 'NAO_ENCONTRADO' } },
    [`GET /alunos/${ALUNO_ID}/cuidados`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/contratacao`]: { status: 204 },
    [`GET /alunos/${ALUNO_ID}/contratacoes`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/cobrancas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/responsavel-financeiro`]: { status: 204 },
  };
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test('Aluno pausado: vê apenas tela de regularização, sem menu do app, e destrava ao clicar em "Verificar meu acesso"', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);

      let pausado = true;
      const baseSessao = await sessaoDeAluno(page);
      const euBase = {
        ...(baseSessao['GET /eu'] as { corpo: Record<string, unknown> }).corpo,
        pagamentosHabilitados: true,
      };

      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...baseSessao,
        'GET /eu': (_p, route) => json(route, {
          ...euBase,
          aluno: { id: ALUNO_ID, nome: ALUNO.nome, acessoDesativadoMotivo: pausado ? 'ATRASO' : null },
        }),
        'GET /aluno/financeiro': (_p, route) => json(route, pausado ? FINANCEIRO_PAUSADO : { ...FINANCEIRO_PAUSADO, abertas: [] }),
        'GET /aluno/financeiro/lembretes': { corpo: { desativado: false } },
        'GET /aluno/foto-perfil': { status: 404, corpo: { status: 404, message: 'Sem foto.', codigo: 'NAO_ENCONTRADO' } },
        'GET /aluno/dieta': { status: 404, corpo: { status: 404, message: 'Sem dieta.', codigo: 'NAO_ENCONTRADO' } },
        'GET /aluno/atualizacao': { status: 404, corpo: { status: 404, message: 'Sem atualização.', codigo: 'NAO_ENCONTRADO' } },
      });

      await page.goto('/aluno');
      await expect(page.getByRole('heading', { name: 'Seu acesso está pausado', exact: true, level: 1 })).toBeVisible();
      await expect(page.getByText('Para liberar o acesso')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Pagar agora/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Já paguei · verificar' })).toBeVisible();
      // Sem menu de navegação do aluno enquanto pausado.
      await expect(page.getByRole('link', { name: 'Treino', exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Dieta', exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Comunidade', exact: true })).toHaveCount(0);

      if (largura === 390) await capturar(page, 'acesso-pausado-aluno-390');
      await semRolagemLateral(page);

      // Simula quitação no servidor e aciona revalidação pelo botão.
      pausado = false;
      const euAntes = pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/eu').length;
      await page.getByRole('button', { name: 'Já paguei · verificar' }).click();

      await expect.poll(() => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/eu').length).toBeGreaterThan(euAntes);
      await expect(page.getByRole('heading', { name: 'Seu acesso está pausado', exact: true })).toHaveCount(0);
      await expect(page.getByRole('link', { name: 'Treino', exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Dieta', exact: true })).toBeVisible();
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Treinador: "Acesso pausado" igual na lista, no cabeçalho e no cartão; "Reativar acesso" e "Pausar acesso até quitar" no ⋯', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);

      let aluno: AlunoDetalhe = { ...ALUNO_DETALHE_BASE, acessoDesativadoEm: '2026-10-18T12:00:00Z', acessoDesativadoMotivo: 'ATRASO', pausaAutomaticaNunca: false };
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await rotasDoTreinador(page, () => aluno)),
        'GET /financeiro/alunos-em-atraso': { corpo: { alunoIds: [ALUNO_ID], truncado: false } },
        // A cobrança vencida do "Pausar" vem das cobranças do aluno (30/11).
        [`GET /alunos/${ALUNO_ID}/cobrancas`]: { corpo: [{ ...COBRANCA_ATRASADA, alunoId: ALUNO_ID, alunoNome: 'Carlos Atrasado' }] },
        [`PUT /alunos/${ALUNO_ID}/pausa-automatica`]: (p, route) => {
          aluno = { ...aluno, pausaAutomaticaNunca: (p.corpo as { nunca: boolean }).nunca };
          return json(route, aluno);
        },
        [`POST /alunos/${ALUNO_ID}/pausar-acesso`]: (_p, route) => {
          aluno = { ...aluno, acessoDesativadoEm: '2026-10-19T13:00:00Z', acessoDesativadoMotivo: 'ATRASO' };
          return json(route, aluno);
        },
        [`POST /alunos/${ALUNO_ID}/reativar-acesso`]: (_p, route) => {
          aluno = { ...aluno, acessoDesativadoEm: null, acessoDesativadoMotivo: null };
          return json(route, aluno);
        },
      });

      // 1. Lista de alunos: o selo âmbar "Acesso pausado" ao lado de "Atraso de 12 dias" (`diasDeAtraso` do GET /alunos).
      await page.goto('/treinador/alunos');
      await expect(page.getByText('Carlos Atrasado')).toBeVisible();
      await expect(page.getByText('Acesso pausado', { exact: true })).toBeVisible();
      await expect(page.getByText('Atraso de 12 dias', { exact: true })).toBeVisible();

      // 2. Ficha: as mesmas palavras no cabeçalho e no cartão, com a data só na nota do cartão.
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
      await expect(page.getByRole('heading', { name: 'Carlos Atrasado', level: 1 })).toBeVisible();
      await expect(page.getByText('Acesso pausado', { exact: true })).toHaveCount(2);
      const acesso = page.getByLabel('Acesso ao app', { exact: true });
      await expect(acesso.getByLabel('Situação: Acesso pausado', { exact: true })).toBeVisible();
      // Âmbar: ponto e texto em `atencao` sobre a pílula `atencaoSuave` (tema claro, o padrão sem preferência).
      await page.mouse.move(0, 0);
      await expect.poll(() => pontosDoSelo(acesso.getByLabel('Situação: Acesso pausado', { exact: true }))).toEqual([
        { ponto: rgbCss(CLARO.atencao), texto: rgbCss(CLARO.atencao), pilula: rgbCss(CLARO.atencaoSuave) }]);
      await expect(acesso.getByText('Pausado em 18/10 por cobrança vencida. O aluno só vê as cobranças em aberto; o acesso volta ao quitar.', { exact: true })).toBeVisible();
      // Pausado, a conta segue: o e-mail continua com as ações e a senha, na linha Senha (05/12; saiu do ⋯).
      await expect(acesso.getByRole('button', { name: 'Alterar e-mail de acesso' })).toBeVisible();
      await expect(acesso.getByRole('listitem').filter({ has: page.getByText('Senha', { exact: true }) })
        .getByRole('button', { name: 'Definir nova senha', exact: true })).toBeVisible();
      // A mesma borda direita (o desenho, não o alvo de toque) e cada ação no meio da altura da linha.
      const reativar = acesso.getByRole('button', { name: 'Reativar acesso' });
      const bordas = await Promise.all([reativar, acesso.getByRole('button', { name: 'Copiar e-mail de acesso' })].map(desenhoDe));
      for (const b of bordas) expect(Math.abs(b.direita - bordas[0].direita)).toBeLessThanOrEqual(1);
      for (const botao of [reativar]) {
        // O botão e a linha medidos no mesmo instante, esperando a ficha assentar (as colunas se redistribuem ao chegar o dado).
        await expect.poll(() => botao.evaluate((el) => {
          const d = (el.firstElementChild ?? el).getBoundingClientRect();
          const l = el.closest('[role="listitem"]')!.getBoundingClientRect();
          return Math.abs(d.top + d.height / 2 - (l.top + l.height / 2));
        })).toBeLessThanOrEqual(1.5);
      }
      // No ⋯, pausado: só "Desativar acesso" (troca o motivo para MANUAL); o "Pausar" não se repete.
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
      await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
      await expect(menu.getByRole('button', { name: /^Definir .*senha/ })).toHaveCount(0);
      await expect(menu.getByRole('button', { name: /^Pausar acesso até quitar/ })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);

      // 3. "Reativar acesso" (sem painel: não tira nada do aluno) usa a rota do Financeiro.
      await reativar.click();
      await expect(page.getByText('Acesso reativado.')).toBeVisible();
      await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();
      await expect(acesso.getByRole('button', { name: 'Reativar acesso' })).toHaveCount(0);

      // 4. "Pausar acesso até quitar" no ⋯, habilitado (há cobrança vencida), com painel.
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      const pausar = menu.getByRole('button', { name: /^Pausar acesso até quitar/ });
      await expect(pausar).toBeEnabled();
      await expect(menu.getByRole('button', { name: /^Desativar acesso/ })).toBeVisible();
      await pausar.click();
      const painelPausar = page.getByRole('alertdialog', { name: 'Pausar acesso até quitar?' });
      await expect(painelPausar.getByText(/vê só as cobranças em aberto/)).toBeVisible();
      await painelPausar.getByRole('button', { name: 'Pausar acesso' }).click();
      await expect(page.getByText('Acesso pausado até o aluno quitar as cobranças vencidas.')).toBeVisible();
      await expect(acesso.getByLabel('Situação: Acesso pausado', { exact: true })).toBeVisible();
      await expect(acesso.getByText(/^Pausado em 19\/10/)).toBeVisible();

      // 5. "Nunca pausar automaticamente este aluno" no ⋯ (sem painel): a ficha ganha a linha e o item troca para o desfazer.
      await expect(acesso.getByText('Nunca pausa automaticamente', { exact: true })).toHaveCount(0);
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      await menu.getByRole('button', { name: /^Nunca pausar automaticamente este aluno/ }).click();
      await expect(page.getByText('Este aluno não será pausado automaticamente.')).toBeVisible();
      await expect(acesso.getByLabel('Pausa automática: Nunca pausa automaticamente', { exact: true })).toBeVisible();
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      await expect(menu.getByRole('button', { name: /^Nunca pausar automaticamente/ })).toHaveCount(0);
      await menu.getByRole('button', { name: /^Voltar a pausar automaticamente/ }).click();
      await expect(page.getByText('O aluno voltou a seguir a pausa automática.')).toBeVisible();
      await expect(acesso.getByText('Nunca pausa automaticamente', { exact: true })).toHaveCount(0);
      expect(pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/alunos/${ALUNO_ID}/pausa-automatica`).map((p) => p.corpo)).toEqual([
        { nunca: true }, { nunca: false }]);
      if (largura === 1280) await capturar(page, 'acesso-nunca-pausar-1280');

      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/alunos/')).map((p) => p.caminho)).toEqual([
        `/alunos/${ALUNO_ID}/reativar-acesso`, `/alunos/${ALUNO_ID}/pausar-acesso`]);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Treinador: sem cobrança vencida o "Pausar" fica apagado com o motivo; sem saber, a API responde e o erro aparece; MANUAL e permissões', async ({ page }) => {
      // A cobrança vencida vem de `GET /alunos/{id}/cobrancas` (30/11; a rota de alunos em atraso saiu).
      await page.setViewportSize({ width: largura, height: 900 });
      let aluno: AlunoDetalhe = { ...ALUNO_DETALHE_BASE };
      let atrasoDisponivel = true;
      let financeiroForaDoAr = false;
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await rotasDoTreinador(page, () => aluno)),
        [`GET /alunos/${ALUNO_ID}/cobrancas`]: (_p, route) => (atrasoDisponivel
          ? json(route, [])
          : json(route, erroApi(503, 'Financeiro indisponível.', 'FINANCEIRO_INDISPONIVEL').corpo, 503)),
        [`POST /alunos/${ALUNO_ID}/pausar-acesso`]: (_p, route) => (financeiroForaDoAr
          ? json(route, erroApi(503, 'Financeiro indisponível.', 'FINANCEIRO_INDISPONIVEL').corpo, 503)
          : json(route, erroApi(409, 'O aluno não tem cobrança vencida em aberto para pausar o acesso.', 'SEM_COBRANCA_VENCIDA').corpo, 409)),
        [`POST /alunos/${ALUNO_ID}/acesso/reativar`]: (_p, route) => {
          aluno = { ...aluno, acessoDesativadoEm: null, acessoDesativadoMotivo: null };
          return json(route, aluno);
        },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
      const acesso = page.getByLabel('Acesso ao app', { exact: true });
      await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();

      // Em dia: o item aparece apagado, com o motivo no próprio item.
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      const menu = page.getByRole('dialog', { name: 'Ações do acesso' });
      const pausar = menu.getByRole('button', { name: 'Pausar acesso até quitar, Sem cobrança vencida', exact: true });
      await expect(pausar).toBeDisabled();
      await expect(menu.getByText('Sem cobrança vencida', { exact: true })).toBeVisible();
      if (largura === 1280) await capturar(page, 'acesso-menu-sem-vencida-1280');
      await page.keyboard.press('Escape');
      // A folha entra no histórico: espera ela fechar antes de recarregar.
      await expect(menu).toHaveCount(0);
      // Fechar volta o histórico; recarregar antes de a volta chegar é abortado.
      await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);

      // Sem saber (as cobranças do aluno falharam): habilitado, e o 409 da API vira texto claro no cartão.
      atrasoDisponivel = false;
      await page.reload();
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      await menu.getByRole('button', { name: /^Pausar acesso até quitar/ }).click();
      await page.getByRole('alertdialog', { name: 'Pausar acesso até quitar?' }).getByRole('button', { name: 'Pausar acesso' }).click();
      await expect(acesso.getByText('Este aluno não tem cobrança vencida em aberto: o acesso só pausa com uma cobrança vencida.', { exact: true })).toBeVisible();
      await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();

      // 503 `FINANCEIRO_INDISPONIVEL` ao pausar: toast de erro, sem erro inline e com o cartão como estava.
      financeiroForaDoAr = true;
      await acesso.getByRole('button', { name: 'Ações do acesso', exact: true }).click();
      await menu.getByRole('button', { name: /^Pausar acesso até quitar/ }).click();
      await page.getByRole('alertdialog', { name: 'Pausar acesso até quitar?' }).getByRole('button', { name: 'Pausar acesso' }).click();
      await expect(page.getByText('Não foi possível verificar as cobranças agora. Tente de novo em instantes.', { exact: true })).toBeVisible();
      await expect(acesso.getByText('Não foi possível verificar as cobranças agora. Tente de novo em instantes.')).toHaveCount(0);
      await expect(acesso.getByText('Este aluno não tem cobrança vencida em aberto: o acesso só pausa com uma cobrança vencida.')).toHaveCount(0);
      await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Carlos Atrasado', level: 1 })).toBeVisible();

      // MANUAL: "Acesso desativado" neutro, sem ⋯, e o "Reativar acesso" é o da equipe (nunca o do Financeiro).
      aluno = { ...aluno, acessoDesativadoEm: '2026-10-17T15:00:00Z', acessoDesativadoMotivo: 'MANUAL' };
      await page.reload();
      await expect(acesso.getByLabel('Situação: Acesso desativado', { exact: true })).toBeVisible();
      await expect(page.getByText('Acesso desativado', { exact: true })).toHaveCount(2);
      await expect(acesso.getByRole('button', { name: 'Ações do acesso', exact: true })).toHaveCount(0);
      await acesso.getByRole('button', { name: 'Reativar acesso' }).click();
      await expect(acesso.getByLabel('Situação: Acesso liberado', { exact: true })).toBeVisible();

      expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/alunos/')).map((p) => p.caminho)).toEqual([
        `/alunos/${ALUNO_ID}/pausar-acesso`, `/alunos/${ALUNO_ID}/pausar-acesso`, `/alunos/${ALUNO_ID}/acesso/reativar`]);
      // As cobranças do aluno falharam de propósito (503): é tratado; nada mais ficou sem resposta.
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Treinador sem FINANCEIRO_LER: o ATRASO aparece como "Acesso desativado" (lista, cabeçalho e cartão), nunca "pausado" nem cobrança vencida, sem ações de pausa', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);
      const aluno: AlunoDetalhe = { ...ALUNO_DETALHE_BASE, acessoDesativadoEm: '2026-10-18T12:00:00Z', acessoDesativadoMotivo: 'ATRASO' };
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await rotasDoTreinador(page, () => aluno, PERMISSOES_TREINADOR)),
      });
      // Lista: o selo neutro, nunca o âmbar.
      await page.goto('/treinador/alunos');
      await expect(page.getByText('Carlos Atrasado')).toBeVisible();
      await expect(page.getByText('Acesso desativado', { exact: true })).toBeVisible();
      await expect(page.getByText(/pausado/i)).toHaveCount(0);
      // Ficha: as mesmas palavras no cabeçalho e no cartão, a nota do desativado e nenhuma menção a atraso.
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
      await expect(page.getByRole('heading', { name: 'Carlos Atrasado', level: 1 })).toBeVisible();
      await expect(page.getByText('Acesso desativado', { exact: true })).toHaveCount(2);
      const acesso = page.getByLabel('Acesso ao app', { exact: true });
      await expect(acesso.getByLabel('Situação: Acesso desativado', { exact: true })).toBeVisible();
      await expect(acesso.getByText(/^Desativado em 18\/10\./)).toBeVisible();
      await expect(page.getByText(/pausado|cobrança vencida/i)).toHaveCount(0);
      // Só o "Reativar acesso" da equipe (ALUNO_CONVITE); nada de pausar, e sem ⋯ (desativar já é o estado).
      await expect(acesso.getByRole('button', { name: 'Reativar acesso' })).toBeVisible();
      await expect(acesso.getByRole('button', { name: 'Ações do acesso', exact: true })).toHaveCount(0);
      // Sem a permissão, nem a lista de atraso nem as cobranças do aluno são pedidas (e o "Nunca pausar" não existe: sem ⋯).
      expect(pedidos.some((p) => p.caminho === '/financeiro/alunos-em-atraso')).toBe(false);
      expect(pedidos.some((p) => p.caminho === `/alunos/${ALUNO_ID}/cobrancas`)).toBe(false);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Treinador: pausar e reativar acesso na folha de cobrança vencida (DetalheDaCobranca)', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);

      let aluno: AlunoDetalhe = { ...ALUNO_DETALHE_BASE };
      const vencida = { ...COBRANCA_ATRASADA, alunoId: ALUNO_ID, alunoNome: 'Carlos Atrasado' };
      const estado = estadoFinanceiro({
        cobrancas: [vencida],
        recebimento: { ...RECEBIMENTO_CONFIGURADO },
        lembretesDasCobrancas: {
          [vencida.id]: {
            itens: [],
            whatsapp: { telefone: '(11) 99999-1111', mensagem: 'Olá, Carlos.' },
            motivoSemWhatsapp: null,
            alunoDesligou: false,
            paraResponsavel: false,
          },
        },
      });

      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await rotasDoTreinador(page, () => aluno)),
        ...(await sessaoComFinanceiro(page)),
        ...rotasDoFinanceiro(estado),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        [`GET /alunos/${ALUNO_ID}/cobrancas`]: (_p, route) => json(route, estado.cobrancas),
        [`POST /cobrancas/${vencida.id}/link`]: { corpo: { url: LINK_DE_PAGAMENTO } },
        [`POST /alunos/${ALUNO_ID}/pausar-acesso`]: (_p, route) => {
          aluno = { ...aluno, acessoDesativadoEm: '2026-10-19T13:00:00Z', acessoDesativadoMotivo: 'ATRASO' };
          // A cobrança sai da página recarregada: com o detalhe aberto, ele viraria "Cobrança não encontrada".
          estado.cobrancas = [];
          return json(route, aluno);
        },
        [`POST /alunos/${ALUNO_ID}/reativar-acesso`]: (_p, route) => {
          aluno = { ...aluno, acessoDesativadoEm: null, acessoDesativadoMotivo: null };
          return json(route, aluno);
        },
      });

      await page.goto('/treinador/financeiro?aba=cobrancas');
      await page.getByRole('button', { name: 'Abrir cobrança de Carlos Atrasado' }).click();
      // D18: o modal pelo nome (o ⋯ aberto é um segundo diálogo); pausar e reativar ficam no ⋯ e o grupo "Acesso ao app" explica.
      const modal = page.getByRole('dialog', { name: 'Cobrança · Carlos Atrasado' });
      const acessoAoApp = modal.getByRole('group', { name: 'Acesso ao app' });
      await expect(acessoAoApp).toContainText('Pausar acesso até quitar');
      const mais = page.getByRole('dialog', { name: 'Mais ações', exact: true });
      const abrirMais = async () => {
        await modal.getByRole('button', { name: 'Mais ações da cobrança' }).click();
        await expect(mais).toBeVisible();
      };

      // Pausar acesso pelo ⋯ da cobrança vencida: o detalhe fecha.
      await abrirMais();
      await expect(mais.getByRole('button', { name: /^Reativar acesso/ })).toHaveCount(0);
      await mais.getByRole('button', { name: /^Pausar acesso até quitar/ }).click();
      const painelPausar = page.getByRole('alertdialog', { name: 'Pausar acesso até quitar?' });
      await expect(painelPausar).toBeVisible();
      await painelPausar.getByRole('button', { name: 'Pausar acesso' }).click();
      await expect(page.getByText('Acesso do aluno pausado até a quitação.')).toBeVisible();
      await expect(modal).toHaveCount(0);
      await expect(page.getByText('Cobrança não encontrada')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => (history.state as { folhaNivel?: number } | null)?.folhaNivel ?? 0)).toBe(0);

      // Reativar pelo ⋯ da mesma cobrança, aberta pela ficha (que informa o motivo do acesso): o item troca e o detalhe fecha.
      estado.cobrancas = [vencida];
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
      await page.getByRole('button', { name: /^Abrir cobrança de / }).click();
      await expect(acessoAoApp).toContainText('pausado até a quitação');
      await abrirMais();
      await expect(mais.getByRole('button', { name: /^Pausar acesso até quitar/ })).toHaveCount(0);
      await mais.getByRole('button', { name: /^Reativar acesso/ }).click();
      const painelReativar = page.getByRole('alertdialog', { name: 'Reativar acesso do aluno?' });
      await expect(painelReativar).toBeVisible();
      await painelReativar.getByRole('button', { name: 'Reativar acesso' }).click();
      await expect(page.getByText('Acesso do aluno reativado.')).toBeVisible();
      await expect(modal).toHaveCount(0);

      expect(pedidos.some((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/pausar-acesso`)).toBe(true);
      expect(pedidos.some((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/reativar-acesso`)).toBe(true);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

/**
 * Contato da tela de acesso pausado (30/11, `docs/planos/inadimplencia.md`, item B): "Falar com meu treinador" abre o WhatsApp
 * da consultoria com a mensagem pronta; sem WhatsApp, o e-mail de contato (`emailDaConsultoria` do `GET /eu`) como `mailto:`
 * com "Copiar e-mail"; sem nenhum dos dois, a tela não oferece contato. Só dados fictícios.
 */
async function abrirPausadoComContato(page: Page, largura: number, contato: { whatsappDaConsultoria?: string; emailDaConsultoria?: string | null }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const baseSessao = await sessaoDeAluno(page);
  const { whatsappDaConsultoria: _semNumero, emailDaConsultoria: _semEmail, ...euBase } =
    (baseSessao['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  const api = await simularApi(page, {
    ...baseSessao,
    'GET /eu': { corpo: { ...euBase, ...contato, pagamentosHabilitados: true, aluno: { id: ALUNO_ID, nome: ALUNO.nome, acessoDesativadoMotivo: 'ATRASO' } } },
    'GET /aluno/financeiro': { corpo: FINANCEIRO_PAUSADO },
    'GET /aluno/financeiro/lembretes': { corpo: { desativado: false } },
    'GET /aluno/foto-perfil': { status: 404, corpo: { status: 404, message: 'Sem foto.', codigo: 'NAO_ENCONTRADO' } },
  });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: 'Seu acesso está pausado', exact: true, level: 1 })).toBeVisible();
  await expect(page.getByText('Para liberar o acesso')).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px: contato na tela de acesso pausado`, () => {
    test('com WhatsApp: "Falar com meu treinador" abre o wa.me fora do app com a mensagem pronta', async ({ page, context }) => {
      await context.route('https://wa.me/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>WhatsApp</title>' }));
      const { naoTratadas, errosDaPagina } = await abrirPausadoComContato(page, largura, { whatsappDaConsultoria: '45999998888', emailDaConsultoria: 'contato@exemplo.test' });
      const falar = page.getByRole('button', { name: 'Falar com meu treinador pelo WhatsApp' });
      await expect(falar).toBeVisible();
      await expect(falar).toContainText('Falar com meu treinador');
      // Com WhatsApp, o e-mail não aparece.
      await expect(page.getByRole('link', { name: /^Escrever para/ })).toHaveCount(0);
      if (largura === 390) await capturar(page, 'acesso-pausado-contato-whatsapp-390');
      const [popup] = await Promise.all([page.waitForEvent('popup'), falar.click()]);
      await popup.waitForLoadState();
      const url = new URL(popup.url());
      expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
      expect(url.searchParams.get('text')).toBe('Oi! Meu acesso está pausado e quero regularizar a cobrança de 10/2026.');
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem WhatsApp, com e-mail: o e-mail como mailto: e "Copiar e-mail" avisa', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      // O clique no `mailto:` é registrado e não sai da página (o navegador sem interface não tem programa de e-mail).
      await page.addInitScript(() => {
        const w = window as unknown as { mailtos: string[] };
        w.mailtos = [];
        const clicar = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
          if (this.href.startsWith('mailto:')) w.mailtos.push(this.href);
          else clicar.call(this);
        };
      });
      const { naoTratadas, errosDaPagina } = await abrirPausadoComContato(page, largura, { emailDaConsultoria: 'contato@exemplo.test' });
      await expect(page.getByRole('button', { name: /^Falar com meu treinador/ })).toHaveCount(0);
      await expect(page.getByText('E-mail do seu treinador')).toBeVisible();
      if (largura === 390) await capturar(page, 'acesso-pausado-contato-email-390');
      await page.getByRole('link', { name: 'Escrever para contato@exemplo.test' }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { mailtos: string[] }).mailtos)).toEqual(['mailto:contato@exemplo.test']);
      await page.getByRole('button', { name: 'Copiar e-mail do seu treinador' }).click();
      await expect(page.getByText('E-mail copiado.')).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('contato@exemplo.test');
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem WhatsApp nem e-mail: a tela não oferece contato', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirPausadoComContato(page, largura, { emailDaConsultoria: null });
      await expect(page.getByRole('button', { name: 'Já paguei · verificar' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Falar com meu treinador/ })).toHaveCount(0);
      await expect(page.getByRole('link', { name: /^Escrever para/ })).toHaveCount(0);
      await expect(page.getByText('E-mail do seu treinador')).toHaveCount(0);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

/**
 * Redesenho de 21/12 (`docs/planos/acesso-pausado-do-aluno-21-12.md`): o total soma só as vencidas que seguram a pausa (a da
 * Kiwify fica em Próximas), a ação principal segue a forma de pagamento (link = "Pagar agora" ou "Pagar R$ X" por cobrança;
 * sem link = "Falar com meu treinador") e "Já paguei · verificar" diz o que esperar pelo meio. `fixarHoje` = 19/10/2026.
 * Só dados fictícios.
 */
const vencida = (id: string, extra: Partial<FinanceiroDoAluno['abertas'][number]> = {}): FinanceiroDoAluno['abertas'][number] => ({
  ...FINANCEIRO_PAUSADO.abertas[0], id, ...extra,
});

async function abrirPausado(page: Page, largura: number, financeiro: () => { status?: number; corpo: unknown }) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const baseSessao = await sessaoDeAluno(page);
  const euBase = (baseSessao['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
  const api = await simularApi(page, {
    ...baseSessao,
    'GET /eu': { corpo: { ...euBase, whatsappDaConsultoria: '45999998888', pagamentosHabilitados: true, aluno: { id: ALUNO_ID, nome: ALUNO.nome, acessoDesativadoMotivo: 'ATRASO' } } },
    'GET /aluno/financeiro': (_p, route) => { const r = financeiro(); return json(route, r.corpo, r.status ?? 200); },
    'GET /aluno/financeiro/lembretes': { corpo: { desativado: false } },
    'GET /aluno/foto-perfil': { status: 404, corpo: { status: 404, message: 'Sem foto.', codigo: 'NAO_ENCONTRADO' } },
  });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: 'Seu acesso está pausado', exact: true, level: 1 })).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px: redesenho do acesso pausado`, () => {
    test('sem link: total só das vencidas que bloqueiam, Vencidas e Próximas, WhatsApp como principal e aviso do meio ao verificar', async ({ page }) => {
      const financeiro: FinanceiroDoAluno = {
        ...FINANCEIRO_PAUSADO,
        abertas: [
          vencida('c0000000-0000-4000-8000-000000000031', { competencia: '2026-09-05', vencimento: '2026-09-05', valorCentavos: 27_900 }),
          vencida('c0000000-0000-4000-8000-000000000032', { competencia: '2026-08-05', vencimento: '2026-08-05', valorCentavos: 15_000, cobrancaAutomatica: 'KIWIFY' }),
          vencida('c0000000-0000-4000-8000-000000000033', { competencia: '2026-10-23', vencimento: '2026-10-23', valorCentavos: 27_900, vencida: false }),
        ],
        pagamentoOnline: false,
        formasDePagamento: ['MANUAL'],
      };
      const { naoTratadas, errosDaPagina } = await abrirPausado(page, largura, () => ({ corpo: financeiro }));
      // O total é só a de setembro: a da Kiwify vencida não segura a pausa.
      await expect(page.getByLabel('Para liberar o acesso: R$ 279,00, 1 cobrança vencida')).toBeVisible();
      await expect(page.getByText('Vencida há 44 dias')).toBeVisible();
      await expect(page.getByText('Venceu em 05/09/2026')).toBeVisible();
      await expect(page.getByText('Próximas')).toBeVisible();
      await expect(page.getByText('Não bloqueia seu acesso.')).toBeVisible();
      await expect(page.getByText('Vence em 4 dias')).toBeVisible();
      await expect(page.getByText('Cobrança automática', { exact: true })).toBeVisible();
      // A da Kiwify já venceu, mas não bloqueia: neutra, com o verbo no passado.
      await expect(page.getByText('Venceu em 05/08/2026')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Pagar/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Falar com meu treinador pelo WhatsApp' })).toBeVisible();
      await expect(page.getByText('Seu treinador combina a forma de pagamento com você e registra quando receber.')).toBeVisible();
      await capturar(page, `acesso-pausado-sem-link-${largura}`);
      await page.getByRole('button', { name: 'Já paguei · verificar' }).click();
      await expect(page.getByText(/^Ainda não recebemos a confirmação\. Seu treinador confirma/).first()).toBeVisible();
      await expect(page.getByText(/boleto/i)).toHaveCount(0);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('com link e duas vencidas: "Pagar R$ X" para cada uma; ao verificar, o aviso de Pix e cartão', async ({ page }) => {
      const financeiro: FinanceiroDoAluno = {
        ...FINANCEIRO_PAUSADO,
        abertas: [
          vencida('c0000000-0000-4000-8000-000000000041', { competencia: '2026-10-05', vencimento: '2026-10-05', valorCentavos: 25_000 }),
          vencida('c0000000-0000-4000-8000-000000000042', { competencia: '2026-09-05', vencimento: '2026-09-05', valorCentavos: 10_000 }),
        ],
      };
      const { naoTratadas, errosDaPagina } = await abrirPausado(page, largura, () => ({ corpo: financeiro }));
      await expect(page.getByLabel('Para liberar o acesso: R$ 350,00, 2 cobranças vencidas')).toBeVisible();
      await expect(page.getByText('Ele volta assim que as cobranças vencidas forem pagas.')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Pagar R\$\s100,00/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Pagar R\$\s250,00/ })).toBeVisible();
      // O WhatsApp fica de apoio, embaixo.
      await expect(page.getByRole('button', { name: 'Falar com meu treinador pelo WhatsApp' })).toBeVisible();
      await capturar(page, `acesso-pausado-com-link-${largura}`);
      await page.getByRole('button', { name: 'Já paguei · verificar' }).click();
      await expect(page.getByText('Ainda não recebemos a confirmação. Pagamentos por Pix ou cartão costumam ser confirmados em minutos.').first()).toBeVisible();
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem vencida que bloqueia (o servidor ainda não destravou): sem total, o verificar é a ação principal', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirPausado(page, largura, () => ({ corpo: { ...FINANCEIRO_PAUSADO, abertas: [] } }));
      await expect(page.getByText('Não encontramos cobrança vencida em aberto. Verifique de novo para liberar o acesso.')).toBeVisible();
      await expect(page.getByText('Para liberar o acesso', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel(/^Para liberar o acesso:/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Já paguei · verificar' })).toBeVisible();
      await capturar(page, `acesso-pausado-vazio-${largura}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API nas cobranças: a mensagem, o contato e o verificar continuam', async ({ page }) => {
      const { naoTratadas } = await abrirPausado(page, largura, () => erroApi(500, 'Não foi possível carregar as cobranças.'));
      await expect(page.getByText('Para liberar o acesso')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Falar com meu treinador pelo WhatsApp' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Já paguei · verificar' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
      await capturar(page, `acesso-pausado-erro-${largura}`);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
    });
  });
}
