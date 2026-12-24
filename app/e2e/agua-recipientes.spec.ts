import { expect, test, type Page } from '@playwright/test';

import type { PreferenciaDeAgua, PreferenciaDeAguaEnvio, RegistroAguaEnvio } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, MEUS_DADOS_VAZIOS, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Água do dia configurável (18/12, docs/planos/agua-recipientes-18-12.md): o recipiente do aluno (um só, desde 19/12) em Conta › Aparência e
 * preferências, o botão dele em largura inteira e "Outro valor" (link, ml ou L) na água, ml ×
 * L na virada de 1.000, "Registros de hoje" recolhido e, aberto, com remover por toque, meta do treinador × meta do aluno, a fila sem internet e sem
 * rolagem lateral em 360, 390 e 430. Relógio fixo em 19/10/2026, 12:00 de Brasília. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FABRICA: PreferenciaDeAgua = {
  recipientes: [{ id: 'padrao-copo', nome: 'Copo', ml: 250 }],
  metaMl: null,
};

async function abrir(page: Page, largura: number, opcoes: { aguaLitros?: number | null; preferencia?: PreferenciaDeAgua; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const estado = { semRede: false, preferencia: opcoes.preferencia ?? FABRICA };
  const enviados: RegistroAguaEnvio[] = [];
  const preferencias: PreferenciaDeAguaEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    'GET /aluno/dieta': { corpo: dietaFalsa(4, opcoes.aguaLitros === undefined ? 3 : opcoes.aguaLitros) },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': { corpo: { ...MEUS_DADOS_VAZIOS, nome: 'Aluno Teste', emailDeAcesso: ALUNO.email, versao: 1 } },
    'GET /aluno/indicacao': { corpo: { link: null } },
    'GET /aluno/agua/preferencia': (_p, route) => json(route, estado.preferencia),
    'PUT /aluno/agua/preferencia': async (p, route) => {
      if (estado.semRede) return route.abort('internetdisconnected');
      const corpo = p.corpo as PreferenciaDeAguaEnvio;
      preferencias.push(corpo);
      estado.preferencia = { recipientes: corpo.recipientes, metaMl: corpo.metaMl };
      return route.fulfill({ status: 204 });
    },
    'POST /aluno/agua': async (pedido, route) => {
      if (estado.semRede) return route.abort('internetdisconnected');
      const lote = (pedido.corpo as { registros: RegistroAguaEnvio[] }).registros;
      enviados.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...opcoes.extra,
  });
  return { ...api, enviados, preferencias, estado };
}

const cartaoDaAgua = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Água de hoje' }) });
const folhaDasPreferencias = (page: Page) => page.getByRole('dialog', { name: 'Aparência e preferências' });
const blocoDaAgua = (page: Page) => folhaDasPreferencias(page).getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Água', exact: true }) });

async function abrirPreferencias(page: Page) {
  await page.goto('/aluno/conta?secao=aparencia');
  await expect(folhaDasPreferencias(page)).toBeVisible();
  const bloco = blocoDaAgua(page);
  await bloco.scrollIntoViewIfNeeded();
  return bloco;
}

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const ultimaPreferencia = (p: PreferenciaDeAguaEnvio[]) => p[p.length - 1];

