import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse, Fonte, Marca } from '../src/api/tipos';
import { fontes } from '../src/tema/tokens';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Marca, 09/12: a cor personalizada pelo mesmo "Personalizada" da cor da tag (seletor com quadrado, matiz e HEX) e as fontes
 * do nome (dezesseis desde 10/12, a grade fechada). Em 390 e 1280 px: escolher uma cor pronta e ver a prévia mudar; abrir o
 * "Personalizada", ver a prévia mudar enquanto se edita, "Usar esta cor", salvar e recarregar (a cor volta escolhida e o seletor reabre nela); cada fonte nova
 * muda o nome na prévia, salva e volta escolhida depois de recarregar. A API falsa guarda o que o PUT grava. Dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ADMIN = { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } };
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

/** As oito fontes de 09/12 e as quatro de 10/12, com o rótulo do cartão e a família que o app carrega. */
const NOVAS: { valor: Fonte; rotulo: string; familia: string }[] = [
  { valor: 'BLOCO', rotulo: 'Bloco', familia: fontes.bloco },
  { valor: 'IMPACTO', rotulo: 'Impacto', familia: fontes.impacto },
  { valor: 'VELOCIDADE', rotulo: 'Velocidade', familia: fontes.velocidade },
  { valor: 'TECNICA', rotulo: 'Técnica', familia: fontes.tecnica },
  { valor: 'UNIVERSITARIA', rotulo: 'Universitária', familia: fontes.universitaria },
  { valor: 'ELEGANTE', rotulo: 'Elegante', familia: fontes.elegante },
  { valor: 'ARREDONDADA', rotulo: 'Arredondada', familia: fontes.arredondada },
  { valor: 'FUTURISTA', rotulo: 'Futurista', familia: fontes.futurista },
  { valor: 'QUADRINHOS', rotulo: 'Quadrinhos', familia: fontes.quadrinhos },
  { valor: 'MILITAR', rotulo: 'Militar', familia: fontes.militar },
  { valor: 'GOTICA', rotulo: 'Gótica', familia: fontes.gotica },
  { valor: 'PINCEL', rotulo: 'Pincel', familia: fontes.pincel },
];

/** Abre a Marca com uma API falsa que guarda a marca gravada (o recarregar lê o que o PUT gravou). */
async function abrir(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const estado: { marca: Marca; versao: number } = { marca: { ...MARCA, nome: 'Equipe Fictícia' }, versao: 3 };
  const consultoria = (): ConsultoriaResponse => ({ marca: estado.marca, versao: estado.versao, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': (_p, route) => json(route, consultoria()),
    'PUT /consultoria/marca': (p, route) => {
      const corpo = p.corpo as Partial<Marca>;
      estado.marca = { ...estado.marca, nome: corpo.nome ?? estado.marca.nome, corPrimaria: corpo.corPrimaria ?? estado.marca.corPrimaria, fonteTitulo: corpo.fonteTitulo ?? estado.marca.fonteTitulo };
      estado.versao += 1;
      return json(route, consultoria());
    },
  });
  await page.goto('/treinador/marca');
  await expect(page.getByRole('radiogroup', { name: 'Cor da marca' })).toBeVisible();
  return api;
}

/** O botão "Criar minha conta" do e-mail de exemplo da prévia: pintado na cor da marca. */
const botaoDoEmail = (page: Page) => page.getByTestId('miniatura-do-email-convite').getByText('Criar minha conta', { exact: true }).locator('..');
/** O nome da consultoria no topo do e-mail de exemplo (sem logo): escrito na fonte do nome. */
const nomeNoEmail = (page: Page) => page.getByTestId('miniatura-do-email-convite').getByText('Equipe Fictícia', { exact: true });

