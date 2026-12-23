import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, simularApi, sessao, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Google Agenda (`docs/planos/google-agenda.md`): o cartão em Configurações, a tela `/treinador/google-agenda` (conectar,
 * retorno do Google com `?code=&state=`, recusa, parou de sincronizar, desconectar) e a chave desligada. O Google nunca é
 * chamado: o endereço de consentimento é só conferido. Só dados fictícios. Capturas em `E2E_CAPTURAS`, se definida.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const COM_AGENDA = { permissoes: [...PERMISSOES_TREINADOR, 'AGENDA_LER'] };
const LIGADO = { ...COM_AGENDA, googleAgendaHabilitado: true };
const CONSENTIMENTO = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=ficticio&state=estado-ficticio';

function captura(nome: string): string {
  const arquivo = `google-agenda-${nome}.png`;
  return process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${arquivo}` : test.info().outputPath(arquivo);
}

/** Abre a tela com uma conta falsa que muda de situação como a API. */
async function abrir(page: Page, largura: number, inicial: string, caminho = '/treinador/google-agenda', extra: object = LIGADO, rotas: RespostasApi = {}) {
  let situacao = inicial;
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, extra)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agenda/google': (_pedido, route) => route.fulfill({ json: { situacao } }),
    'POST /agenda/google/autorizacao': { corpo: { url: CONSENTIMENTO } },
    'POST /agenda/google/conexao': (_pedido, route) => {
      situacao = 'CONECTADA';
      return route.fulfill({ json: { situacao } });
    },
    'DELETE /agenda/google/conexao': (_pedido, route) => {
      situacao = 'DESCONECTADA';
      return route.fulfill({ status: 204 });
    },
    ...rotas,
  });
  await page.goto(caminho);
  return api;
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });

for (const largura of [390, 1280]) {
  test.describe(`Google Agenda (${largura})`, () => {
    test('não conectada: o botão leva à tela de consentimento do Google', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, largura, 'DESCONECTADA');
      await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
      await expect(page.getByText('O nome do aluno e as observações não vão.', { exact: false })).toBeVisible();
      await page.screenshot({ path: captura(`desconectada-${largura}`) });

      const google = page.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
      await botao(page, 'Conectar ao Google').click();
      expect((await google).url()).toBe(CONSENTIMENTO);
      expect(pedidos.filter((p) => p.caminho === '/agenda/google/autorizacao')).toHaveLength(1);
      expect(errosDaPagina).toEqual([]);
    });

    test('o retorno do Google conclui uma vez, limpa o endereço e permite desconectar', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, largura, 'DESCONECTADA',
        '/treinador/google-agenda?state=estado-ficticio&code=codigo-ficticio&scope=calendar');
      await expect(page.getByText('Google Agenda conectado.', { exact: true })).toBeVisible();
      await expect(page.getByText('Conectada', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(/\/treinador\/google-agenda$/);
      const conexoes = pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/google/conexao');
      expect(conexoes.map((p) => p.corpo)).toEqual([{ codigo: 'codigo-ficticio', estado: 'estado-ficticio' }]);
      await page.screenshot({ path: captura(`conectada-${largura}`) });

      await botao(page, 'Desconectar').click();
      const dialogo = page.getByRole('alertdialog', { name: 'Desconectar o Google Agenda?' });
      await dialogo.getByRole('button', { name: 'Desconectar', exact: true }).click();
      await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
      expect(pedidos.filter((p) => p.metodo === 'DELETE' && p.caminho === '/agenda/google/conexao')).toHaveLength(1);
      expect(naoTratadas.filter((c) => c.includes('/agenda/google'))).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('recusa no Google não chama a API e avisa', async ({ page }) => {
  const { pedidos } = await abrir(page, 390, 'DESCONECTADA', '/treinador/google-agenda?error=access_denied&state=estado-ficticio');
  await expect(page.getByText('Conexão cancelada no Google.', { exact: true })).toBeVisible();
  await expect(page.getByText('Não conectada', { exact: true })).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/agenda/google/conexao')).toEqual([]);
});

test('acesso retirado no Google: a tela diz que parou e oferece conectar de novo', async ({ page }) => {
  await abrir(page, 390, 'REVOGADO');
  await expect(page.getByText('Parou de sincronizar', { exact: true })).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toBeVisible();
});

test('desconexão ainda em andamento: mostra “Desconectando”, sem botão de conectar', async ({ page }) => {
  await abrir(page, 390, 'DESCONECTANDO');
  await expect(page.getByText('Desconectando', { exact: true })).toBeVisible();
  await expect(page.getByText('O local e o link vão como foram escritos', { exact: false })).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toHaveCount(0);
  await expect(botao(page, 'Desconectar')).toHaveCount(0);
  await page.screenshot({ path: captura('desconectando-390') });
});

test('em Configurações o cartão abre ao lado', async ({ page }) => {
  await abrir(page, 1280, 'DESCONECTADA', '/treinador/configuracoes/google-agenda');
  await expect(page.getByRole('link', { name: /Google Agenda/ }).first()).toBeVisible();
  await expect(botao(page, 'Conectar ao Google')).toBeVisible();
});

test('chave desligada: nem cartão nem tela', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, 'DESCONECTADA', '/treinador/google-agenda', COM_AGENDA);
  await expect(page).not.toHaveURL(/google-agenda/);
  await page.goto('/treinador/configuracoes');
  await expect(page.getByRole('link', { name: /Meus dados/ }).first()).toBeVisible();
  await expect(page.getByText('Google Agenda')).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.startsWith('/agenda/google'))).toEqual([]);
});
