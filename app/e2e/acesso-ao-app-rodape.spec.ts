import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';

/**
 * Rodapé do cartão "Acesso ao app" (11/12, `docs/planos/acesso-ao-app-rodape-11-12.md`): numa linha, a dica sem telefone com o
 * link "cadastrar telefone" à esquerda e os dois botões à direita, na mesma altura; estreito, a dica em cima e os botões lado a
 * lado embaixo, na largura. "Copiada ✓" sem mudar a largura, as ações das linhas na mesma coluna e o horário do último login na
 * fonte do texto. A mensagem copiada nunca é lida nem escrita aqui. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const TELEFONE = '(45) 99999-8888';
const LIBERADO: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, ativo: true, temAcesso: true, conviteExpiraEm: null,
  versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, temSenhaDefinida: true,
  ultimoAcesso: { tipo: 'LOGIN', em: '2026-10-18T21:38:00Z' },
};
const DICA = 'Sem telefone cadastrado: copie a mensagem ou cadastrar telefone.';
const MOTIVO = 'Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar a mensagem.';

async function abrir(page: Page, aluno: AlunoDetalhe, largura: number, tema?: 'ESCURO' | 'AREIA') {
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  await page.setViewportSize({ width: largura, height: 1000 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /responsaveis': { corpo: [] },
    'GET /questionarios/opcoes': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: aluno },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  const acesso = page.getByLabel('Acesso ao app', { exact: true });
  const whatsapp = acesso.getByRole('button', { name: 'Enviar acesso no WhatsApp' });
  const copiar = acesso.getByRole('button', { name: 'Copiar mensagem de acesso' });
  await expect(whatsapp).toBeVisible();
  // As colunas da ficha assentam depois dos dados e o cartão muda de lugar: medir só depois disso.
  await expect(page.locator('[data-assentando]')).toHaveCount(0);
  return { ...api, acesso, whatsapp, copiar };
}

const caixa = async (l: Locator) => (await l.boundingBox())!;
/** O desenho de um botão pequeno ou ícone compacto (32 px) dentro do alvo de 44: o primeiro filho com borda. */
const desenho = (l: Locator) => l.evaluate((e) => {
  const comBorda = [e, ...Array.from(e.querySelectorAll('*'))].find((n) => parseFloat(getComputedStyle(n).borderTopWidth) > 0)!;
  const r = comBorda.getBoundingClientRect();
  return { direita: Math.round(r.right), altura: Math.round(r.height) };
});

