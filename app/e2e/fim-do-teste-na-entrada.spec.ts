import { expect, test, type Page } from '@playwright/test';

import { ALUNO, erroApi, json, MARCA, sessao, simularApi, type RespostasApi } from './api-falsa';
import { configuracaoComCodigo } from './otp-falso';

/**
 * O teste da consultoria acabou e quem entra não é quem assina (PR 4 de `docs/planos/teste-gratis-avisos-e-fim.md`): a equipe lê
 * "O teste desta consultoria acabou"; o aluno, "Seu acesso está pausado", sem nenhuma palavra de teste, plano ou dinheiro, e com
 * "Falar com o treinador" só quando o servidor manda o WhatsApp. Só dados fictícios.
 */

const PASTA = process.env.CAPTURAS_FIM_DO_TESTE ?? 'test-results-e2e-fim-do-teste';
const LARGURAS = [390, 1366] as const;
const TEMAS = ['light', 'dark'] as const;
const DO_ALUNO = 'O acesso do seu treinador está suspenso. Fale com ele.';
const DA_EQUIPE = 'O período de teste desta consultoria terminou. Fale com o administrador da consultoria.';
const TITULO_DO_ALUNO = 'Seu acesso está pausado';
const TITULO_DA_EQUIPE = 'O teste desta consultoria acabou';
const PROIBIDAS = /teste|plano|pagar|pagamento|cobran|assin|fatura|mensalidade|regulariz|vencid|preço|valor|R\$/i;
const NOME_ENORME = 'Consultoria Fictícia de Treinamento Personalizado e Acompanhamento Nutricional Integrado do Oeste';

const bloqueioDaEquipe = erroApi(403, DA_EQUIPE, 'ACESSO_BLOQUEADO', [{ field: 'TESTE_ENCERRADO', message: DA_EQUIPE }]);
const bloqueioDoAluno = (whatsapp?: string) => erroApi(403, DO_ALUNO, 'ACESSO_BLOQUEADO', [
  { field: 'TESTE_ENCERRADO', message: DO_ALUNO }, { field: 'PAPEL', message: 'ALUNO' },
  ...(whatsapp ? [{ field: 'WHATSAPP_DO_TREINADOR', message: whatsapp }] : []),
]);

const titulo = (page: Page, nome: string) => page.getByRole('heading', { level: 1, name: nome, exact: true });
const falar = (page: Page) => page.getByRole('button', { name: 'Falar com o treinador pelo WhatsApp' });
const outraConta = (page: Page) => page.getByRole('button', { name: 'Entrar com outra conta' });

async function entrarComSenha(page: Page, caminho: '/aluno/entrar' | '/treinador/entrar', respostas: RespostasApi) {
  const api = await simularApi(page, respostas);
  await page.goto(caminho);
  await page.getByLabel('E-mail', { exact: true }).fill('pessoa@exemplo.test');
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  return api;
}

/** Cabe na largura, cada ação tem 44 px e, na do aluno, nada de dinheiro no que se lê. */
async function conferir(page: Page, captura: string, aluno: boolean) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const botao of await page.getByRole('button').all()) expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (aluno) await expect(page.locator('body')).not.toContainText(PROIBIDAS);
  await page.screenshot({ path: `${PASTA}/item28-${captura}.png`, fullPage: true });
}