for (const largura of [390, 1280]) {
  test(`recipiente único: editar (com erros), trocar e valer na água em botão de largura inteira (${largura}px)`, async ({ page }) => {
    const { preferencias, errosDaPagina } = await abrir(page, largura, {
      preferencia: { recipientes: [...FABRICA.recipientes, { id: 'antigo', nome: 'Garrafa', ml: 500 }], metaMl: null },
    });
    const bloco = await abrirPreferencias(page);
    await expect(bloco.getByText('Copo · 250 ml')).toBeVisible();
    // Dado antigo com vários vale pelo primeiro; não há como adicionar, remover nem reordenar.
    await expect(bloco.getByText('Garrafa · 500 ml')).toHaveCount(0);
    await expect(bloco.getByRole('button', { name: /^(Adicionar|Remover|Subir|Descer)/ })).toHaveCount(0);
    for (const texto of ['Escolha o copo ou a garrafa que você usa.', 'Cada toque soma esse tanto.', 'Errou? Toque no registro para remover.']) {
      await expect(bloco.getByRole('listitem').filter({ hasText: texto })).toBeVisible();
    }

    // Editar: o erro aparece junto do campo e o foco vai ao primeiro errado; corrigido, troca o recipiente.
    await bloco.getByRole('button', { name: 'Editar Copo · 250 ml' }).click();
    await bloco.getByRole('textbox', { name: 'Nome' }).fill('');
    await bloco.getByRole('textbox', { name: 'Tamanho em ml' }).fill('6000');
    await bloco.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(bloco.getByText('Dê um nome, como Copo ou Garrafa.')).toBeVisible();
    await expect(bloco.getByText('Vai até 5.000 ml (5 L).')).toBeVisible();
    await expect(bloco.getByRole('textbox', { name: 'Nome' })).toBeFocused();
    await bloco.getByRole('textbox', { name: 'Nome' }).fill('Squeeze');
    await bloco.getByRole('textbox', { name: 'Tamanho em ml' }).fill('0,75 L');
    await bloco.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(bloco.getByText('Squeeze · 750 ml')).toBeVisible();

    // Sai pela fila: um recipiente só, com o mesmo id.
    await expect.poll(() => ultimaPreferencia(preferencias)?.recipientes, { timeout: 15_000 }).toEqual([{ id: 'padrao-copo', nome: 'Squeeze', ml: 750 }]);
    expect(await semRolagemLateral(page)).toBe(true);

    // Na água, o botão do recipiente ocupa a largura inteira do cartão.
    await page.goto('/aluno/dieta');
    const cartao = cartaoDaAgua(page);
    const botao = cartao.getByRole('button', { name: 'Somar Squeeze, 750 ml' });
    await expect(botao).toBeVisible();
    await expect(cartao.getByRole('button', { name: /^Somar / })).toHaveCount(1);
    await expect(botao).toHaveText(/Squeeze 750 ml/);
    // O cartão se redesenha quando a preferência chega: mede os dois de novo até estarem na tela.
    await expect(async () => {
      const [caixaBotao, caixaCartao] = [(await botao.boundingBox())!, (await cartao.boundingBox())!];
      expect(caixaBotao.width).toBeGreaterThan(caixaCartao.width - 2 * 24 - 2);
    }).toPass();
    expect(errosDaPagina).toEqual([]);
  });
}

