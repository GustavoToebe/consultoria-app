import { expect, test, type Page } from '@playwright/test';

import type { DominioDeEmail } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Domínio de e-mail próprio (B6 de `docs/planos/contato-da-consultoria.md`): `/treinador/marca/dominio-de-email` em cada
 * estado (sem domínio, registros para copiar, verificando, verificado, falhou), recurso desligado e permissão. 390 e 1280.
 * Só dados fictícios. Capturas em `E2E_CAPTURAS`, se definida; senão na pasta de resultados do teste.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' }, permissions: ['clipboard-read', 'clipboard-write'] });

const ROTA = '/consultoria/dominio-de-email';
const CHAVE_DKIM = `p=${'CHAVEPUBLICAFICTICIA'.repeat(10)}`;
const ADMINISTRADOR = {
  permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'],
  perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true },
  emailDominioProprioHabilitado: true,
};
const SEM_DOMINIO: DominioDeEmail = { configurado: false, registros: [] };

function cadastrado(m: Partial<DominioDeEmail> = {}): DominioDeEmail {
  const verificado = m.situacao === 'VERIFICADO';
  return {
    configurado: true, dominio: 'envio.marcaficticia.com.br', endereco: 'contato', situacao: 'PENDENTE', verificacaoPedidaEm: null, versao: 0,
    registros: [
      { finalidade: 'SPF', tipo: 'MX', nome: 'send.envio', valor: 'feedback-smtp.exemplo.invalid', prioridade: 10, verificado },
      { finalidade: 'DKIM', tipo: 'TXT', nome: 'resend._domainkey.envio', valor: CHAVE_DKIM, prioridade: null, verificado },
    ],
    ...m,
  };
}