async function salvarERecarregar(page: Page) {
  await page.getByRole('button', { name: 'Salvar marca', exact: true }).click();
  await expect(page.getByText('Marca salva. Os alunos veem a nova marca ao abrir o app.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('radiogroup', { name: 'Cor da marca' })).toBeVisible();
}

for (const largura of [390, 1280]) {
  test(`cor pronta e cor personalizada: a prévia muda na hora, salva e volta escolhida ao recarregar (${largura}px)`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura);
    const grupo = page.getByRole('radiogroup', { name: 'Cor da marca' });
    const puts = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');

    // Cor pronta: a prévia troca na hora.
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#B91C1C'));
    await grupo.getByRole('radio', { name: 'Verde', exact: true }).click();
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#15803D'));

    // Personalizada (11/12: cartão na largura toda, embaixo das prontas); abre o seletor na cor atual.
    const personalizada = grupo.getByRole('radio', { name: /^Personalizada/ });
    await expect(personalizada).toHaveAccessibleName('Personalizada. Qualquer cor');
    await expect(personalizada).toHaveAttribute('aria-checked', 'false');
    await expect(personalizada).toHaveAttribute('aria-haspopup', 'dialog');
    const caixa = (await caixaParada(personalizada))!;
    const doGrupo = (await caixaParada(grupo))!;
    expect(caixa.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(caixa.width - doGrupo.width)).toBeLessThanOrEqual(1);
    // O rótulo numa linha e inteiro (sem reticências nem palavra partida).
    expect(await personalizada.getByText('Personalizada', { exact: true }).evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await personalizada.click();
    const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
    const hex = seletor.getByRole('textbox', { name: 'Código HEX' });
    await expect(hex).toHaveValue('#15803D');
    // A prévia da tela muda enquanto se edita, antes do "Usar esta cor".
    await hex.fill('#5B21B6');
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#5B21B6'));
    // A regra da marca vale no seletor: cor que não segura texto branco aparece como erro na prévia dele.
    await hex.fill('#FDE68A');
    await expect(seletor.getByText('Esta cor deixa o texto dos botões difícil de ler.')).toBeVisible();
    await hex.fill('#5B21B6');
    await expect(seletor.getByText('Esta cor deixa o texto dos botões difícil de ler.')).toHaveCount(0);
    await seletor.getByRole('button', { name: 'Usar a cor #5B21B6' }).click();
    await expect(seletor).toHaveCount(0);
    await expect(personalizada).toBeFocused();
    await expect(personalizada).toHaveAccessibleName('Personalizada. #5B21B6');
    await expect(personalizada).toHaveAttribute('aria-checked', 'true');
    await expect(grupo.getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#5B21B6'));

    // Esc desiste: a prévia volta à cor escolhida.
    await personalizada.click();
    await hex.fill('#0E7490');
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#0E7490'));
    await page.keyboard.press('Escape');
    await expect(seletor).toHaveCount(0);
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#5B21B6'));

    await salvarERecarregar(page);
    expect(puts()).toHaveLength(1);
    expect(puts()[0].corpo).toMatchObject({ corPrimaria: '#5B21B6' });
    // Depois de recarregar: a personalizada escolhida, com a cor, e o seletor reabre nela.
    const depois = page.getByRole('radiogroup', { name: 'Cor da marca' }).getByRole('radio', { name: /^Personalizada/ });
    await expect(depois).toHaveAccessibleName('Personalizada. #5B21B6');
    await expect(depois).toHaveAttribute('aria-checked', 'true');
    await expect(botaoDoEmail(page)).toHaveCSS('background-color', rgb('#5B21B6'));
    await depois.click();
    await expect(page.getByRole('dialog', { name: 'Cor personalizada' }).getByRole('textbox', { name: 'Código HEX' })).toHaveValue('#5B21B6');
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`fontes do nome: dezesseis cartões da mesma altura, cada fonte nova muda a prévia, salva e volta ao recarregar (${largura}px)`, async ({ page }) => {
    test.setTimeout(240_000);
    const { pedidos, errosDaPagina } = await abrir(page, largura);
    const grupo = page.getByRole('radiogroup', { name: 'Fonte do nome' });
    const radios = grupo.getByRole('radio');
    await expect(radios).toHaveCount(16);
    // Todos com a mesma altura; 4 por linha no PC e 2 no celular.
    const caixas = await Promise.all((await radios.all()).map(async (r) => (await caixaParada(r))!));
    for (const c of caixas) expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
    const naPrimeiraLinha = caixas.filter((c) => Math.abs(c.y - caixas[0].y) <= 1).length;
    expect(naPrimeiraLinha).toBe(largura >= 1280 ? 4 : 2);
    // A grade fecha: a última linha também está cheia (nenhum espaço vazio no fim).
    const naUltimaLinha = caixas.filter((c) => Math.abs(c.y - caixas.at(-1)!.y) <= 1).length;
    expect(naUltimaLinha).toBe(naPrimeiraLinha);
    await expect(grupo.getByRole('radio', { name: 'Equipe Fictícia, fonte Padrão' })).toHaveAttribute('aria-checked', 'true');
    // Sem tocar em nada, cada cartão troca da Geist para a própria fonte quando ela chega (regressão do 1C, 14/12: o
    // `useFamiliaCarregada` não reavaliava e os cartões ficavam na Geist para sempre).
    for (const { rotulo, familia } of NOVAS.filter((f) => ['Bloco', 'Gótica', 'Pincel'].includes(f.rotulo))) {
      expect(familia).not.toBe(fontes.negrito);
      await expect(grupo.getByRole('radio', { name: `Equipe Fictícia, fonte ${rotulo}` }).getByText('Equipe Fictícia', { exact: true })).toHaveCSS('font-family', familia);
    }

    for (const { valor, rotulo, familia } of NOVAS) {
      const opcao = grupo.getByRole('radio', { name: `Equipe Fictícia, fonte ${rotulo}` });
      await opcao.click();
      await expect(opcao).toHaveAttribute('aria-checked', 'true');
      await expect(nomeNoEmail(page)).toHaveCSS('font-family', familia);
      await expect(page.getByTestId('previa-de-entrar').getByText('Equipe Fictícia', { exact: true })).toHaveCSS('font-family', familia);
      await salvarERecarregar(page);
      expect(pedidos.filter((p) => p.metodo === 'PUT').at(-1)?.corpo).toMatchObject({ fonteTitulo: valor });
      await expect(page.getByRole('radiogroup', { name: 'Fonte do nome' }).getByRole('radio', { name: `Equipe Fictícia, fonte ${rotulo}` })).toHaveAttribute('aria-checked', 'true');
      await expect(nomeNoEmail(page)).toHaveCSS('font-family', familia);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}