for (const largura of [390, 1280]) {
  test(`${largura}px: sem telefone, a dica com o link fica acima dos botões; WhatsApp desabilitado e "Copiada ✓" sem mudar a largura`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-write']);
    const { acesso, whatsapp, copiar, errosDaPagina } = await abrir(page, LIBERADO, largura);
    const dica = acesso.getByText(DICA, { exact: true });
    await expect(dica).toBeVisible();
    await expect(acesso.getByRole('link', { name: 'cadastrar telefone', exact: true })).toBeVisible();
    await expect(whatsapp).toBeDisabled();
    await expect(whatsapp).toHaveAttribute('title', MOTIVO);
    // O motivo antigo, escrito embaixo do botão, saiu (a dica à esquerda ou em cima diz o mesmo).
    await expect(acesso.getByText('Cadastre o telefone do aluno para abrir o WhatsApp.', { exact: false })).toHaveCount(0);

    // Estreito (cartão do celular e da coluna da ficha em 1280): duas linhas, a dica em cima e os botões lado a lado embaixo,
    // na mesma altura e ocupando a largura da dica.
    const [d, c, w] = await Promise.all([dica, copiar, whatsapp].map(caixa));
    expect(c.y).toBeGreaterThanOrEqual(d.y + d.height);
    expect(Math.abs(c.y - w.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.height - w.height)).toBeLessThanOrEqual(1);
    expect(c.height).toBeGreaterThanOrEqual(44);
    expect(c.x + c.width).toBeLessThanOrEqual(w.x);
    expect(Math.abs(c.x - d.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(w.x + w.width - (d.x + d.width))).toBeLessThanOrEqual(2);

    await acesso.screenshot({ path: test.info().outputPath(`sem-telefone-${largura}.png`) });
    await copiar.click();
    await expect(copiar).toContainText('Copiada ✓');
    await acesso.screenshot({ path: test.info().outputPath(`copiada-${largura}.png`) });
    const depois = await caixa(copiar);
    expect(Math.abs(depois.width - c.width)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(depois.height - c.height)).toBeLessThanOrEqual(0.5);
    await expect(copiar).toContainText('Copiar mensagem', { timeout: 4000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: "cadastrar telefone" abre a aba Ficha do aluno editando, com o foco no telefone`, async ({ page }) => {
    const { acesso, errosDaPagina } = await abrir(page, LIBERADO, largura);
    await acesso.getByRole('link', { name: 'cadastrar telefone', exact: true }).click();
    const telefone = page.getByRole('textbox', { name: 'Telefone (opcional)' });
    await expect(telefone).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Ficha do aluno', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page).not.toHaveURL(/campo=|editar=/);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: com telefone, sem dica; o WhatsApp abre como antes; ações das linhas na mesma coluna; horário sem mono`, async ({ page, context }) => {
    // O wa.me responde vazio: só o endereço importa, sem depender da rede.
    await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
    const { acesso, whatsapp, copiar, errosDaPagina } = await abrir(page, { ...LIBERADO, telefone: TELEFONE }, largura);
    await expect(acesso.getByText('Sem telefone cadastrado', { exact: false })).toHaveCount(0);
    await expect(whatsapp).toBeEnabled();
    await expect(whatsapp).not.toHaveAttribute('title');
    await acesso.screenshot({ path: test.info().outputPath(`com-telefone-${largura}.png`) });
    const [c, w] = await Promise.all([copiar, whatsapp].map(caixa));
    expect(Math.abs(c.y - w.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(c.height - w.height)).toBeLessThanOrEqual(1);
    const [popup] = await Promise.all([page.waitForEvent('popup'), whatsapp.click()]);
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.origin + url.pathname).toBe('https://wa.me/5545999998888');
    await popup.close();

    // As ações das linhas: a borda direita do desenho na mesma coluna e a mesma altura.
    const acoes = await Promise.all(['Alterar e-mail de acesso', 'Copiar e-mail de acesso', 'Definir nova senha']
      .map((n) => desenho(acesso.getByRole('button', { name: n, exact: true }))));
    expect(acoes[1].direita).toBe(acoes[2].direita);
    for (const a of acoes) expect(a.altura).toBe(32);

    // "Último login": a hora na fonte do texto (Geist) com algarismos tabulares, nunca no Geist Mono.
    const hora = acesso.getByText('Ontem, 18:38', { exact: true });
    const estilo = await hora.evaluate((e) => {
      const nos = [e, ...Array.from(e.querySelectorAll('*'))];
      return { familias: nos.map((n) => getComputedStyle(n).fontFamily), tabular: getComputedStyle(e).fontVariantNumeric };
    });
    expect(estilo.familias.some((f) => /mono/i.test(f))).toBe(false);
    expect(estilo.tabular).toContain('tabular-nums');
    expect(errosDaPagina).toEqual([]);
  });
}

// Cartão largo (3440, coluna da direita das três): numa linha só, a dica à esquerda e os botões encostados à direita.
test('3440px: numa linha, a dica à esquerda e os dois botões à direita, na mesma altura; tooltip e "Copiada ✓" sem mudar a largura', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-write']);
  const { acesso, whatsapp, copiar, errosDaPagina } = await abrir(page, LIBERADO, 3440);
  const dica = acesso.getByText(DICA, { exact: true });
  // O arranjo de uma linha vem da largura medida do rodapé (onLayout), um quadro depois do primeiro desenho: espera assentar.
  await expect.poll(async () => (await caixa(copiar)).x - ((await caixa(dica)).x + (await caixa(dica)).width)).toBeGreaterThanOrEqual(0);
  const [d, c, w, cartao] = await Promise.all([dica, copiar, whatsapp, acesso].map(caixa));
  expect(Math.abs(c.y - w.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.height - w.height)).toBeLessThanOrEqual(1);
  expect(d.x + d.width).toBeLessThanOrEqual(c.x);
  expect(c.x + c.width).toBeLessThanOrEqual(w.x);
  // Centrados na vertical: o meio da dica no meio dos botões.
  expect(Math.abs(d.y + d.height / 2 - (c.y + c.height / 2))).toBeLessThanOrEqual(2);
  const direitaDoCartao = cartao.x + cartao.width;
  expect(direitaDoCartao - (w.x + w.width)).toBeLessThanOrEqual(32);
  // A dica do botão desabilitado: o `title` (o tooltip do navegador, que o `overflow` do cartão não corta).
  await expect(whatsapp).toHaveAttribute('title', MOTIVO);
  await acesso.screenshot({ path: test.info().outputPath('uma-linha-3440.png') });

  await copiar.click();
  await expect(copiar).toContainText('Copiada ✓');
  const depois = await caixa(copiar);
  expect(Math.abs(depois.width - c.width)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(depois.height - c.height)).toBeLessThanOrEqual(0.5);
  expect(Math.abs(depois.x - c.x)).toBeLessThanOrEqual(0.5);
  expect(errosDaPagina).toEqual([]);
});

test('1920px: com telefone, os dois botões numa linha e encostados à direita, sem dica', async ({ page }) => {
  const { acesso, whatsapp, copiar, errosDaPagina } = await abrir(page, { ...LIBERADO, telefone: TELEFONE }, 1920);
  // O arranjo de uma linha vem da largura medida do rodapé (onLayout), um quadro depois do primeiro desenho: espera assentar.
  await expect.poll(async () => (await caixa(copiar)).x - (await caixa(acesso)).x).toBeGreaterThan(64);
  const [c, w, cartao] = await Promise.all([copiar, whatsapp, acesso].map(caixa));
  expect(Math.abs(c.y - w.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(c.height - w.height)).toBeLessThanOrEqual(1);
  expect(c.x + c.width).toBeLessThanOrEqual(w.x);
  expect(cartao.x + cartao.width - (w.x + w.width)).toBeLessThanOrEqual(32);
  // Largos, não esticados: sobra espaço à esquerda.
  expect(c.x - cartao.x).toBeGreaterThan(64);
  await acesso.screenshot({ path: test.info().outputPath('com-telefone-1920.png') });
  expect(errosDaPagina).toEqual([]);
});

// Temas escuro e areia: só tokens; capturas da linha única (3440) e das duas linhas (1280) para conferir a dica, o link e os botões.
for (const tema of ['ESCURO', 'AREIA'] as const) {
  for (const largura of [3440, 1280]) {
    test(`tema ${tema.toLowerCase()}, ${largura}px: rodapé sem telefone (captura)`, async ({ page }) => {
      const { acesso, errosDaPagina } = await abrir(page, LIBERADO, largura, tema);
      await expect(acesso.getByText(DICA, { exact: true })).toBeVisible();
      await acesso.screenshot({ path: test.info().outputPath(`${tema.toLowerCase()}-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  }
}

/** Linha "App" (28/12): o que a API afirma sobre o app do aluno e a mensagem pronta para sair do Android antigo. */
for (const largura of [390, 1280]) {
  test(`${largura}px: linha "App" com o Android antigo e a mensagem no WhatsApp`, async ({ page }) => {
    const { acesso, errosDaPagina } = await abrir(page, { ...LIBERADO, telefone: TELEFONE, appDoAluno: { situacao: 'DESATUALIZADO', desde: '2026-10-12T15:00:00Z' } }, largura);
    await expect(acesso.getByText('Desatualizado desde 12/10', { exact: true })).toBeVisible();
    await expect(acesso.getByRole('button', { name: 'Enviar no WhatsApp a mensagem para trocar de app' })).toBeEnabled();
    await acesso.screenshot({ path: test.info().outputPath(`app-desatualizado-${largura}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}
