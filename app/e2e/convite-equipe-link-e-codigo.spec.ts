import { expect, test } from '@playwright/test';

import type { ConviteEquipe } from '../src/api/equipeTipos';
import type { LoginResponse } from '../src/api/tipos';
import { erroApi, json, MARCA, sessao, simularApi, TREINADOR } from './api-falsa';
import { MEMBROS, prepararEquipe } from './equipe-dados';

/*
 * Convite de equipe com link compartilhável e código no e-mail (10/12): quem convida volta a copiar e compartilhar o link, e o
 * aceite pede o código de 6 dígitos que vai ao e-mail convidado ("Enviar código", contagem do reenvio, código errado no campo).
 * Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CODIGO = 'c'.repeat(43);
const LINK = `https://overtraining.app/convite-equipe#${CODIGO}`;

for (const largura of [390, 1280]) {
  test.describe(`convite de equipe: link e código (${largura}px)`, () => {
    test('a folha do convite criado mostra o link para copiar e compartilhar', async ({ page, context }, testInfo) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const convite: ConviteEquipe = { codigo: CODIGO, link: LINK, expiraEm: '2026-10-26T15:00:00Z', emailEnviado: true };
      const { errosDaPagina } = await prepararEquipe(page, largura, 900, MEMBROS, 'CLARO');
      await page.route('**/usuarios/convites', (route) => (route.request().method() === 'POST' ? json(route, convite) : route.fallback()));
      await page.goto('/treinador/equipe?aba=membros');

      await page.getByRole('button', { name: 'Convidar membro' }).first().click();
      const folha = page.getByRole('dialog', { name: 'Convidar membro' });
      await folha.getByLabel('Nome do membro').fill('Eva Amostra');
      await folha.getByLabel('E-mail do membro').fill('eva@exemplo.test');
      await folha.getByRole('button', { name: 'Enviar convite' }).click();

      const criado = page.getByRole('dialog', { name: 'Convite criado' });
      await expect(criado.getByText(/O e-mail do convite já foi enviado para eva@exemplo.test/)).toBeVisible();
      await expect(criado.getByText(/confirma o e-mail com um código de 6 dígitos/)).toBeVisible();
      await expect(criado.getByText(LINK)).toBeVisible();
      await expect(criado.getByRole('button', { name: 'Compartilhar convite' })).toBeVisible();
      await criado.getByRole('button', { name: 'Copiar link do convite' }).click();
      await expect(page.getByText('Copiado.')).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);
      await page.screenshot({ path: testInfo.outputPath(`convite-criado-${largura}.png`), fullPage: true });
      expect(errosDaPagina).toEqual([]);
    });

    test('o aceite pede o código do e-mail: enviar, contar o reenvio, código errado no campo e entrar', async ({ page }, testInfo) => {
      let aceites = 0;
      const login: LoginResponse = { accessToken: 'token-falso', expiresIn: 900, usuario: TREINADOR, marca: MARCA };
      const { pedidos, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR)),
        // Abre anônimo (refresh recusado); a sessão chega na resposta do aceite.
        'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
        'POST /publico/convites-equipe/consultar': { corpo: { consultoria: MARCA, papel: 'Assistente', emailMascarado: 'e***@exemplo.test', exigeCodigo: true } },
        'POST /publico/convites-equipe/enviar-codigo': { status: 202, corpo: { aceito: true } },
        'POST /publico/convites-equipe/aceitar': (_pedido, route) => {
          aceites += 1;
          if (aceites === 1) {
            const e = erroApi(400, 'Código inválido ou expirado.', 'CODIGO_INVALIDO');
            return json(route, e.corpo, e.status);
          }
          return json(route, login);
        },
      });
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`/convite-equipe#${CODIGO}`);
      await expect(page.getByText(`Entre na equipe de ${MARCA.nome} como Assistente. Confirme o seu e-mail e crie sua senha.`)).toBeVisible();
      await expect(page.getByText('Para confirmar que o e-mail é seu, enviamos um código de 6 dígitos para e***@exemplo.test.')).toBeVisible();

      // Sem pedir o código, o aceite não sai.
      const senha = page.getByLabel('Crie uma senha', { exact: true });
      const confirmacao = page.getByLabel('Confirmar senha', { exact: true });
      const criar = page.getByRole('button', { name: 'Criar meu acesso à equipe', exact: true });
      await senha.fill('senha-ficticia-1');
      await confirmacao.fill('senha-ficticia-1');
      await criar.click();
      await expect(page.getByText('Toque em Enviar código e digite os 6 dígitos que chegarem no e-mail.')).toBeVisible();
      expect(aceites).toBe(0);

      await page.getByRole('button', { name: 'Enviar código', exact: true }).click();
      const campo = page.getByLabel('Código de 6 dígitos', { exact: true });
      await expect(campo).toBeFocused();
      await expect(page.getByText('Enviamos um código de 6 dígitos para e***@exemplo.test. Ele vale por 10 minutos.')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Pedir outro código em \d+ s$/ })).toBeDisabled();
      expect(pedidos.find((p) => p.caminho === '/publico/convites-equipe/enviar-codigo')?.corpo).toEqual({ codigo: CODIGO });

      await campo.fill('123 455');
      await criar.click();
      await expect(campo).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByText('Código inválido ou expirado. Confira o código ou peça outro.')).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`aceite-codigo-errado-${largura}.png`), fullPage: true });

      await campo.fill('123456');
      await criar.click();
      await expect(page).toHaveURL(/\/treinador$/);
      const corpos = pedidos.filter((p) => p.caminho === '/publico/convites-equipe/aceitar').map((p) => p.corpo);
      expect(corpos).toEqual([
        { codigo: CODIGO, senha: 'senha-ficticia-1', codigoEmail: '123455' },
        { codigo: CODIGO, senha: 'senha-ficticia-1', codigoEmail: '123456' },
      ]);
      expect(errosDaPagina).toEqual([]);
    });

    test('o convite da Central não pede código', async ({ page }) => {
      const consulta = { corpo: { consultoria: MARCA, papel: 'Administrador', emailMascarado: 'a***@exemplo.test', exigeCodigo: false } };
      const { errosDaPagina } = await simularApi(page, { 'POST /publico/convites-equipe/consultar': consulta });
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`/convite-equipe#${CODIGO}`);
      await expect(page.getByText(`Entre na equipe de ${MARCA.nome} como Administrador. Confirme o seu e-mail e crie sua senha.`)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Enviar código' })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('teto do dia no envio do código avisa para tentar amanhã, sem contagem', async ({ page }) => {
      const { errosDaPagina } = await simularApi(page, {
        'POST /publico/convites-equipe/consultar': { corpo: { consultoria: MARCA, papel: 'Assistente', emailMascarado: 'e***@exemplo.test', exigeCodigo: true } },
        'POST /publico/convites-equipe/enviar-codigo': erroApi(429, 'Muitas tentativas hoje. Tente amanhã ou peça um novo convite.', 'CODIGO_LIMITE_DIARIO'),
      });
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`/convite-equipe#${CODIGO}`);
      await page.getByRole('button', { name: 'Enviar código', exact: true }).click();
      await expect(page.getByText('Muitas tentativas hoje. Tente amanhã ou peça um novo convite.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /Pedir outro código em/ })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('envio do código fora do ar avisa sem travar a tela', async ({ page }) => {
      const indisponivel = erroApi(503, 'O envio do código por e-mail não está disponível agora.', 'CODIGO_INDISPONIVEL');
      const { errosDaPagina } = await simularApi(page, {
        'POST /publico/convites-equipe/consultar': erroApi(404, 'Convite inválido ou expirado.'),
        'POST /publico/convites-equipe/enviar-codigo': indisponivel,
      });
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto(`/convite-equipe#${CODIGO}`);
      await page.getByRole('button', { name: 'Enviar código', exact: true }).click();
      await expect(page.getByText('O envio do código por e-mail não está disponível agora. Tente de novo mais tarde.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Enviar código', exact: true })).toBeEnabled();
      expect(errosDaPagina).toEqual([]);
    });
  });
}