for (const largura of LARGURAS) {
  for (const tema of TEMAS) {
    test.describe(`${largura} px, ${tema === 'light' ? 'claro' : 'escuro'}`, () => {
      const nome = (tela: string) => `${tela}-${largura}-${tema === 'light' ? 'CLARO' : 'ESCURO'}`;
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: largura, height: 900 });
        await page.emulateMedia({ colorScheme: tema });
      });

      test('equipe: o teste acabou, nada foi apagado e fala com o administrador', async ({ page }) => {
        const api = await entrarComSenha(page, '/treinador/entrar', { 'POST /auth/login': bloqueioDaEquipe });
        await expect(titulo(page, TITULO_DA_EQUIPE)).toBeVisible();
        await expect(page.getByText('Para voltar a usar, fale com o administrador da consultoria.')).toBeVisible();
        await expect(page.getByText('Nada foi apagado: alunos, treinos e dietas estão guardados.')).toBeVisible();
        await expect(falar(page)).toHaveCount(0);
        await conferir(page, nome('equipe'), false);
        await outraConta(page).click();
        await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
        expect(api.errosDaPagina).toEqual([]);
      });

      test('aluno com o número: fala com o treinador, sem palavra de dinheiro', async ({ page }) => {
        await page.addInitScript(() => {
          window.open = ((url?: string | URL) => { document.documentElement.dataset.aberto = String(url); return null; }) as typeof window.open;
        });
        const api = await entrarComSenha(page, '/aluno/entrar', { 'POST /auth/login': bloqueioDoAluno('45999998888') });
        await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
        await expect(page.getByText('O treino que o seu treinador montou está guardado.')).toBeVisible();
        await conferir(page, nome('aluno-com-numero'), true);
        await falar(page).click();
        const aberto = new URL(await page.locator('html').getAttribute('data-aberto') ?? '');
        expect(aberto.origin + aberto.pathname).toBe('https://wa.me/5545999998888');
        expect(aberto.searchParams.get('text')).toBe('Oi! Meu acesso ao app está pausado. Pode me ajudar?');
        await outraConta(page).click();
        await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible();
        expect(api.errosDaPagina).toEqual([]);
      });

      test('aluno sem o número: sem o botão do treinador', async ({ page }) => {
        const api = await entrarComSenha(page, '/aluno/entrar', { 'POST /auth/login': bloqueioDoAluno() });
        await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
        await expect(falar(page)).toHaveCount(0);
        await expect(outraConta(page)).toBeVisible();
        await conferir(page, nome('aluno-sem-numero'), true);
        expect(api.errosDaPagina).toEqual([]);
      });

      test('convite do aluno com nome enorme da consultoria: cabe na tela', async ({ page }) => {
        const api = await simularApi(page, {
          'POST /publico/convites/consultar': { corpo: { consultoria: { ...MARCA, nome: NOME_ENORME }, primeiroNomeAluno: 'Fictício' } },
          'POST /publico/convites/aceitar': bloqueioDoAluno('45999998888'),
        });
        await page.goto('/convite#codigo=CODIGO-FICTICIO');
        await page.getByLabel('Seu e-mail', { exact: true }).fill('pessoa@exemplo.test');
        await page.getByLabel('Crie uma senha', { exact: true }).fill('senha-ficticia-1');
        await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-ficticia-1');
        await page.getByRole('button', { name: 'Criar meu acesso', exact: true }).click();
        await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
        await expect(falar(page)).toBeVisible();
        await conferir(page, nome('convite-nome-enorme'), true);
        expect(api.errosDaPagina).toEqual([]);
      });
    });
  }
}

