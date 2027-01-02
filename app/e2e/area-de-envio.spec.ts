import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, ConteudoTreino, Receita } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { caixaParada } from './layoutEstavel';
import { simularTauri } from './tauri-falso';

/**
 * A área de enviar arquivo (`ui/AreaDeEnvio`, docs/planos/area-de-envio.md): clicar, teclado e soltar; o que não entra diz o nome e o
 * motivo dentro dela; "Trazer treino pronto" e "Adicionar fotos antigas" com a mesma área; e o teste-guarda das larguras. API
 * simulada, só quadrados coloridos e arquivos fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const MODELO_ID = 'm0000000-0000-4000-8000-000000002312';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, usoDeImagemAutorizadoEm: null,
};
const MODELO: Receita = {
  id: MODELO_ID, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1,
  conteudo: { objetivo: null, orientacoes: null, metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) }, sessoes: [] } as unknown as ConteudoTreino,
};

async function preparar(page: Page, largura: number, tema: 'CLARO' | 'ESCURO' = 'CLARO', desktop = false) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura >= 2560 ? 1440 : 900 });
  await page.addInitScript(([id, prefs]) => { try { localStorage.setItem(`treinos:${id}:preferencias`, prefs); } catch { /* quadro sem armazenamento */ } },
    [TREINADOR.id, JSON.stringify({ tema, contraste: 'PADRAO' })] as const);
  const entrada = await sessao(page, TREINADOR, {
    permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'FOTO_HISTORICA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER'], migracaoAssistidaHabilitada: true, importacaoPorImagemHabilitada: true,
  });
  if (desktop) await simularTauri(page, entrada, tema);
  return simularApi(page, {
    ...entrada,
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 24, atualizacoes: 0, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
  });
}

async function abrirFotos(page: Page) {
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
  const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
  return { folha, area: folha.getByTestId('area-de-envio') };
}
async function abrirTreino(page: Page) {
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
  const folha = page.getByRole('dialog', { name: 'Trazer treino pronto' });
  return { folha, area: folha.getByTestId('area-de-soltar') };
}

interface Arquivo { name: string; mimeType: string; buffer: Buffer }
const foto = (name: string): Arquivo => ({ name, mimeType: 'image/png', buffer: pngDeCor(16, [90, 125, 154]) });
const NOTA: Arquivo = { name: 'nota-ficticia.txt', mimeType: 'text/plain', buffer: Buffer.from('texto ficticio') };

const dadosSoltos = (page: Page, arquivos: Arquivo[]) => page.evaluateHandle((lista) => {
  const d = new DataTransfer();
  for (const a of lista) d.items.add(new File([Uint8Array.from(atob(a.base64), (c) => c.charCodeAt(0))], a.nome, { type: a.tipo }));
  return d;
}, arquivos.map((a) => ({ nome: a.name, tipo: a.mimeType, base64: a.buffer.toString('base64') })));
async function soltar(page: Page, alvo: Locator, arquivos: Arquivo[]) {
  const dataTransfer = await dadosSoltos(page, arquivos);
  await alvo.dispatchEvent('dragenter', { dataTransfer });
  await alvo.dispatchEvent('drop', { dataTransfer });
}
const caixa = async (l: Locator) => (await caixaParada(l))!;
const meio = (c: { x: number; width: number }) => c.x + c.width / 2;
const naFila = (folha: Locator) => folha.getByText('Aguardando envio');

