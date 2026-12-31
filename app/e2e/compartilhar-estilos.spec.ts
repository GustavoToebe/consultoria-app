import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { Emblema } from '../src/api/gamificacaoTipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, RESUMO_SEM_TREINO, sessao, simularApi, type RespostasApi } from './api-falsa';
import { abrirTreinoConcluido, ehJpeg, novaPublicacao, publicarNaComunidade } from './publicar-cartao-falso';

/**
 * "Compartilhar com estilo" (docs/planos/compartilhar-estilos-e-elos-31-12.md), pela tela Conquistas: o painel do emblema, os sete
 * estilos, a foto (fictícia, gerada aqui), "Mostrar emblema", o PNG igual à prévia e o que acontece quando a arte não vem. O
 * treino concluído usa as mesmas opções: Conquistas e Elo do dia, "Copiar texto" e "Publicar na comunidade". `E2E_CAPTURAS=<pasta>` grava as telas.
 */
const IMAGEM = '/aluno/conquistas/imagem?emblema=RECORDE_50D';

const emblema = (e: Partial<Emblema> & Pick<Emblema, 'tipo' | 'titulo' | 'familia'>): Emblema =>
  ({ grau: 1, raridade: 'COMUM', descricao: 'Critério fictício.', xp: 15, conquistadoEm: '2026-10-18T12:00:00-03:00', atual: 1, alvo: 1, ...e });
const EMBLEMAS: Emblema[] = [
  emblema({ tipo: 'RECORDE_50D', titulo: 'Sem teto', familia: 'RECORDE', grau: 4, raridade: 'EPICO', xp: 80, descricao: 'Recorde de carga em 50 dias.' }),
  emblema({ tipo: 'AGUA_7', titulo: 'Sete dias de água', familia: 'DIARIO', descricao: 'Meta de água por 7 dias.' }),
  emblema({ tipo: 'TREINOS_10', titulo: 'Dez treinos', familia: 'PRESENCA', grau: 2, descricao: 'Treinar em 10 dias.', conquistadoEm: null, atual: 8, alvo: 10 }),
];

async function abrir(page: Page, caminho: string, { largura = 390, tema = 'CLARO', extras = {} }: { largura?: number; tema?: 'CLARO' | 'ESCURO'; extras?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/gamificacao': { corpo: RESUMO_SEM_TREINO },
    'GET /aluno/gamificacao/emblemas': { corpo: EMBLEMAS },
    ...extras,
  });
  await page.goto(caminho);
  return api;
}

const imagem = (page: Page) => page.getByRole('img', { name: /^(Cartão do treino|Imagem no estilo)/ });
const estilo = (page: Page, nome: string) => page.getByRole('radiogroup', { name: 'Estilo', exact: true }).getByRole('radio', { name: nome, exact: true });

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  // A tela rola por dentro: uma janela mais alta mostra tudo de uma vez.
  const janela = page.viewportSize()!;
  await page.setViewportSize({ width: janela.width, height: nome.startsWith('painel') ? janela.height : janela.width < 800 ? 1560 : 1000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(pasta, `${nome}.png`) });
  await page.setViewportSize(janela);
}

/** Um JPEG verde de verdade, para achar a foto no PNG. */
const jpegVerde = async (page: Page) => Buffer.from(await page.evaluate(() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [300, 400];
  const x = c.getContext('2d')!;
  x.fillStyle = '#00FF00';
  x.fillRect(0, 0, 300, 400);
  return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
}), 'base64');

async function baixar(page: Page) {
  // O aviso da imagem anterior cobre o pé da prévia.
  await expect(page.getByText(/^Imagem (salva|baixada)/)).toHaveCount(0);
  await imagem(page).scrollIntoViewIfNeeded();
  // A tela entra deslizando: só vale a foto da prévia depois que duas seguidas saem iguais.
  let previa = await imagem(page).screenshot();
  await expect.poll(async () => {
    const outra = await imagem(page).screenshot();
    const parada = outra.equals(previa);
    previa = outra;
    return parada;
  }).toBe(true);
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  const arquivo = await baixando;
  const png = readFileSync((await arquivo.path())!);
  return { nome: arquivo.suggestedFilename(), largura: png.readUInt32BE(16), altura: png.readUInt32BE(20), png, previa };
}