test('aluno pelo código do e-mail: o botão carrega até a resposta e a tela recebe o foco no título', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  let responder = () => {};
  const espera = new Promise<void>((ok) => { responder = ok; });
  await simularApi(page, {
    ...configuracaoComCodigo(),
    'POST /auth/otp/solicitar': (_p, route) => json(route, { aceito: true }, 202),
    'POST /auth/otp/verificar': async (_p, route) => { await espera; await json(route, bloqueioDoAluno('45999998888').corpo, 403); },
  });
  await page.goto('/aluno/entrar');
  await page.getByLabel('E-mail', { exact: true }).fill('pessoa@exemplo.test');
  await page.getByRole('button', { name: 'Enviar código' }).click();
  await page.getByLabel('Código de 6 dígitos').fill('123456');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeDisabled();
  await page.screenshot({ path: `${PASTA}/item28-carregando-390.png` });
  responder();
  await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
  await expect(page.locator(':focus').getByRole('heading', { level: 1 })).toHaveText(TITULO_DO_ALUNO);
  // Do título, o teclado segue para as ações, na ordem da tela.
  await page.keyboard.press('Tab');
  await expect(falar(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(outraConta(page)).toBeFocused();
});

test('aluno que usa a entrada do treinador vê a tela do aluno', async ({ page }) => {
  await entrarComSenha(page, '/treinador/entrar', { 'POST /auth/login': bloqueioDoAluno('45999998888') });
  await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
  await expect(falar(page)).toBeVisible();
});

test('aluno com a sessão aberta: a renovação recusada leva à tela sem o número, também depois de recarregar', async ({ page }) => {
  await simularApi(page, { ...(await sessao(page, ALUNO)), 'POST /auth/refresh': bloqueioDoAluno() });
  await page.goto('/aluno');
  for (let vez = 0; vez < 2; vez++) {
    await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
    await expect(page).toHaveURL(/\/aluno\/entrar/);
    await expect(falar(page)).toHaveCount(0);
    await page.reload();
  }
});

test('convite aceito com outra sessão aberta no navegador: a tela aparece, sem pular para o início', async ({ page }) => {
  await simularApi(page, {
    ...(await sessao(page, ALUNO)),
    'POST /publico/convites-equipe/consultar': { corpo: { consultoria: MARCA, papel: 'Assistente', emailMascarado: null, exigeCodigo: false } },
    'POST /publico/convites-equipe/aceitar': bloqueioDaEquipe,
  });
  await page.goto(`/convite-equipe#${'a'.repeat(43)}`);
  await page.getByLabel('Crie uma senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByRole('button', { name: 'Criar meu acesso à equipe' }).click();
  await expect(titulo(page, TITULO_DA_EQUIPE)).toBeVisible();
  await expect(page).toHaveURL(/convite-equipe/);
});

test('convite da equipe com o teste encerrado: a tela da equipe, e "outra conta" leva à entrada do treinador', async ({ page }) => {
  await simularApi(page, {
    'POST /publico/convites-equipe/consultar': { corpo: { consultoria: MARCA, papel: 'Assistente', emailMascarado: null, exigeCodigo: false } },
    'POST /publico/convites-equipe/aceitar': bloqueioDaEquipe,
  });
  await page.goto(`/convite-equipe#${'a'.repeat(43)}`);
  await page.getByLabel('Crie uma senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByLabel('Confirmar senha', { exact: true }).fill('senha-ficticia-1');
  await page.getByRole('button', { name: 'Criar meu acesso à equipe' }).click();
  await expect(titulo(page, TITULO_DA_EQUIPE)).toBeVisible();
  await outraConta(page).click();
  await expect(page).toHaveURL(/\/treinador\/entrar/);
});

test('bloqueio por outro motivo continua em "Acesso suspenso", com a mensagem do servidor', async ({ page }) => {
  await entrarComSenha(page, '/aluno/entrar', { 'POST /auth/login': erroApi(403, DO_ALUNO, 'ACESSO_BLOQUEADO') });
  await expect(titulo(page, 'Acesso suspenso')).toBeVisible();
  await expect(page.getByText(DO_ALUNO)).toBeVisible();
});

for (const [festa, dia] of [['natal', '2026-12-20'], ['ano-novo', '2027-01-02']] as const) {
  test(`sem enfeites de ${festa}: a entrada tem, a tela do fim não`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${dia}T12:00:00-03:00`));
    await simularApi(page, { 'POST /auth/login': bloqueioDoAluno('45999998888') });
    await page.goto('/aluno/entrar');
    await expect(page.getByTestId(`enfeites-${festa}`)).toBeVisible();
    await expect(page.getByTestId('chapeu-da-festa')).toBeVisible();
    await page.getByLabel('E-mail', { exact: true }).fill('pessoa@exemplo.test');
    await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia-1');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(titulo(page, TITULO_DO_ALUNO)).toBeVisible();
    await expect(page.getByTestId(`enfeites-${festa}`)).toHaveCount(0);
    await expect(page.getByTestId('chapeu-da-festa')).toHaveCount(0);
  });
}