for (const largura of [390, 1280]) {
  test(`fotos antigas: clicar na área, no botão e o teclado abrem um seletor só (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await preparar(page, largura);
    const { folha, area } = await abrirFotos(page);
    let abertos = 0;
    page.on('filechooser', () => { abertos += 1; });
    const botao = area.getByRole('button', { name: 'Escolher fotos' });
    const gestos = [
      () => area.click({ position: { x: 12, y: 12 } }),
      () => botao.click(),
      async () => { await botao.focus(); await page.keyboard.press('Enter'); },
      async () => { await botao.focus(); await page.keyboard.press('Space'); },
    ];
    for (const [i, gesto] of gestos.entries()) {
      await gesto();
      await expect.poll(() => abertos).toBe(i + 1);
    }
    // Um alvo só para o teclado e o leitor de tela: a área em volta não é outro botão.
    await expect(area.getByRole('button')).toHaveCount(1);
    expect(await area.evaluate((e) => (e as HTMLElement).tabIndex)).toBe(-1);

    // Com uma foto pelo teclado.
    await botao.focus();
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
    expect(seletor.isMultiple()).toBe(true);
    await seletor.setFiles(foto('uma.png'));
    await expect(naFila(folha)).toHaveCount(1);
    await expect(folha.getByRole('button', { name: 'Enviar 1 foto', exact: true })).toBeEnabled();
    expect(errosDaPagina).toEqual([]);
  });

  test(`fotos antigas: soltar uma e várias; a grade toma o lugar da área e "Adicionar mais" é o último quadro (${largura}px)`, async ({ page }, info) => {
    const { errosDaPagina } = await preparar(page, largura, 'ESCURO');
    const { folha, area } = await abrirFotos(page);
    await expect(folha.getByRole('button', { name: 'Enviar fotos', exact: true })).toBeDisabled();
    const repouso = await area.evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).backgroundColor]);
    await area.dispatchEvent('dragenter', { dataTransfer: await dadosSoltos(page, [foto('a.png')]) });
    await expect(area.getByText('Solte aqui', { exact: true })).toBeVisible();
    const comArquivo = await area.evaluate((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).backgroundColor]);
    expect(comArquivo[0]).not.toBe(repouso[0]);
    expect(comArquivo[1]).not.toBe(repouso[1]);
    await page.screenshot({ path: info.outputPath(`fotos-solte-${largura}.png`) });
    await area.dispatchEvent('drop', { dataTransfer: await dadosSoltos(page, [foto('a.png')]) });

    await expect(naFila(folha)).toHaveCount(1);
    await expect(area).toHaveCount(0);
    const grade = folha.getByTestId('grade-das-fotos-antigas');
    await expect(grade).toBeFocused();
    await soltar(page, grade, [foto('b.png'), foto('c.png'), foto('d.png')]);
    await expect(naFila(folha)).toHaveCount(4);
    await expect(folha.getByRole('button', { name: 'Enviar 4 fotos', exact: true })).toBeEnabled();

    const mais = folha.getByRole('button', { name: 'Adicionar mais fotos' });
    const ultima = await caixa(folha.getByRole('img', { name: 'Prévia da foto 4' }));
    const quadro = await caixa(mais);
    expect(quadro.y >= ultima.y + ultima.height || quadro.x >= ultima.x + ultima.width).toBe(true);
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), mais.click()]);
    await seletor.setFiles([foto('e.png')]);
    await expect(naFila(folha)).toHaveCount(5);
    await page.screenshot({ path: info.outputPath(`fotos-grade-${largura}.png`) });
    await mais.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`fotos-grade-fim-${largura}.png`) });
    expect(errosDaPagina).toEqual([]);
  });

  test(`formato errado, arquivo grande e vários onde só cabe um: o nome e o motivo dentro da área (${largura}px)`, async ({ page }, info) => {
    const { pedidos, errosDaPagina } = await preparar(page, largura);
    const fotos = await abrirFotos(page);
    await soltar(page, fotos.area, [NOTA]);
    const recusa = fotos.area.getByRole('alert');
    await expect(recusa.getByText('nota-ficticia.txt', { exact: true })).toBeVisible();
    await expect(recusa.getByText('Este formato de foto não é aceito. Tente uma foto em JPG ou PNG.', { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`fotos-erro-${largura}.png`) });
    // A boa entra, a recusada diz o nome junto da grade.
    await soltar(page, fotos.area, [foto('boa.png'), NOTA]);
    await expect(naFila(fotos.folha)).toHaveCount(1);
    await expect(fotos.folha.getByTestId('grade-das-fotos-antigas').getByRole('alert').getByText('nota-ficticia.txt', { exact: true })).toBeVisible();
    // Mais do que cabe: entram as 19 vagas que sobram, e a tela diz.
    await soltar(page, fotos.folha.getByTestId('grade-das-fotos-antigas'), Array.from({ length: 21 }, (_, i) => foto(`f${i}.png`)));
    await expect(naFila(fotos.folha)).toHaveCount(20);
    await expect(fotos.folha.getByText('Só 19 couberam: no máximo 20 fotos por vez.')).toBeVisible();
    await expect(fotos.folha.getByRole('button', { name: 'Adicionar mais fotos' })).toBeDisabled();

    const treino = await abrirTreino(page);
    const pdf = (name: string, bytes: number): Arquivo => ({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(bytes, 'x') });
    await soltar(page, treino.area, [pdf('um.pdf', 10), pdf('dois.pdf', 10)]);
    await expect(treino.area.getByRole('alert')).toHaveText('Solte um arquivo por vez.');
    await soltar(page, treino.area, [pdf('grande-ficticio.pdf', 901 * 1024)]);
    await expect(treino.area.getByRole('alert').getByText('grande-ficticio.pdf', { exact: true })).toBeVisible();
    await expect(treino.area.getByRole('alert').getByText(/O arquivo passa de 900 KB/)).toBeVisible();
    await page.screenshot({ path: info.outputPath(`treino-erro-${largura}.png`) });
    // Nada subiu.
    expect(pedidos.filter((p) => p.metodo === 'POST' && /importacoes|leituras|fotos/.test(p.caminho))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`app de computador: a mesma área, o recusado com o nome e nada vai sem confirmar (${tema})`, async ({ page }, info) => {
    const { pedidos, errosDaPagina } = await preparar(page, 1366, tema, true);
    const { folha } = await abrirTreino(page);
    const area = folha.getByTestId('zona-soltar-area');
    await expect(area.getByText('Arraste o arquivo aqui', { exact: true })).toBeVisible();
    await expect(area.getByRole('button', { name: 'Selecionar no computador' })).toBeVisible();
    expect(await area.evaluate((e) => { const s = getComputedStyle(e); return [s.borderTopStyle, s.borderTopWidth]; })).toEqual(['dashed', '2px']);
    await page.screenshot({ path: info.outputPath(`desktop-vazia-${tema}.png`) });
    await soltar(page, area, [{ name: 'programa-ficticio.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }]);
    await expect(area.getByRole('alert').getByText('programa-ficticio.exe', { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`desktop-erro-${tema}.png`) });
    await soltar(page, area, [{ name: 'treino-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') }]);
    await expect(folha.getByTestId('zona-soltar-previa').getByText('treino-ficticio.pdf', { exact: true })).toBeVisible();
    await expect(area.getByRole('alert')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`desktop-previa-${tema}.png`) });
    expect(pedidos.filter((p) => p.metodo === 'POST' && /importacoes|leituras/.test(p.caminho))).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('foto acima de 1 MB entra reduzida: o limite escrito é o do que sobe', async ({ page }) => {
  await preparar(page, 1280);
  const { folha, area } = await abrirFotos(page);
  // Ruído não comprime: um PNG de verdade com mais de 1 MB.
  const base64 = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 800;
    const ctx = c.getContext('2d')!;
    const d = ctx.createImageData(800, 800);
    for (let i = 0; i < d.data.length; i++) d.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256);
    ctx.putImageData(d, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  });
  const grande: Arquivo = { name: 'grande.png', mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
  expect(grande.buffer.length).toBeGreaterThan(1_000_000);
  await soltar(page, area, [grande]);
  await expect(naFila(folha)).toHaveCount(1);
  await expect(folha.getByRole('alert')).toHaveCount(0);
});

for (const [largura, tema] of [[360, 'CLARO'], [390, 'ESCURO'], [430, 'CLARO'], [1280, 'CLARO'], [1366, 'ESCURO'], [1920, 'CLARO'], [2560, 'ESCURO'], [3440, 'CLARO']] as const) {
  test(`guarda em ${largura}px: "Trazer treino pronto" e "Adicionar fotos antigas" com a mesma área, sem rolagem lateral`, async ({ page }, info) => {
    const { errosDaPagina } = await preparar(page, largura, tema);
    const celular = largura < 768;
    const medir = async ({ folha, area }: { folha: Locator; area: Locator }, titulo: string, botao: string, tela: string) => {
      await expect(area.getByText(titulo, { exact: true })).toBeVisible();
      if (celular) await expect(area.getByText(/Arraste/)).toHaveCount(0);
      const b = area.getByRole('button', { name: botao });
      const [a, t, c, f] = [await caixa(area), await caixa(area.getByText(titulo, { exact: true })), await caixa(b), await caixa(folha)];
      // Um embaixo do outro, no eixo da área.
      for (const peca of [t, c]) expect(Math.abs(meio(peca) - meio(a))).toBeLessThanOrEqual(1);
      expect(c.y).toBeGreaterThan(t.y + t.height);
      expect(Math.abs(meio(a) - meio(f))).toBeLessThanOrEqual(8); // a barra de rolagem da folha
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`${tela}-${largura}.png`) });
      return { altura: a.height, topoDoBotao: c.y - a.y, alturaDoBotao: c.height, estilo: await b.evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderTopColor, s.borderRadius, s.paddingLeft]; }), borda: await area.evaluate((e) => { const s = getComputedStyle(e); return [s.borderTopStyle, s.borderTopWidth, s.borderTopColor, s.backgroundColor]; }) };
    };
    const fotos = await abrirFotos(page);
    const dasFotos = await medir(fotos, celular ? 'Escolha as fotos' : 'Arraste as fotos aqui', 'Escolher fotos', 'fotos');
    await expect(fotos.area.getByText('JPG, PNG ou HEIC · fotos grandes são reduzidas automaticamente', { exact: true })).toBeVisible();
    // A área primeiro, as quatro frases embaixo.
    const frases = fotos.folha.getByRole('listitem');
    await expect(frases).toHaveCount(4);
    expect((await caixa(frases.first())).y).toBeGreaterThan((await caixa(fotos.area)).y + dasFotos.altura);
    // O motivo à esquerda, na linha dos botões; no celular, em cima deles.
    const motivo = await caixa(fotos.folha.getByText('Escolha as fotos.', { exact: true }));
    const cancelar = await caixa(fotos.folha.getByRole('button', { name: 'Cancelar', exact: true }));
    const enviar = await caixa(fotos.folha.getByRole('button', { name: 'Enviar fotos', exact: true }));
    if (celular) expect(motivo.y + motivo.height).toBeLessThanOrEqual(enviar.y);
    else {
      expect(motivo.x + motivo.width).toBeLessThan(cancelar.x);
      expect(Math.abs(motivo.y + motivo.height / 2 - (enviar.y + enviar.height / 2))).toBeLessThanOrEqual(2);
      expect(Math.abs(cancelar.y - enviar.y)).toBeLessThanOrEqual(1);
    }
    const doTreino = await medir(await abrirTreino(page), celular ? 'Escolha o arquivo' : 'Arraste o arquivo aqui', 'Escolher arquivo', 'treino');
    // No celular a frase das fotos (23/12) tem duas linhas e a área delas cresce uma linha (18 px); o resto é igual.
    expect(dasFotos).toEqual({ ...doTreino, altura: doTreino.altura + (celular ? 18 : 0) });
    expect(dasFotos.altura).toBeGreaterThanOrEqual(200);
    expect(dasFotos.altura).toBeLessThanOrEqual(240);
    expect(errosDaPagina).toEqual([]);
  });
}