const pixel = (page: Page, png: Buffer, x: number, y: number) => page.evaluate(async ({ b64, x: px, y: py }) => {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  await img.decode();
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.width, img.height];
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  return Array.from(ctx.getImageData(px, py, 1, 1).data);
}, { b64: png.toString('base64'), x, y });

/** Quanto o PNG difere da prévia na tela, de 0 a 1 (fração dos pontos bem diferentes, as duas em 90 de largura: o serrilhado da tela não conta). Acusa foto ou arte fora do
 * lugar e, no Neon e no Ácido, fonte que faltou; no Death metal o título é desenho e a fonte pesa pouco. */
async function diferenca(page: Page, { png, previa }: { png: Buffer; previa: Buffer }) {
  return page.evaluate(async ([a, b]) => {
    const ler = async (b64: string) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [90, Math.round((90 * img.height) / img.width)];
      const x = c.getContext('2d')!;
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      return x.getImageData(0, 0, c.width, c.height);
    };
    const tela = await ler(a!);
    const arquivo = await ler(b!);
    let diferentes = 0;
    for (let i = 0; i < tela.data.length; i += 4) {
      const d = Math.abs(tela.data[i]! - arquivo.data[i]!) + Math.abs(tela.data[i + 1]! - arquivo.data[i + 1]!) + Math.abs(tela.data[i + 2]! - arquivo.data[i + 2]!);
      if (d > 180) diferentes += 1;
    }
    return diferentes / (tela.data.length / 4);
  }, [previa.toString('base64'), png.toString('base64')] as const);
}

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1366, 'CLARO'], [1366, 'ESCURO']] as const) {
  test(`do emblema à imagem: trocar o estilo, pôr foto, ligar e desligar o emblema e baixar (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
    const artes: string[] = [];
    page.on('request', (r) => { if (/estilos.*(fundos|molduras|fontes)|letras/.test(decodeURIComponent(r.url()))) artes.push(r.url()); });
    const violacoes: string[] = [];
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violacoes.push(m.text()); });
    await abrir(page, '/aluno/conquistas', { largura, tema });

    await page.getByRole('button', { name: 'Recorde, recolhido' }).click();
    await page.getByRole('button', { name: /^Sem teto\. Épico/ }).click();
    const painel = page.getByRole('dialog', { name: 'Sem teto' });
    await expect(painel.getByText('Conquistado em 18/10/2026')).toBeVisible();
    await capturar(page, `painel-do-emblema-${largura}-${tema.toLowerCase()}`);
    await painel.getByRole('button', { name: 'Compartilhar' }).click();
    await expect(page.getByRole('heading', { name: 'Imagem da conquista' })).toBeVisible();

    // Abre no Padrão, sem treino na imagem e sem baixar arte nenhuma.
    await expect(imagem(page)).toHaveAttribute('aria-label',
      'Cartão do treino, layout Conquistas, fundo Cor da marca, Stories 9:16: Sem teto. Recorde de carga em 50 dias. Emblema Sem teto (épico). Conquistado em 18/10/2026. Equipe Teste.');
    await expect(estilo(page, 'Padrão')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radio', { name: 'Clássico' })).toHaveCount(0);
    expect(artes).toEqual([]);
    await capturar(page, `conquista-padrao-${largura}-${tema.toLowerCase()}`);
    const padrao = await baixar(page);
    expect(padrao.nome).toBe('conquista-2026-10-18-stories.png');
    expect(await diferenca(page, padrao)).toBeLessThan(0.02);

    for (const nome of ['Neon retrô', 'Ácido', 'Death metal']) {
      await estilo(page, nome).click();
      await expect(imagem(page)).toHaveAttribute('aria-label', new RegExp(`^Imagem no estilo ${nome}, Stories 9:16: Sem teto\\. .*Emblema Sem teto \\(épico\\)`));
      const baixada = await baixar(page);
      expect(baixada).toMatchObject({ largura: 1080, altura: 1920 });
      expect(await diferenca(page, baixada)).toBeLessThan(0.02);
    }
    // Só a arte de cada estilo escolhido.
    expect(artes.filter((u) => /fundos|molduras/.test(decodeURIComponent(u)))).toHaveLength(3);

    await page.getByRole('switch', { name: 'Mostrar emblema' }).click();
    await expect(imagem(page)).not.toHaveAttribute('aria-label', /Emblema Sem teto/);
    await page.getByRole('switch', { name: 'Mostrar emblema' }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /Emblema Sem teto/);

    // "Minha foto" sem foto abre a galeria; a foto entra na janela do estilo, com a arte por cima.
    await estilo(page, 'Neon retrô').click();
    for (const nome of ['Usar minha foto', 'Ajustar a foto do cartão']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    const jpeg = await jpegVerde(page);
    const seletor = page.waitForEvent('filechooser');
    await page.getByRole('radio', { name: 'Minha foto' }).click();
    await (await seletor).setFiles({ name: 'ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Neon retrô, com a sua foto/);
    await capturar(page, `conquista-foto-${largura}-${tema.toLowerCase()}`);
    const comFoto = await baixar(page);
    const [r, g, b] = await pixel(page, comFoto.png, 540, 700);
    expect(g! > 200 && r! < 60 && b! < 60).toBe(true);
    expect((await pixel(page, comFoto.png, 30, 700))[1]!).toBeLessThan(120);
    expect(await diferenca(page, comFoto)).toBeLessThan(0.02);
    // Ajustar abre no recorte da janela, sem o aviso dos textos (nela não há texto por cima).
    await page.getByRole('button', { name: 'Ajustar a foto do cartão' }).click();
    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha).toBeVisible();
    await expect(folha.getByTestId('lugar-dos-textos')).toHaveCount(0);
    await page.keyboard.press('Escape');

    for (const nome of ['Trocar foto', 'Remover foto']) await expect(page.getByRole('button', { name: nome })).toBeVisible();

    // Feed e foto de fora: volta ao fundo do estilo.
    await page.getByRole('radio', { name: 'Feed 4:5' }).click();
    await page.getByRole('radio', { name: 'Do estilo' }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Neon retrô, Feed 4:5/);
    for (const nome of ['Trocar foto', 'Remover foto', 'Ajustar a foto do cartão']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(violacoes).toEqual([]);

    // O último estilo fica lembrado; a imagem nunca abre na foto.
    await page.reload();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Neon retrô, Stories/);
  });
}

test('emblema do Diário não vai para a imagem, nem pelo endereço; o que ainda não foi ganho não abre', async ({ page }) => {
  await abrir(page, '/aluno/conquistas');
  for (const familia of ['Diário', 'Presença']) await page.getByRole('button', { name: `${familia}, recolhido` }).click();
  await page.getByRole('button', { name: /^Sete dias de água\./ }).click();
  const painel = page.getByRole('dialog', { name: 'Sete dias de água' });
  await expect(painel.getByText(/são só seus/)).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Compartilhar' })).toHaveCount(0);
  await capturar(page, 'painel-do-diario-390');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Dez treinos/ })).toHaveCount(0);
  for (const tipo of ['AGUA_7', 'TREINOS_10', 'INEXISTENTE']) {
    await page.goto(`/aluno/conquistas/imagem?emblema=${tipo}`);
    await expect(page.getByText('Este emblema não está aqui')).toBeVisible();
    await expect(imagem(page)).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Ver conquistas' }).click();
  await expect(page).toHaveURL(/\/aluno\/conquistas$/);
});

test('erro da API: mensagem com "Tentar de novo"', async ({ page }) => {
  let falhar = true;
  await abrir(page, IMAGEM, { extras: { 'GET /aluno/gamificacao/emblemas': (p, route) => (falhar ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.fulfill({ json: EMBLEMAS })) } });
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(imagem(page)).toBeVisible();
});

test('a arte do estilo não veio: a imagem sai no Padrão, o aviso oferece tentar de novo e o estilo continua lembrado', async ({ page }) => {
  let falhar = true;
  await page.route((u) => /fundos.*acido|acido.*fundos|acido-preto/.test(decodeURIComponent(u.href)), (route) => (falhar ? route.abort() : route.continue()));
  await abrir(page, IMAGEM);
  await estilo(page, 'Ácido').click();
  await expect(page.getByText(/^O estilo Ácido não abriu\./)).toBeVisible();
  await expect(imagem(page)).toHaveAttribute('aria-label', /^Cartão do treino/);
  await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeEnabled();
  await capturar(page, 'arte-nao-veio-390');
  falhar = false;
  await page.reload();
  await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Ácido/);
});

test('sem usar a gamificação, o endereço da imagem não abre nada', async ({ page }) => {
  await abrir(page, IMAGEM, { extras: { 'GET /aluno/gamificacao/emblemas': erroApi(403, 'Sem permissão.') } });
  await expect(imagem(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Imagem da conquista' })).toBeVisible();
});

/** O treino de hoje (19/10/2026) rendeu dois emblemas (um deles do Diário) e 55 XP. */
const DO_TREINO: RespostasApi = {
  'GET /aluno/gamificacao': { corpo: { ...RESUMO_SEM_TREINO, xp: 55 } },
  'GET /aluno/gamificacao/extrato': { corpo: { itens: [{ origem: 'TREINO', pontos: 40, data: '2026-10-19' }, { origem: 'RECORDE', pontos: 15, data: '2026-10-19' }], temMais: false } },
  'GET /aluno/gamificacao/emblemas': { corpo: EMBLEMAS.map((e) => (e.conquistadoEm ? { ...e, conquistadoEm: '2026-10-19T12:00:00-03:00' } : e)) },
};
const copiado = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).split('\r\n').join('\n');

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1366, 'CLARO'], [1366, 'ESCURO']] as const) {
  test(`treino concluído com estilo: Conquistas, Elo, copiar o texto, baixar e publicar na comunidade (${largura} px, ${tema.toLowerCase()})`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: largura, height: 900 });
    const { api, envios } = await abrirTreinoConcluido(page, { tema, extras: DO_TREINO });
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Cartão do treino, layout Clássico, fundo Cor da marca/);
    await capturar(page, `treino-padrao-${largura}-${tema.toLowerCase()}`);

    // Pelo teclado: as setas trocam o estilo e levam o foco.
    await estilo(page, 'Padrão').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(estilo(page, 'Fofo sombrio')).toBeFocused();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Fofo sombrio, Stories 9:16: 5º treino/);
    // O emblema do Diário não entra.
    await page.getByRole('radio', { name: 'Conquistas', exact: true }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /Emblema Sem teto \(épico\)/);
    await expect(imagem(page)).not.toHaveAttribute('aria-label', /água/);
    await capturar(page, `treino-fofo-conquistas-${largura}-${tema.toLowerCase()}`);
    await page.getByRole('radio', { name: 'Elo', exact: true }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /Ferro III.*\+55 XP hoje/);
    await estilo(page, 'Ácido').click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Ácido, Stories 9:16.*Ferro III/);
    // Passar de duas colunas para uma (e voltar) não perde o que foi escolhido.
    await page.getByRole('radio', { name: 'Feed 4:5' }).click();
    for (const w of [largura === 390 ? 1366 : 390, largura]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(300);
      await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Ácido, Feed 4:5.*Ferro III/);
    }
    await page.getByRole('radio', { name: 'Stories 9:16' }).click();
    const baixada = await baixar(page);
    expect(baixada).toMatchObject({ nome: 'treino-2026-10-19-stories.png', largura: 1080, altura: 1920 });
    expect(await diferenca(page, baixada)).toBeLessThan(0.02);

    await page.getByRole('button', { name: 'Copiar texto' }).click();
    await expect(page.getByText('Texto copiado', { exact: true })).toBeVisible();
    expect(await copiado(page)).toMatch(/^Treino concluído: Posterior de coxa · 19\/10\nDuração: 52 min\n/);

    expect(envios).toHaveLength(0);
    await publicarNaComunidade(page);
    await expect(novaPublicacao(page).getByRole('button', { name: 'Tirar o cartão' })).toBeVisible();
    await expect(novaPublicacao(page).getByRole('textbox', { name: 'Texto', exact: true })).toHaveValue(/^Treino concluído: Posterior de coxa/);
    expect(envios).toHaveLength(1);
    expect(ehJpeg(envios[0]!)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('estilo com a foto do treino: publicar não envia a imagem sozinho', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const { envios } = await abrirTreinoConcluido(page, { extras: DO_TREINO });
  await estilo(page, 'Neo-tribal').click();
  await page.getByRole('radio', { name: 'Minha foto' }).click();
  await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Neo-tribal, com a sua foto/);
  await publicarNaComunidade(page);
  await expect(novaPublicacao(page).getByText('O cartão mostra a sua foto. Todos da comunidade vão ver.')).toBeVisible();
  expect(envios).toHaveLength(0);
});

test('imagem da conquista: copiar o texto e publicar na comunidade, sem nada do treino', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 390, height: 900 });
  const { envios } = await abrirTreinoConcluido(page, { extras: DO_TREINO });
  await page.goto(IMAGEM);
  await page.getByRole('button', { name: 'Copiar texto' }).click();
  await expect(page.getByText('Texto copiado', { exact: true })).toBeVisible();
  expect(await copiado(page)).toBe('Nova conquista: Sem teto. Recorde de carga em 50 dias.');
  await publicarNaComunidade(page);
  const folha = novaPublicacao(page);
  await expect(folha.getByRole('button', { name: 'Tirar o cartão' })).toBeVisible();
  await expect(folha.getByRole('textbox', { name: 'Texto', exact: true })).toHaveValue('Nova conquista: Sem teto. Recorde de carga em 50 dias.');
  await expect(folha.getByRole('checkbox')).toHaveCount(0);
  expect(envios).toHaveLength(1);
});

test('treino sem emblema: Conquistas diz por quê; gamificação desligada: Conquistas e Elo somem', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await abrirTreinoConcluido(page, { extras: { ...DO_TREINO, 'GET /aluno/gamificacao/emblemas': { corpo: [] } } });
  await expect(page.getByRole('radio', { name: 'Conquistas. Sem emblema neste treino', exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: 'Elo', exact: true })).toBeEnabled();
  await abrirTreinoConcluido(page, { extras: { 'GET /aluno/gamificacao': { corpo: { ...RESUMO_SEM_TREINO, ativa: false } } } });
  await expect(page.getByRole('radio', { name: 'Clássico', exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^(Conquistas|Elo)/ })).toHaveCount(0);
});

test('"Usar minha foto" fica só no Padrão', async ({ page }) => {
  await abrir(page, IMAGEM);
  await expect(page.getByRole('button', { name: 'Usar minha foto', exact: true })).toBeVisible();
  for (const nome of ['Neon retrô', 'Fofo sombrio', 'Ácido', 'Cibersigilismo', 'Neo-tribal', 'Death metal']) {
    await estilo(page, nome).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', new RegExp(`^Imagem no estilo ${nome}`));
    await expect(page.getByRole('radio', { name: 'Minha foto' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Usar minha foto', exact: true })).toHaveCount(0);
  }
});

test.describe('no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('"Minha foto" sem foto pergunta de onde ela vem; desistir fica no fundo do estilo; a câmera também serve', async ({ page }) => {
    await abrir(page, IMAGEM);
    await estilo(page, 'Death metal').click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Death metal, Stories/);
    for (const nome of ['Usar minha foto', 'Tirar foto para o cartão']) await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
    const deOnde = page.getByRole('dialog', { name: 'Minha foto' });
    await page.getByRole('radio', { name: 'Minha foto' }).click();
    await expect(deOnde.getByRole('button', { name: 'Escolher da galeria' })).toBeVisible();
    await capturar(page, 'painel-minha-foto-390');
    await page.keyboard.press('Escape');
    await expect(deOnde).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Do estilo' })).toBeChecked();

    await page.getByRole('radio', { name: 'Minha foto' }).click();
    const seletor = page.waitForEvent('filechooser');
    await deOnde.getByRole('button', { name: 'Tirar foto' }).click();
    const camera = await seletor;
    expect(await camera.element().getAttribute('capture')).not.toBeNull();
    await camera.setFiles({ name: 'ficticia.jpg', mimeType: 'image/jpeg', buffer: await jpegVerde(page) });
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Death metal, com a sua foto/);
    await expect(page.getByRole('radio', { name: 'Minha foto' })).toBeChecked();
    // Tirada a foto, volta ao fundo do estilo.
    await page.getByRole('button', { name: 'Remover foto' }).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Death metal, Stories/);
  });
});

/** O navegador compartilha arquivo (celular): aparecem "Compartilhar nos Stories" e "Mais opções". `recusa`: o erro que ele dá. */
const comCompartilhar = (page: Page, recusa?: string) => page.addInitScript((nome) => {
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
  Object.defineProperty(navigator, 'share', { value: async () => {
    (window as unknown as { partilhas: number }).partilhas = ((window as unknown as { partilhas?: number }).partilhas ?? 0) + 1;
    if (nome) throw new DOMException('x', nome);
  }, configurable: true });
}, recusa);

for (const compartilha of [false, true]) {
  test(`os botões de baixo no celular pequeno: um embaixo do outro, com o texto dentro (${compartilha ? 'com' : 'sem'} compartilhar)`, async ({ page }) => {
    if (compartilha) await comCompartilhar(page);
    await abrir(page, IMAGEM, { largura: 320 });
    await expect(imagem(page)).toBeVisible();
    const nomes = [...(compartilha ? ['Baixar imagem'] : []), 'Copiar texto', 'Publicar na comunidade', ...(compartilha ? ['Mais opções de compartilhar'] : [])];
    for (const largura of [320, 344, 360, 375, 390, 412]) {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.waitForTimeout(200);
      const caixas = await Promise.all(nomes.map((nome) => page.getByRole('button', { name: nome, exact: true }).evaluate((b) => {
        const texto = document.createRange();
        texto.selectNodeContents(b);
        const [fora, dentro] = [b.getBoundingClientRect(), texto.getBoundingClientRect()];
        return { x: fora.x, y: fora.y, largura: fora.width, cabe: dentro.left >= fora.left + 8 && dentro.right <= fora.right - 8 };
      })));
      expect(caixas.map((c) => c.cabe), `texto dentro do botão em ${largura}`).toEqual(caixas.map(() => true));
      expect(new Set(caixas.map((c) => Math.round(c.largura))).size).toBe(1);
      const colunas = new Set(caixas.map((c) => Math.round(c.x))).size;
      expect(colunas, `colunas em ${largura}`).toBe(largura < 360 ? 1 : 2);
      expect(new Set(caixas.map((c) => Math.round(c.y))).size).toBe(nomes.length / colunas);
      if (largura === 320) await capturar(page, `botoes-320-${compartilha ? 'com' : 'sem'}-compartilhar`);
    }
  });
}

/** O que o Safari faz sem memória: não desenha, ou devolve nada ou um arquivo vazio no lugar do PNG. */
const FALHAS = {
  'o canvas fica em branco': () => { CanvasRenderingContext2D.prototype.drawImage = () => undefined; },
  'o canvas não abre': () => { HTMLCanvasElement.prototype.getContext = () => null; },
  'o PNG vem nulo': () => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function toBlob(feito, tipo, q) { if (tipo === 'image/png') feito(null); else original.call(this, feito, tipo, q); };
  },
  'o PNG vem vazio': () => {
    const original = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function toBlob(feito, tipo, q) { if (tipo === 'image/png') feito(new Blob([], { type: tipo })); else original.call(this, feito, tipo, q); };
  },
};
for (const [falha, provocar] of Object.entries(FALHAS)) {
  test(`a imagem não pôde ser gerada (${falha}): a tela avisa e nada sai`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await comCompartilhar(page);
    const { envios } = await abrirTreinoConcluido(page, { extras: DO_TREINO });
    await estilo(page, 'Death metal').click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /^Imagem no estilo Death metal/);
    await page.evaluate(provocar);
    let baixados = 0;
    page.on('download', () => { baixados += 1; });
    for (const botao of ['Baixar imagem', 'Compartilhar nos Stories', 'Mais opções de compartilhar']) {
      await page.getByRole('button', { name: botao, exact: true }).click();
      await expect(page.getByText('Este navegador não conseguiu gerar a imagem. Feche outras abas e tente de novo.')).toBeVisible();
      if (botao === 'Baixar imagem' && falha === 'o PNG vem nulo') await capturar(page, 'imagem-nao-gerada-390');
      await expect(page.getByRole('button', { name: botao, exact: true })).toBeEnabled();
      await page.getByRole('button', { name: 'Fechar aviso' }).click();
    }
    expect(await page.evaluate(() => (window as unknown as { partilhas?: number }).partilhas ?? 0)).toBe(0);
    await publicarNaComunidade(page);
    await expect(page.getByText(/Este navegador não conseguiu gerar a imagem\..* A publicação abre sem o cartão\./)).toBeVisible();
    await expect(novaPublicacao(page).getByRole('button', { name: 'Tirar o cartão' })).toHaveCount(0);
    expect(envios).toHaveLength(0);
    expect(baixados).toBe(0);
  });
}

test('o navegador recusou o compartilhar: a frase diz isso, e não que a imagem falhou; fechar não é erro', async ({ page }) => {
  await comCompartilhar(page, 'NotAllowedError');
  await abrir(page, IMAGEM);
  await page.getByRole('button', { name: 'Compartilhar nos Stories' }).click();
  await expect(page.getByText('O navegador não abriu o compartilhar. Toque de novo ou use "Baixar imagem".')).toBeVisible();
});