test('somar pelo recipiente e por "Outro valor" (link), ml × L na virada de 1.000 e remover um registro da lista recolhida', async ({ page }) => {
  const { enviados, errosDaPagina } = await abrir(page, 390);
  await page.goto('/aluno/dieta');
  const cartao = cartaoDaAgua(page);
  await cartao.getByRole('button', { name: 'Somar Copo, 250 ml' }).click();
  await expect(cartao.getByText('250 ml de 3,00 L')).toBeVisible();

  // "Outro valor" é um link discreto abaixo do botão: valida, soma em ml e em L.
  const outro = cartao.getByRole('button', { name: 'Outro valor' });
  expect((await caixaParada(outro))!.y).toBeGreaterThan((await caixaParada(cartao.getByRole('button', { name: 'Somar Copo, 250 ml' })))!.y);
  await outro.click();
  const campo = cartao.getByRole('textbox', { name: 'Quanto você tomou' });
  await campo.fill('0');
  await cartao.getByRole('button', { name: 'Somar', exact: true }).click();
  await expect(cartao.getByText('Digite um valor maior que zero.')).toBeVisible();
  await campo.fill('499');
  await campo.press('Enter');
  await expect(cartao.getByText('749 ml de 3,00 L')).toBeVisible();
  await cartao.getByRole('button', { name: 'Outro valor' }).click();
  await cartao.getByRole('textbox', { name: 'Quanto você tomou' }).fill('1');
  await cartao.getByRole('button', { name: 'Somar', exact: true }).click();
  await expect(cartao.getByText('750 ml de 3,00 L')).toBeVisible();
  // A virada: 1.250 ml já é "1,25 L".
  await cartao.getByRole('button', { name: 'Outro valor' }).click();
  await cartao.getByRole('radio', { name: 'L', exact: true }).click();
  await cartao.getByRole('textbox', { name: 'Quanto você tomou' }).fill('0,5');
  await cartao.getByRole('button', { name: 'Somar', exact: true }).click();
  await expect(cartao.getByText('1,25 L de 3,00 L')).toBeVisible();

  // "Registros de hoje": recolhido por padrão, com o resumo; aberto, a lista com remover.
  const registros = cartao.getByRole('button', { name: /^Registros de hoje/ });
  await expect(registros).toHaveText(/4 registros · último às 12:00/);
  await expect(registros).toHaveAttribute('aria-expanded', 'false');
  await expect(cartao.getByRole('button', { name: /Remover$/ })).toHaveCount(0);
  await registros.click();
  await expect(registros).toHaveAttribute('aria-expanded', 'true');
  for (const ml of ['250 ml', '499 ml', '1 ml', '500 ml']) await expect(cartao.getByRole('button', { name: `12:00, ${ml}. Remover` })).toBeVisible();
  await cartao.getByRole('button', { name: '12:00, 499 ml. Remover' }).click();
  await expect(cartao.getByText('Remover 499 ml das 12:00?')).toBeVisible();
  await cartao.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(cartao.getByText('751 ml de 3,00 L')).toBeVisible();
  // Sem aviso de desfazer.
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
  // Fechar esconde a lista.
  await registros.click();
  await expect(cartao.getByRole('button', { name: /Remover$/ })).toHaveCount(0);

  await expect.poll(() => enviados[enviados.length - 1]?.aguaMl, { timeout: 15_000 }).toBe(751);
  expect(enviados[enviados.length - 1].registros?.map((r) => r.ml)).toEqual([250, 1, 500]);
  expect(errosDaPagina).toEqual([]);
});

test('meta: a do treinador vale e diz de quem é; sem ela, o aluno define a dele nas preferências', async ({ page }) => {
  // Com "Água por dia" na dieta.
  const comTreinador = await abrir(page, 390, { aguaLitros: 3, preferencia: { ...FABRICA, metaMl: 2000 } });
  await page.goto('/aluno/dieta');
  await expect(cartaoDaAgua(page).getByText('0 ml de 3,00 L')).toBeVisible();
  await expect(cartaoDaAgua(page).getByText('Meta definida pelo seu treinador')).toBeVisible();
  const bloco = await abrirPreferencias(page);
  await expect(bloco.getByText(/^Definida pelo seu treinador\./)).toBeVisible();
  await expect(bloco.getByRole('textbox', { name: 'Minha meta por dia' })).toHaveCount(0);
  expect(comTreinador.errosDaPagina).toEqual([]);
});

test('meta do aluno sem a do treinador: definir, valer na água e tirar', async ({ page }) => {
  const { preferencias, errosDaPagina } = await abrir(page, 390, { aguaLitros: null });
  await page.goto('/aluno/dieta');
  const cartao = cartaoDaAgua(page);
  await expect(cartao.getByText('Sem meta de água')).toBeVisible();
  await expect(cartao.getByRole('progressbar')).toHaveCount(0);
  await cartao.getByRole('link', { name: 'Definir minha meta' }).click();
  const bloco = blocoDaAgua(page);
  const meta = bloco.getByRole('textbox', { name: 'Minha meta por dia' });
  await meta.scrollIntoViewIfNeeded();
  await meta.fill('12');
  await bloco.getByRole('button', { name: 'Salvar meta' }).click();
  await expect(bloco.getByText('A meta vai de 0,5 L a 10 L.')).toBeVisible();
  await meta.fill('2,5');
  await bloco.getByRole('button', { name: 'Salvar meta' }).click();
  await expect.poll(() => ultimaPreferencia(preferencias)?.metaMl, { timeout: 15_000 }).toBe(2500);

  await page.goto('/aluno/dieta');
  await expect(cartao.getByText('0 ml de 2,50 L')).toBeVisible();
  await expect(cartao.getByText('Sua meta')).toBeVisible();
  await expect(cartao.getByRole('progressbar')).toBeVisible();

  await abrirPreferencias(page);
  await bloco.getByRole('button', { name: 'Tirar minha meta' }).click();
  await expect.poll(() => ultimaPreferencia(preferencias)?.metaMl, { timeout: 15_000 }).toBeNull();
  expect(errosDaPagina).toEqual([]);
});

