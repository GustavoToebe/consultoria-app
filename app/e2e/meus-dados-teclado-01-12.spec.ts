import { expect, test, type Locator, type Page } from '@playwright/test';

import type { MeusDadosResponse } from '../src/api/tipos';
import { MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { erroApi, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Meus dados com o teclado aberto (item 10 do lote aluno-telas-01-12): o rodapé "Alterações não salvas · Cancelar · Salvar"
 * não pode cobrir o campo que está sendo digitado. O teclado é emulado encolhendo a altura útil da página
 * (`setViewportSize`, como o "resizes-content"): o campo focado tem de ficar inteiro entre o topo da folha e o rodapé. Vale
 * para um campo do meio (Instagram) e para um de baixo (Complemento). Não exercita a `visualViewport` de verdade (o teclado
 * do celular que só encolhe a área visível): isso fica para o aparelho. Só dados fictícios.
 */
const MEUS_DADOS: MeusDadosResponse = {
  ...MEUS_DADOS_VAZIOS, telefone: '(45) 99999-8888', instagram: 'aluno.ficticio', tiktok: 'aluno.tt', versao: 2,
  endereco: { cep: '01310-100', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Cidade Exemplo', uf: 'SP' },
};
/** Janela de um celular comum menos o teclado. */
const COM_TECLADO = 430;

async function abrirEdicao(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 844 });
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/meus-dados': { corpo: MEUS_DADOS },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
  });
  await page.goto('/aluno/conta');
  await page.getByRole('button', { name: /^Meus dados/ }).click();
  const folha = page.getByRole('dialog', { name: 'Meus dados' });
  await folha.getByRole('button', { name: 'Editar', exact: true }).click();
  return folha;
}

/** O campo inteiro entre o fim do cabeçalho da folha e o topo do rodapé. */
async function campoAVista(page: Page, folha: Locator, campo: Locator) {
  const c = await caixaParada(campo);
  const rodape = await caixaParada(folha.locator('[data-rodape-da-folha]'));
  const titulo = await caixaParada(folha.getByRole('heading', { name: 'Meus dados', level: 2 }));
  if (!c || !rodape || !titulo) return false;
  return c.y >= titulo.y + titulo.height && c.y + c.height <= rodape.y && c.y + c.height <= (page.viewportSize()?.height ?? 0);
}

for (const largura of [360, 390]) {
  test(`teclado aberto: o campo focado fica acima do rodapé (${largura})`, async ({ page }) => {
    const folha = await abrirEdicao(page, largura);
    const instagram = folha.getByRole('textbox', { name: 'Instagram: @usuário ou link', exact: true });
    await instagram.fill('aluno.ficticio2');
    await expect(folha.getByText('Alterações não salvas')).toBeVisible();
    await instagram.focus();
    await page.setViewportSize({ width: largura, height: COM_TECLADO });
    await expect.poll(() => campoAVista(page, folha, instagram), { timeout: 5000 }).toBe(true);
    await expect(instagram).toBeFocused();

    // Um campo de baixo, focado com a janela já pequena e depois de voltar a grande.
    await page.setViewportSize({ width: largura, height: 844 });
    // A folha precisa ver a janela grande (o rodapé desce) antes de encolher de novo: se o ResizeObserver pular o quadro de
    // 844, a altura final é a mesma da última que ele viu, o `onLayout` não vem e nada rola até o campo.
    const rodape = folha.locator('[data-rodape-da-folha]');
    await expect.poll(async () => ((await rodape.boundingBox())?.y ?? 0) > COM_TECLADO).toBe(true);
    const complemento = folha.getByRole('textbox', { name: /^Complemento/ });
    await complemento.focus();
    await page.setViewportSize({ width: largura, height: COM_TECLADO });
    await expect.poll(() => campoAVista(page, folha, complemento), { timeout: 5000 }).toBe(true);
    await expect(complemento).toBeFocused();
  });
}