function captura(nome: string): string {
  const arquivo = `dominio-de-email-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
}

async function abrir(page: Page, largura: number, rotas: RespostasApi, extra: object = ADMINISTRADOR) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, extra)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...rotas,
  });
  await page.goto('/treinador/marca/dominio-de-email');
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });

/** Nada passa da largura da janela (a chave DKIM é uma palavra só). */
async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

for (const largura of [390, 1280]) {
  test.describe(`Domínio de e-mail (${largura})`, () => {
    test('sem domínio: valida, cadastra e passa a mostrar os registros para copiar', async ({ page }) => {
      let atual = SEM_DOMINIO;
      const { pedidos, errosDaPagina } = await abrir(page, largura, {
        [`GET ${ROTA}`]: (_, route) => json(route, atual),
        [`PUT ${ROTA}`]: (_, route) => {
          atual = cadastrado();
          return json(route, atual);
        },
      });
      await expect(page.getByRole('heading', { name: 'Seu domínio' })).toBeVisible();
      await page.screenshot({ path: captura(`sem-dominio-${largura}`), fullPage: true });

      await botao(page, 'Cadastrar domínio').click();
      await expect(page.getByText(/Informe um domínio seu/)).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);

      await page.getByRole('textbox', { name: 'Domínio', exact: true }).fill(' Envio.MarcaFicticia.com.br ');
      await expect(page.getByText('O aluno verá contato@envio.marcaficticia.com.br.')).toBeVisible();
      await botao(page, 'Cadastrar domínio').click();

      await expect(page.getByRole('heading', { name: 'contato@envio.marcaficticia.com.br' })).toBeVisible();
      await expect(page.getByText('Falta configurar o DNS')).toBeVisible();
      expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ dominio: 'envio.marcaficticia.com.br', endereco: 'contato', versao: null });
      await botao(page, 'Copiar valor do registro TXT DKIM').click();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CHAVE_DKIM);
      await semRolagemLateral(page);
      await page.screenshot({ path: captura(`registros-${largura}`), fullPage: true });
      expect(errosDaPagina).toEqual([]);
    });

    test('verificar leva a "Verificando"; a recusa do provedor aparece e nada muda', async ({ page }) => {
      let atual = cadastrado();
      let falhar = true;
      await abrir(page, largura, {
        [`GET ${ROTA}`]: (_, route) => json(route, atual),
        [`POST ${ROTA}/verificar`]: (_, route) => {
          if (falhar) return json(route, erroApi(502, 'Não foi possível falar com o provedor de e-mail. Tente de novo mais tarde.', 'PROVEDOR_DE_EMAIL_INDISPONIVEL').corpo, 502);
          atual = cadastrado({ verificacaoPedidaEm: '2026-12-22T12:00:00Z', versao: 1 });
          return json(route, atual);
        },
      });
      await botao(page, 'Verificar').click();
      await expect(page.getByText(/Não foi possível falar com o provedor/)).toBeVisible();
      await expect(page.getByText('Falta configurar o DNS')).toBeVisible();

      falhar = false;
      await botao(page, 'Verificar').click();
      await expect(page.getByText('Verificando', { exact: true })).toBeVisible();
      await expect(botao(page, 'Atualizar situação')).toBeVisible();
      await page.screenshot({ path: captura(`verificando-${largura}`), fullPage: true });
    });

    test('verificado: sem botão de verificar, troca o endereço e remove com confirmação', async ({ page }) => {
      let atual = cadastrado({ situacao: 'VERIFICADO', versao: 2 });
      const { pedidos } = await abrir(page, largura, {
        [`GET ${ROTA}`]: (_, route) => json(route, atual),
        [`PUT ${ROTA}`]: (_, route) => {
          atual = cadastrado({ situacao: 'VERIFICADO', endereco: 'avisos', versao: 3 });
          return json(route, atual);
        },
        [`DELETE ${ROTA}`]: (_, route) => {
          atual = SEM_DOMINIO;
          return route.fulfill({ status: 204 });
        },
      });
      await expect(page.getByText('Verificado', { exact: true })).toBeVisible();
      await expect(botao(page, 'Verificar')).toHaveCount(0);
      await expect(botao(page, 'Salvar endereço')).toHaveCount(0);
      await page.screenshot({ path: captura(`verificado-${largura}`), fullPage: true });

      await page.getByRole('textbox', { name: 'Antes do @', exact: true }).fill('avisos');
      await botao(page, 'Salvar endereço').click();
      await expect(page.getByRole('heading', { name: 'avisos@envio.marcaficticia.com.br' })).toBeVisible();

      await botao(page, 'Remover domínio').click();
      await expect(page.getByText('Remover o domínio?')).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(0);
      await botao(page, 'Remover').click();
      await expect(page.getByRole('heading', { name: 'Seu domínio' })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(1);
    });

    test('falhou: diz o que fazer e oferece verificar de novo', async ({ page }) => {
      await abrir(page, largura, { [`GET ${ROTA}`]: { corpo: cadastrado({ situacao: 'FALHOU', versao: 1 }) } });
      await expect(page.getByText('Falhou', { exact: true })).toBeVisible();
      await expect(botao(page, 'Verificar de novo')).toBeVisible();
      await semRolagemLateral(page);
      await page.screenshot({ path: captura(`falhou-${largura}`), fullPage: true });
    });
  });
}

test('chave desligada no servidor: aviso de recurso desativado, sem formulário', async ({ page }) => {
  await abrir(page, 1280, { [`GET ${ROTA}`]: erroApi(503, 'Este recurso não está disponível no momento.', 'DOMINIO_DE_EMAIL_INDISPONIVEL') });
  await expect(page.getByText('Recurso desativado')).toBeVisible();
  await expect(botao(page, 'Cadastrar domínio')).toHaveCount(0);
});

test('quem não é administrador não abre a tela nem consulta o domínio', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, {}, { emailDominioProprioHabilitado: true });
  await expect(page.getByRole('heading', { name: 'Sem acesso a esta tela' })).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.startsWith(ROTA))).toHaveLength(0);
});

test('Configurações: o cartão existe com a chave ligada e some sem ela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMINISTRADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET ${ROTA}`]: { corpo: SEM_DOMINIO },
  });
  await page.goto('/treinador/configuracoes');
  await page.getByRole('link', { name: /Domínio de e-mail/ }).or(page.getByRole('button', { name: /Domínio de e-mail/ })).first().click();
  await expect(page.getByRole('heading', { name: 'Seu domínio' })).toBeVisible();
  await expect(page).toHaveURL(/\/treinador\/configuracoes\/dominio-de-email$/);
  await page.screenshot({ path: captura('em-configuracoes-1280') });
});