test('sem internet: a água e o recipiente ficam no aparelho e sincronizam quando a rede volta', async ({ page }) => {
  const { enviados, preferencias, estado, errosDaPagina } = await abrir(page, 390);
  await page.goto('/aluno/dieta');
  await expect(cartaoDaAgua(page).getByText('0 ml de 3,00 L')).toBeVisible();
  estado.semRede = true;
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await cartaoDaAgua(page).getByRole('button', { name: 'Somar Copo, 250 ml' }).click();
  await expect(cartaoDaAgua(page).getByText('250 ml de 3,00 L')).toBeVisible();
  const bloco = await abrirPreferencias(page);
  await bloco.getByRole('button', { name: 'Editar Copo · 250 ml' }).click();
  await bloco.getByRole('textbox', { name: 'Nome' }).fill('Copo grande');
  await bloco.getByRole('textbox', { name: 'Tamanho em ml' }).fill('300');
  await bloco.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(bloco.getByText('Copo grande · 300 ml')).toBeVisible();
  // Recarregar sem rede: o que foi feito continua (está no aparelho).
  await page.goto('/aluno/dieta');
  await expect(cartaoDaAgua(page).getByText('250 ml de 3,00 L')).toBeVisible();
  await expect(cartaoDaAgua(page).getByRole('button', { name: 'Somar Copo grande, 300 ml' })).toBeVisible();
  expect(enviados).toEqual([]);
  expect(preferencias).toEqual([]);

  estado.semRede = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => enviados.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(enviados[enviados.length - 1]).toMatchObject({ data: '2026-10-19', aguaMl: 250 });
  expect(enviados[enviados.length - 1].registros).toHaveLength(1);
  await expect.poll(() => preferencias.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(ultimaPreferencia(preferencias).recipientes).toEqual([{ id: 'padrao-copo', nome: 'Copo grande', ml: 300 }]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [360, 390, 430]) {
  test(`sem rolagem horizontal em ${largura} px (água com botão cheio, "Outro valor" aberto e a lista aberta; preferências com o formulário)`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, {
      preferencia: { recipientes: [{ id: 'padrao-copo', nome: 'Garrafa térmica de academia', ml: 1500 }], metaMl: null },
    });
    await page.goto('/aluno/dieta');
    const cartao = cartaoDaAgua(page);
    const botao = cartao.getByRole('button', { name: 'Somar Garrafa térmica de academia, 1,50 L' });
    await botao.click();
    await expect(cartao.getByText('1,50 L de 3,00 L')).toBeVisible();
    await cartao.getByRole('button', { name: 'Outro valor' }).click();
    await cartao.getByRole('button', { name: /^Registros de hoje/ }).click();
    await cartao.getByRole('button', { name: '12:00, 1,50 L. Remover' }).click();
    await expect(cartao.getByText('Remover 1,50 L das 12:00?')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    const caixa = (await caixaParada(cartao))!;
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura + 1);
    const caixaBotao = (await caixaParada(botao))!;
    expect(caixaBotao.width).toBeGreaterThan(caixa.width - 2 * 24 - 2);
    expect(caixaBotao.x + caixaBotao.width).toBeLessThanOrEqual(caixa.x + caixa.width + 1);

    const bloco = await abrirPreferencias(page);
    await bloco.getByRole('button', { name: 'Editar Garrafa térmica de academia · 1,50 L' }).click();
    await expect(bloco.getByRole('textbox', { name: 'Nome' })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    const folha = folhaDasPreferencias(page);
    expect(await folha.evaluate((el) => [el, ...el.querySelectorAll('div')].filter((d) => /auto|scroll/.test(getComputedStyle(d).overflowX)).every((d) => d.scrollWidth <= d.clientWidth + 1))).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}
