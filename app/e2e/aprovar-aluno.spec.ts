import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PlanoResponse } from '../src/api/financeiroTipos';
import type { AprovacaoResponse, InscricaoResumo } from '../src/api/inscricoesTipos';
import { layoutPadraoDaFabrica } from '../src/dominio/layoutsPadrao.exemplo';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { contagensFalsas, detalheFalso, resumoFalso, rotasDaTela } from './inscricoes-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * "Aprovar aluno" em um passo (D7 de `docs/planos/onboarding-otp-anamnese-04-12.md`): a folha já preenchida (e-mail, pagamento
 * com o plano escolhido na página, anamnese padrão), o corpo exato do `POST /inscricoes/{id}/aprovar`, o erro da API, o
 * estado sem e-mail e sem WhatsApp válido, e o Kanban (arrastar para Aceitas ou o ⋯ do cartão) abrindo a mesma folha. Só
 * dados fictícios, em 390 e 1280 px.
 */

const PLANO: PlanoResponse = {
  id: 'p0000000-0000-4000-8000-000000000081', nome: 'Plano Trimestral', valorCentavos: 99700, periodicidade: 'TRIMESTRAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true,
};
const OUTRO_PLANO: PlanoResponse = { ...PLANO, id: 'p0000000-0000-4000-8000-000000000082', nome: 'Plano Mensal', valorCentavos: 39700, periodicidade: 'MENSAL' };
const Q_PADRAO = 'q0000000-0000-4000-8000-000000000081';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000881';
const ALUNO_EXISTENTE = 'a0000000-0000-4000-8000-000000000882';
const LINK_DA_ANAMNESE = 'https://consultoria.exemplo.test/anamnese#codigo=link-ficticio-881';
const COM_FINANCEIRO = { pagamentosHabilitados: true, permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'] };

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const aprovacoes = (pedidos: { metodo: string; caminho: string; corpo?: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/aprovar'));

async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/aprovar-aluno-${nome}.png` });
}

/** Interessados com uma inscrição na lista; o clipboard da página guarda o texto copiado em `window.__copiado`. */
async function abrir(page: Page, largura: number, item: InscricaoResumo, respostas: RespostasApi, opcoes: { financeiro?: boolean; caminho?: string } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (texto: string) => { (window as unknown as { __copiado?: string }).__copiado = texto; return Promise.resolve(); } },
    });
  });
  // Capturas no escuro: E2E_TEMA=ESCURO grava a preferência do treinador antes de abrir a tela.
  if (process.env.E2E_TEMA === 'ESCURO') {
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  }
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, opcoes.financeiro ? COM_FINANCEIRO : {})),
    ...rotasDaTela({ 'GET /inscricoes/contagens': { corpo: contagensFalsas({ [item.situacao]: 1 }) } }),
    'GET /inscricoes': (p, route) => {
      const situacao = p.busca.get('situacao');
      return json(route, !situacao || situacao === 'ABERTAS' || situacao === item.situacao ? { itens: [item], total: 1 } : { itens: [], total: 0 });
    },
    'GET /questionarios/opcoes': (p, route) => json(route, p.busca.get('finalidade') === 'ANAMNESE'
      ? [{ id: Q_PADRAO, nome: 'Anamnese inicial', padrao: true }] : []),
    // As boas-vindas do "Aluno aprovado" usam o layout padrão de fábrica (só com o acesso liberado).
    'GET /layouts/ativos': { corpo: [layoutPadraoDaFabrica('BOAS_VINDAS_ACESSO')] },
    ...respostas,
  });
  await page.goto(opcoes.caminho ?? '/treinador/interessados');
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}

/** Abre a inscrição e a folha "Aprovar aluno" pelo botão do rodapé. */
async function abrirAprovacao(page: Page, nome: string): Promise<Locator> {
  await page.getByRole('button', { name: `Abrir inscrição de ${nome}` }).click();
  await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
  await expect(folha.getByText('Ao aprovar')).toBeVisible();
  return folha;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test('pagamento confirmado: plano da página já marcado, valor diferente pede o motivo, corpo exato e boas-vindas prontas', async ({ page }) => {
      const item = resumoFalso(1, {
        nome: 'Bruna Aprovada', email: 'bruna@exemplo.test', situacao: 'EM_NEGOCIACAO', pagamento: 'CONFIRMADO_MANUAL', versao: 4,
        planoComercialId: PLANO.id, planoComercialNome: PLANO.nome,
      });
      const detalhe = detalheFalso(item, {
        pagamentoConfirmadoPorNome: TREINADOR.nome, pagamentoConfirmadoEm: '2026-12-01T12:00:00Z',
        proposta: { ...detalheFalso(item).proposta, planoId: PLANO.id, planoNome: PLANO.nome, periodicidade: 'TRIMESTRAL', valorCentavos: 89700 },
      });
      const resposta: AprovacaoResponse = {
        inscricaoId: item.id, alunoId: ALUNO_ID, whatsapp: item.whatsapp, emailDeAcesso: 'bruna@exemplo.test', acessoLiberado: true,
        emailEmUso: false, contratacaoId: 'c0000000-0000-4000-8000-000000000881', anamneseId: 'n0000000-0000-4000-8000-000000000881',
        anamneseLink: LINK_DA_ANAMNESE, conviteContingencia: false,
      };
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, item, {
        [`GET /inscricoes/${item.id}`]: { corpo: detalhe },
        'GET /financeiro/planos': { corpo: [PLANO, OUTRO_PLANO] },
        [`POST /inscricoes/${item.id}/aprovar`]: { corpo: resposta },
      }, { financeiro: true });

      const folha = await abrirAprovacao(page, item.nome);
      await expect(folha.getByLabel('E-mail de acesso: bruna@exemplo.test')).toBeVisible();
      await expect(folha.getByRole('radio', { name: 'Pagamento confirmado' })).toHaveAttribute('aria-checked', 'true');
      // A cortesia some com o pagamento já confirmado (a API responderia 409).
      await expect(folha.getByRole('radio', { name: 'Sem cobrança' })).toHaveCount(0);
      await expect(folha.getByRole('button', { name: /^Plano: Plano Trimestral/ })).toBeVisible();
      await expect(folha.getByText('A proposta combinou R$ 897,00.', { exact: false })).toBeVisible();
      await expect(folha.getByRole('radio', { name: 'Anamnese inicial (padrão)' })).toHaveAttribute('aria-checked', 'true');
      await expect(folha.getByText('Contrata Plano Trimestral e registra a primeira cobrança como paga.', { exact: false })).toBeVisible();
      await expect(folha.getByText('Libera o acesso ao app pelo e-mail bruna@exemplo.test', { exact: false })).toBeVisible();
      await capturar(page, `folha-${largura}`);

      // Valor diferente do plano sem motivo: erro no campo, foco nele e nada enviado.
      await folha.getByLabel('Valor (opcional)').fill('897,00');
      const motivo = folha.getByLabel('Motivo do valor diferente');
      await expect(motivo).toBeVisible();
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      await expect(folha.getByText('Explique por que o valor é diferente do plano.')).toBeVisible();
      await expect(motivo).toBeFocused();
      expect(aprovacoes(pedidos)).toHaveLength(0);
      await motivo.fill('Desconto combinado na conversa');
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

      const feito = page.getByRole('dialog', { name: 'Aluno aprovado' });
      await expect(feito.getByText('Bruna Aprovada agora é aluno da consultoria.')).toBeVisible();
      await expect(feito.getByText('A inscrição fica em Aceitos.')).toBeVisible();
      await expect(feito.getByRole('button', { name: 'Abrir ficha do aluno' })).toBeVisible();
      await expect(feito.getByText('Acesso liberado', { exact: true })).toBeVisible();
      await expect(feito.getByText('Entra no app com este e-mail e um código de 6 dígitos.')).toBeVisible();
      await expect(feito.getByLabel('E-mail de acesso: bruna@exemplo.test')).toBeVisible();
      await expect(feito.getByText('Plano contratado: as cobranças ficam no Financeiro, na ficha do aluno.')).toBeVisible();
      await expect(feito.getByText('Anamnese enviada: o link está na mensagem e vale uma vez.')).toBeVisible();
      await expect(feito.getByText(LINK_DA_ANAMNESE, { exact: false })).toBeVisible();
      await expect(feito.getByRole('button', { name: 'Enviar boas-vindas no WhatsApp' })).toBeEnabled();
      await expect(feito.getByRole('button', { name: 'Abrir ficha do aluno' })).toBeVisible();
      expect(aprovacoes(pedidos)).toHaveLength(1);
      expect(aprovacoes(pedidos)[0].corpo).toEqual({
        versao: 4, email: null, modoFinanceiro: 'PAGO_AGORA', anamneseQuestionarioId: Q_PADRAO,
        planoComercialId: PLANO.id, valorCentavos: 89700, motivoValor: 'Desconto combinado na conversa',
      });
      await capturar(page, `aprovado-${largura}`);

      await feito.getByRole('button', { name: 'Copiar mensagem' }).click();
      await expect(page.getByText('Mensagem copiada.')).toBeVisible();
      const copiado = await page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado ?? '');
      expect(copiado).toContain('digite o e-mail bruna@exemplo.test');
      expect(copiado).toContain('código de 6 dígitos');
      expect(copiado).toContain(LINK_DA_ANAMNESE);

      // Fechar volta à inscrição, que já não oferece aprovar de novo.
      await feito.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(feito).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Aprovar aluno', exact: true })).toHaveCount(0);
      expect(aprovacoes(pedidos)).toHaveLength(1);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('erro da API: e-mail de aluno que já existe fica na folha com "Abrir ficha do aluno" e nada é marcado como aprovado', async ({ page }) => {
      const item = resumoFalso(2, { nome: 'Caio Repetido', email: 'caio@exemplo.test', situacao: 'EM_CONTATO', versao: 2 });
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, item, {
        [`GET /inscricoes/${item.id}`]: { corpo: detalheFalso(item) },
        [`POST /inscricoes/${item.id}/aprovar`]: erroApi(409, 'Já existe um aluno com este e-mail.', 'ALUNO_JA_EXISTE',
          [{ field: 'alunoId', message: ALUNO_EXISTENTE }]),
      });
      const folha = await abrirAprovacao(page, item.nome);
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      await expect(folha.getByText('Já existe um aluno com este e-mail.')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Abrir ficha do aluno' })).toBeVisible();
      await expect(page.getByRole('dialog', { name: 'Aluno aprovado' })).toHaveCount(0);
      // A folha segue aberta e o botão continua (a pessoa pode corrigir e tentar de novo).
      await expect(folha.getByRole('button', { name: 'Aprovar aluno', exact: true })).toBeEnabled();
      expect(aprovacoes(pedidos)).toHaveLength(1);
      await capturar(page, `erro-${largura}`);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem e-mail e sem WhatsApp válido: o e-mail é conferido, o aluno fica sem acesso e só dá para copiar a mensagem', async ({ page }) => {
      const item = resumoFalso(3, { nome: 'Dora Sem Email', email: null, whatsapp: '12345', situacao: 'NOVA', versao: 1 });
      const resposta: AprovacaoResponse = {
        inscricaoId: item.id, alunoId: ALUNO_ID, whatsapp: null, emailDeAcesso: null, acessoLiberado: false, emailEmUso: false,
        contratacaoId: null, anamneseId: null, anamneseLink: null, conviteContingencia: true,
      };
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, item, {
        [`GET /inscricoes/${item.id}`]: { corpo: detalheFalso(item) },
        'GET /questionarios/opcoes': { corpo: [] },
        [`POST /inscricoes/${item.id}/aprovar`]: { corpo: resposta },
      });
      const folha = await abrirAprovacao(page, item.nome);
      const email = folha.getByLabel('E-mail de acesso (opcional)');
      await expect(email).toBeVisible();
      await expect(folha.getByText('Nenhuma anamnese publicada', { exact: false })).toBeVisible();
      await email.fill('sem-arroba');
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      await expect(folha.getByText('Informe um e-mail válido, como nome@exemplo.com.')).toBeVisible();
      await expect(email).toBeFocused();
      expect(aprovacoes(pedidos)).toHaveLength(0);
      await email.fill('');
      await expect(folha.getByText('Sem e-mail, o aluno fica sem acesso ao app até você informar o e-mail na ficha.', { exact: false })).toBeVisible();
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

      const feito = page.getByRole('dialog', { name: 'Aluno aprovado' });
      await expect(feito.getByText('Sem acesso ao app', { exact: true })).toBeVisible();
      await expect(feito.getByText('O aluno ficou sem acesso: faltou o e-mail.', { exact: false })).toBeVisible();
      await expect(feito.getByText('Em seguida enviamos o seu acesso ao app.', { exact: false })).toBeVisible();
      await expect(feito.getByRole('button', { name: 'Enviar boas-vindas no WhatsApp' })).toBeDisabled();
      await expect(feito.getByText('O WhatsApp da inscrição não tem DDD válido. Copie a mensagem.')).toBeVisible();
      await feito.getByRole('button', { name: 'Copiar mensagem' }).click();
      await expect(page.getByText('Mensagem copiada.')).toBeVisible();
      expect(aprovacoes(pedidos)[0].corpo).toEqual({ versao: 1, email: null, modoFinanceiro: 'COBRAR_DEPOIS', anamneseQuestionarioId: null });
      await capturar(page, `sem-acesso-${largura}`);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Kanban: levar o cartão para Aceitas abre a mesma folha "Aprovar aluno", sem mover nem cadastrar', async ({ page }) => {
      const item = resumoFalso(4, { nome: 'Eva Kanban', email: 'eva@exemplo.test', situacao: 'NOVA', versao: 1 });
      const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, item, {
        [`GET /inscricoes/${item.id}`]: { corpo: detalheFalso(item) },
      }, { caminho: '/treinador/interessados?visao=kanban' });

      if (largura === 1280) {
        // PC: arrastar até a coluna Aceitas (só com as encerradas à mostra).
        await page.getByRole('checkbox', { name: 'Mostrar aceitas e encerradas' }).click();
        const cartao = page.getByRole('button', { name: `Abrir inscrição de ${item.nome}` });
        const destino = page.getByRole('list', { name: /^Aceitas/ });
        await expect(destino).toBeVisible();
        const de = (await caixaParada(cartao))!;
        const para = (await caixaParada(destino))!;
        await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(450);
        for (let k = 1; k <= 12; k += 1) {
          await page.mouse.move(de.x + de.width / 2 + ((para.x + para.width / 2) - (de.x + de.width / 2)) * k / 12,
            de.y + de.height / 2 + ((para.y + 60) - (de.y + de.height / 2)) * k / 12);
        }
        await page.mouse.up();
      } else {
        // Celular (uma coluna por vez, sem arrastar): o ⋯ do cartão faz o mesmo.
        await page.getByRole('button', { name: `Ações de ${item.nome}` }).click();
        await page.getByRole('dialog', { name: `Ações de ${item.nome}` }).getByRole('button', { name: 'Aprovar aluno' }).click();
      }

      const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
      await expect(folha.getByText('Ao aprovar')).toBeVisible();
      await expect(folha.getByLabel('E-mail de acesso: eva@exemplo.test')).toBeVisible();
      expect(pedidos.some((p) => p.metodo === 'PUT' && p.caminho.endsWith('/etapa'))).toBe(false);
      expect(aprovacoes(pedidos)).toHaveLength(0);
      // Fechar a aprovação deixa a inscrição aberta, ainda com "Aprovar aluno" no rodapé.
      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(folha).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Aprovar aluno', exact: true })).toBeVisible();
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
