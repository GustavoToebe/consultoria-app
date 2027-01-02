import { expect, test, type Page } from '@playwright/test';

import { abrir, APARENCIA, botao, campo, capturar, EDITOR, enviar, OVER, painel, PERMISSOES, RESPOSTA, type Opcoes } from './agente-treinador.dados';
import { erroApi, json, TREINADOR } from './api-falsa';
import { ALUNO_ID } from './editor-inspetor.dados';

/**
 * A tela inicial do chat do Over (grupos, pedidos prontos e a busca do aluno), o "Como usar" dentro dele, a faixa da primeira
 * vez e o nome igual para todos. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const TUDO = [...new Set([...PERMISSOES, 'ALUNO_LER', 'TREINO_LER', 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER', 'MARCA_ALTERAR'])];
const GRUPOS = ['Treino', 'Dieta', 'Mudar o treino', 'Mudar a dieta', 'Biblioteca', 'Dúvidas do app'];
const OUTRO = { id: 'a0000000-0000-4000-8000-0000000000b2', nome: 'Aluno Fictício Dois' };
const ALUNOS = { corpo: { itens: [{ id: ALUNO_ID, nome: 'Aluna Fictícia' }, OUTRO], total: 2, pagina: 0, tamanho: 30 } };
const abrirTudo = (page: Page, o: Partial<Opcoes> & { largura: number }) =>
  abrir(page, { permissoes: TUDO, caminho: '/treinador', ...o, rotas: { 'GET /alunos': (_p, r) => json(r, ALUNOS.corpo), ...o.rotas } });
const faixa = (page: Page) => page.getByTestId('primeira-vez-no-over');
const guia = (page: Page) => page.getByTestId('guia-do-over');
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const caixa = async (page: Page, largura: number) => (await painel(page, largura).boundingBox())!;

for (const largura of [390, 1280]) {
  test.describe(`Chat do Over em ${largura} px`, () => {
    test('sem aluno: o grupo mostra os pedidos, a busca escolhe o aluno e só então a frase inteira vai ao campo', async ({ page }) => {
      const api = await abrirTudo(page, { largura });
      await botao(page).click();
      const p = painel(page, largura);
      await expect(p.getByRole('group', { name: 'O que dá para pedir' }).getByRole('button')).toHaveCount(6);
      for (const frase of ['Nada grava sem você aplicar', 'Responde só o que o seu perfil pode ver', 'Quem envia o pedido é você']) await expect(p.getByText(frase, { exact: true })).toBeVisible();
      await capturar(page, `grupos-${largura}`);

      // O que é da biblioteca não pergunta de quem é.
      await p.getByRole('button', { name: /^Biblioteca/ }).click();
      const pedidos = p.getByRole('list', { name: /^Pedidos prontos/ });
      await expect(pedidos.getByRole('button')).toHaveCount(2);
      await capturar(page, `grupo-aberto-${largura}`);
      await pedidos.getByRole('button', { name: /^Procurar um exercício/ }).click();
      await expect(campo(page)).toHaveValue('Quais exercícios da biblioteca têm remada no nome?');

      await p.getByRole('button', { name: 'Voltar', exact: true }).click();
      await p.getByRole('button', { name: /^Treino/ }).click();
      await pedidos.getByRole('button', { name: /^Resumir o treino/ }).click();
      await expect(p.getByRole('heading', { name: 'Para qual aluno?' })).toBeVisible();
      await expect(p.getByRole('button', { name: OUTRO.nome })).toBeVisible();
      await capturar(page, `busca-${largura}`);
      await p.getByRole('textbox', { name: 'Buscar aluno' }).fill('Dois');
      await expect.poll(() => api.pedidos.some((x) => x.caminho === '/alunos' && x.busca.get('busca') === 'Dois')).toBe(true);
      await p.getByRole('button', { name: OUTRO.nome }).click();
      await expect(campo(page)).toHaveValue(`Resuma o treino de ${OUTRO.nome}`);
      await expect(p.getByText(`Contexto: ${OUTRO.nome}`)).toBeVisible();
      // Quem envia é a pessoa: até aqui nada saiu.
      expect(api.pedidos.filter((x) => x.metodo === 'POST' && x.caminho.startsWith('/agente'))).toEqual([]);
      await enviar(page).click();
      await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
      expect(api.pedidos.find((x) => x.metodo === 'POST' && x.caminho === '/agente/conversas')?.corpo).toEqual({ alunoId: OUTRO.id });
      expect(api.pedidos.find((x) => x.caminho.endsWith('/mensagens'))?.corpo).toEqual({ texto: `Resuma o treino de ${OUTRO.nome}`, pedidoId: expect.any(String) });
      expect(api.errosDaPagina).toEqual([]);
    });

    test('no editor do treino, o grupo do treino vem primeiro e as frases já têm o nome; o Voltar e o Esc andam uma parte por vez', async ({ page }) => {
      await abrirTudo(page, { largura, caminho: EDITOR });
      await botao(page).click();
      const p = painel(page, largura);
      const grupos = p.getByRole('group', { name: 'O que dá para pedir' }).getByRole('button');
      await expect(grupos.first()).toHaveAccessibleName(/^Treino/);
      await grupos.first().click();
      await p.getByRole('button', { name: /^Revisar o rascunho/ }).click();
      await expect(campo(page)).toHaveValue('Revise o rascunho do treino de Aluna Fictícia e aponte o que falta ou se repete');
      await p.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(grupos).toHaveCount(6);
      await grupos.last().click();
      await expect(p.getByRole('button', { name: 'Voltar', exact: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(grupos).toHaveCount(6);
      await expect(grupos.last()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(campo(page)).toHaveCount(0);
    });

    test('Como usar: abre no lugar da conversa, na mesma janela, e volta com a conversa e o texto', async ({ page }) => {
      const api = await abrirTudo(page, { largura, caminho: EDITOR });
      await botao(page).click();
      const p = painel(page, largura);
      await campo(page).fill('Troque o supino');
      await enviar(page).click();
      await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
      await campo(page).fill('Escrevi e ainda não enviei');
      const antes = await caixa(page, largura);
      await p.getByRole('button', { name: 'Como usar', exact: true }).click();
      await expect(guia(page)).toBeVisible();
      expect(await caixa(page, largura)).toEqual(antes);
      await expect(p.getByRole('button', { name: 'Voltar', exact: true })).toBeFocused();
      // Só os botões que existem nesta largura.
      await expect(guia(page).getByText('Expandir', { exact: true })).toHaveCount(largura >= 768 ? 1 : 0);
      await expect(guia(page).getByText('Minimizar', { exact: true })).toHaveCount(largura >= 768 ? 1 : 0);
      await expect(guia(page).getByText('Não fala com o aluno')).toBeAttached();
      await capturar(page, `guia-${largura}`);
      // Esc sai do guia; a conversa continua aberta e inteira.
      await page.keyboard.press('Escape');
      await expect(guia(page)).toHaveCount(0);
      await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
      await expect(campo(page)).toHaveValue('Escrevi e ainda não enviei');
      // O voltar do aparelho faz o mesmo na folha do celular.
      await p.getByRole('button', { name: 'Como usar', exact: true }).click();
      if (largura < 768) await page.goBack();
      else await p.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(guia(page)).toHaveCount(0);
      await expect(campo(page)).toHaveValue('Escrevi e ainda não enviei');
      await p.getByRole('button', { name: 'Como usar', exact: true }).click();
      await guia(page).getByRole('link', { name: 'Ver na Ajuda' }).click();
      await expect(page).toHaveURL(/\/treinador\/ajuda\?secao=assistente-de-ia/);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('a faixa da primeira vez some depois de aberta ou fechada, e o guia não abre sozinho', async ({ page }) => {
      await abrirTudo(page, { largura });
      await botao(page).click();
      await expect(faixa(page)).toBeVisible();
      await expect(guia(page)).toHaveCount(0);
      await faixa(page).getByRole('button', { name: 'Veja como usar' }).click();
      await expect(guia(page)).toBeVisible();
      await painel(page, largura).getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(campo(page)).toBeVisible();
      await expect(faixa(page)).toHaveCount(0);
      // Guardada por usuário neste aparelho: recarregar não a traz de volta; sem o registro, volta, e o X também a tira.
      await page.reload();
      await botao(page).click();
      await expect(campo(page)).toBeVisible();
      await expect(faixa(page)).toHaveCount(0);
      await page.evaluate((id) => localStorage.removeItem(`treinos:${id}:balaoDoAssistente`), TREINADOR.id);
      await page.reload();
      await botao(page).click();
      await faixa(page).getByRole('button', { name: 'Dispensar a dica' }).click();
      await expect(faixa(page)).toHaveCount(0);
      await page.reload();
      await botao(page).click();
      await expect(campo(page)).toBeVisible();
      await expect(faixa(page)).toHaveCount(0);
    });

    test('nome trocado antigamente aparece como Over, e a configuração abre o chat no guia', async ({ page }) => {
      const api = await abrirTudo(page, { largura, caminho: APARENCIA, rotas: { 'GET /agente/configuracao': { corpo: { ...OVER, nome: 'Max', tom: 'PARCEIRO', versao: 3 } } } });
      await expect(page.getByRole('radio', { name: 'Parceiro' })).toBeChecked();
      await expect(botao(page)).toHaveAccessibleName('Falar com o Over');
      await expect(page.getByRole('textbox', { name: 'Nome', exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Como usar o Over' }).click();
      await expect(painel(page, largura)).toBeVisible();
      await expect(guia(page)).toBeVisible();
      await expect(painel(page, largura).getByRole('heading', { name: 'Over', exact: true })).toBeVisible();
      await expect(page.getByText('Max')).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('a busca do aluno diz o erro, tenta de novo e diz quando não acha', async ({ page }) => {
      let falhar = true;
      await abrirTudo(page, { largura, rotas: { 'GET /alunos': (p, r) => (falhar ? json(r, erroApi(500, 'Erro interno.').corpo, 500) : json(r, p.busca.get('busca') ? { ...ALUNOS.corpo, itens: [], total: 0 } : ALUNOS.corpo)) } });
      await botao(page).click();
      const p = painel(page, largura);
      await p.getByRole('button', { name: /^Dieta/ }).click();
      await p.getByRole('button', { name: /^Resumir a dieta/ }).click();
      await expect(p.getByText(/Não deu para carregar os alunos/)).toBeVisible();
      falhar = false;
      await p.getByRole('button', { name: /Tentar de novo/i }).click();
      await expect(p.getByRole('button', { name: OUTRO.nome })).toBeVisible();
      await p.getByRole('textbox', { name: 'Buscar aluno' }).fill('ninguem');
      await expect(p.getByText('Nenhum aluno encontrado')).toBeVisible();
      await capturar(page, `busca-vazia-${largura}`);
    });
  });
}

test('sem permissão, o grupo não aparece', async ({ page }) => {
  await abrirTudo(page, { largura: 1280, permissoes: TUDO.filter((x) => !/^DIETA|^BIBLIOTECA/.test(x)) });
  await botao(page).click();
  const grupos = painel(page, 1280).getByRole('group', { name: 'O que dá para pedir' }).getByRole('button');
  await expect(grupos).toHaveCount(3);
  for (const [i, nome] of [/^Treino/, /^Mudar o treino/, /^Dúvidas do app/].entries()) await expect(grupos.nth(i)).toHaveAccessibleName(nome);
});

test('todo ícone do topo tem dica com o mouse', async ({ page }) => {
  await abrirTudo(page, { largura: 1280, caminho: EDITOR });
  await botao(page).click();
  await campo(page).fill('Troque o supino');
  await enviar(page).click();
  const p = painel(page, 1280);
  await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
  for (const [nome, dica] of [[/^Créditos/, 'Créditos'], ['Como usar', 'Como usar'], ['Nova conversa', 'Nova conversa'], ['Mais opções do assistente', 'Mais opções'], ['Expandir conversa', 'Expandir'], ['Minimizar conversa', 'Minimizar']] as const) {
    await p.getByRole('button', { name: nome }).hover();
    // A dica escura mora fora da janela da conversa.
    await expect(page.getByText(dica, { exact: true }).and(page.locator(':not([data-testid="conversa-do-assistente"] *)')).filter({ visible: true })).toHaveCount(1);
    await page.mouse.move(5, 5);
  }
});

for (const [largura, altura, tema] of [
  [360, 740, 'CLARO'], [390, 844, 'CLARO'], [390, 844, 'ESCURO'], [430, 932, 'CLARO'], [1280, 688, 'CLARO'], [1280, 900, 'CLARO'], [1280, 900, 'ESCURO'], [1366, 768, 'CLARO'], [1920, 1080, 'CLARO'], [2560, 1440, 'CLARO'], [3440, 1440, 'CLARO'],
] as const) {
  test(`os grupos cabem sem rolar, em duas colunas, em ${largura} × ${altura} (${tema.toLowerCase()})`, async ({ page }) => {
    // Quem já viu o guia: sem a faixa, com o aluno no contexto. 1280 × 688 dá a janela de 400 × 640.
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:balaoDoAssistente`, '{"guiaVisto":true}'), TREINADOR.id);
    await abrirTudo(page, { largura, tema, caminho: EDITOR });
    await page.setViewportSize({ width: largura, height: altura });
    await botao(page).click();
    const p = painel(page, largura);
    await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
    for (const g of GRUPOS) await expect(p.getByRole('button', { name: new RegExp(`^${g}\\.`) })).toBeInViewport({ ratio: 1 });
    const colunas = await p.getByRole('group', { name: 'O que dá para pedir' }).getByRole('button').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().x)));
    expect(new Set(colunas).size).toBe(2);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `inicio-${largura}x${altura}-${tema}`);
  });
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`Força e jeito do Over: os dois cartões enchem a área, sem rolagem lateral, em ${largura} px`, async ({ page }) => {
    await abrirTudo(page, { largura, caminho: APARENCIA });
    await expect(page.getByRole('radio', { name: 'Direto' })).toBeVisible();
    const tela = page.getByTestId('configuracao-do-agente');
    await expect(tela.getByTestId('cartao')).toHaveCount(2);
    const area = (await tela.boundingBox())!;
    const [forca, jeito] = [(await tela.getByTestId('cartao').nth(0).boundingBox())!, (await tela.getByTestId('cartao').nth(1).boundingBox())!];
    // A força primeiro: à esquerda, ou em cima no celular.
    await expect(tela.getByTestId('cartao').first().getByRole('heading', { name: 'Força do Over' })).toBeVisible();
    expect(Math.abs(forca.x - area.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(jeito.x + jeito.width - area.x - area.width)).toBeLessThanOrEqual(1);
    if (largura >= 1280) expect([Math.abs(forca.y - jeito.y) <= 1, Math.abs(forca.width - jeito.width) <= 1, jeito.x > forca.x + forca.width]).toEqual([true, true, true]);
    else expect([Math.abs(forca.width - area.width) <= 1, jeito.y > forca.y + forca.height]).toEqual([true, true]);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `config-${largura}`, true);
  });
}
