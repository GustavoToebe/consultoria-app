import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse } from '../src/api/tipos';
import { CONSULTORIA, erroApi, json, rotasDaConsultoria, TREINADOR, type ConsultoriaFalsa } from './api-falsa';
import {
  abrirAjustes, abrirConfiguracoes, abrirModelo, abrirPasta, cartaoDoModo, contaDoModo, conteudo, iniciarContaDoModo, novoNaPasta, radioDoModo,
} from './modo-simples.dados';

/**
 * Modo do editor na conta e padrão da consultoria (`docs/planos/modo-simples-padrao-e-conta.md`): a preferência da conta vinda
 * do `GET /eu` vale no editor; o padrão Simples da consultoria abre o editor no Simples e pré-marca o "Novo treino" (com o
 * selo "Recomendado"); escolher em Aparência e preferências manda o `PUT /eu/modo-do-editor` e o "Restaurar padrão" manda
 * nulo (P5); a escolha feita com a API fora do ar não se perde (3.2); o cartão "Editor de treino" só aparece ao administrador
 * com `MARCA_ALTERAR` e grava o padrão pelo `PUT /consultoria/marca` com os demais campos como estão (3.3). Só dados fictícios.
 * Escolher o modo DENTRO do editor não grava nada (D16): o PUT sai pelo "Novo treino" com "Usar este modo nos próximos
 * treinos" (`novo-treino-modo.spec.ts`) e por Aparência e preferências (aqui).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const preferencias = (page: Page) => page.evaluate((u) => localStorage.getItem(`treinos:${u}:preferencias`) ?? '', TREINADOR.id);

test('a preferência da conta vinda do servidor vale no editor, sem PUT de volta', async ({ page }) => {
  iniciarContaDoModo(page, 'SIMPLES');
  const { api } = await abrirModelo(page, { largura: 1280, conteudo: conteudo() });
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  await expect.poll(() => preferencias(page)).toContain('"modoDoEditor":"SIMPLES"');
  expect(contaDoModo(page)?.envios).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('padrão da consultoria Simples: o editor abre no Simples e o "Novo treino" pré-marca o Simples com o selo', async ({ page }) => {
  const modelo = await abrirModelo(page, { largura: 1280, conteudo: conteudo(), padrao: 'SIMPLES' });
  await expect(radioDoModo(page, 'Simples')).toBeChecked();
  const { api, pasta } = await abrirPasta(page, 390, 'CLARO', {}, 'SIMPLES');
  const folha = await novoNaPasta(page, pasta);
  await expect(cartaoDoModo(folha, 'Simples')).toBeChecked();
  await expect(cartaoDoModo(folha, 'Simples')).toHaveAccessibleName(/^Simples, recomendado\. /);
  await expect(folha.getByText('Recomendado', { exact: true })).toBeVisible();
  expect(contaDoModo(page)?.envios).toEqual([]);
  expect(modelo.api.errosDaPagina).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

const grupoDoModo = (page: Page) => page.getByRole('radiogroup', { name: 'Modo do editor de treino' });

for (const largura of [390, 1280]) {
  test(`Aparência: escolher manda o PUT da conta e "Restaurar padrão" manda nulo e volta ao padrão da consultoria (${largura}px)`, async ({ page }) => {
    const api = await abrirAjustes(page, largura, null, 'SIMPLES');
    const padrao = grupoDoModo(page).getByRole('radio', { name: 'Usar o padrão da consultoria (Simples)', exact: true });
    await expect(padrao).toBeChecked();
    await grupoDoModo(page).getByRole('radio', { name: 'Avançado', exact: true }).click();
    await expect.poll(() => contaDoModo(page)?.envios).toEqual(['AVANCADO']);

    await page.getByRole('button', { name: 'Restaurar padrão' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Restaurar as preferências?' });
    await expect(painel.getByText(/O modo do editor de treino volta a seguir o padrão da consultoria \(Simples\), na sua conta e em todos os aparelhos\.$/)).toBeVisible();
    await painel.getByRole('button', { name: 'Restaurar', exact: true }).click();
    await expect(padrao).toBeChecked();
    await expect.poll(() => contaDoModo(page)?.envios).toEqual(['AVANCADO', null]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('3.2: a escolha feita com a API fora do ar fica no aparelho e sai antes de o valor do servidor valer', async ({ page }) => {
  const api = await abrirAjustes(page, 1280, 'AVANCADO', 'AVANCADO');
  const conta = contaDoModo(page)!;
  await expect(grupoDoModo(page).getByRole('radio', { name: 'Avançado', exact: true })).toBeChecked();
  conta.foraDoAr = true;
  await grupoDoModo(page).getByRole('radio', { name: 'Simples', exact: true }).click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/eu/modo-do-editor').length).toBe(1);

  // Recarrega ainda fora do ar: o `GET /eu` traz o Avançado, mas a pendência vale.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(grupoDoModo(page).getByRole('radio', { name: 'Simples', exact: true })).toBeChecked();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/eu/modo-do-editor').length).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(300);
  await expect(grupoDoModo(page).getByRole('radio', { name: 'Simples', exact: true })).toBeChecked();
  expect(conta.modo).toBe('AVANCADO');

  // Volta a API: o PUT sai e a conta termina com o Simples (o `GET /eu` desta abertura ainda dizia Avançado).
  conta.foraDoAr = false;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect.poll(() => conta.modo).toBe('SIMPLES');
  await expect(grupoDoModo(page).getByRole('radio', { name: 'Simples', exact: true })).toBeChecked();
  expect(conta.envios).toEqual(['SIMPLES']);
  expect(api.errosDaPagina).toEqual([]);
});

// ---- Cartão "Editor de treino" em Configurações ----

const DA_CONSULTORIA: ConsultoriaResponse = {
  ...CONSULTORIA,
  versao: 4,
  diasAtualizacaoPadrao: 15,
  whatsapp: '(11) 90000-0000',
  emailRemetenteNome: 'Consultoria Fictícia',
  emailResponderPara: 'contato@exemplo.invalid',
  modoDoEditor: 'AVANCADO',
};

const navDasConfiguracoes = (page: Page) => page.getByRole('navigation', { name: 'Configurações' });

test('o cartão "Editor de treino" só aparece ao administrador com MARCA_ALTERAR', async ({ page }) => {
  const api = await abrirConfiguracoes(page, 1280, { marcaAlterar: true, administrador: true }, '/treinador/configuracoes');
  await expect(navDasConfiguracoes(page).getByRole('link', { name: 'Editor de treino', exact: true })).toBeVisible();
  for (const [marcaAlterar, administrador] of [[false, true], [true, false]] as const) {
    const outra = await page.context().newPage();
    const semCartao = await abrirConfiguracoes(outra, 1280, { marcaAlterar, administrador }, '/treinador/configuracoes');
    await expect(navDasConfiguracoes(outra).getByRole('link', { name: 'Meus dados', exact: true })).toBeVisible();
    await expect(navDasConfiguracoes(outra).getByRole('link', { name: 'Editor de treino', exact: true })).toHaveCount(0);
    expect(semCartao.errosDaPagina).toEqual([]);
    await outra.close();
  }
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`"Editor de treino" grava o padrão pelo PUT da marca, com os demais campos como estão (${largura}px)`, async ({ page }) => {
    const estado: ConsultoriaFalsa = { consultoria: { ...DA_CONSULTORIA } };
    const api = await abrirConfiguracoes(page, largura, { marcaAlterar: true, administrador: true, rotas: rotasDaConsultoria(estado) }, '/treinador/configuracoes/editor-de-treino');
    await expect(page.getByRole('heading', { name: 'Editor de treino', level: 1 })).toBeVisible();
    const grupo = page.getByRole('radiogroup', { name: 'Modo padrão do editor de treino' });
    await expect(grupo.getByRole('radio', { name: 'Avançado', exact: true })).toBeChecked();
    await expect(page.getByText(/^Vale para quem ainda não escolheu o próprio modo\./)).toBeVisible();

    await grupo.getByRole('radio', { name: 'Simples', exact: true }).click();
    await expect(page.getByText('Padrão do editor de treino salvo.', { exact: true })).toBeVisible();
    await expect(grupo.getByRole('radio', { name: 'Simples', exact: true })).toBeChecked();
    const puts = api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca');
    expect(puts).toHaveLength(1);
    expect(puts[0].corpo).toMatchObject({
      modoDoEditor: 'SIMPLES', versao: 4, nome: CONSULTORIA.marca.nome, corPrimaria: CONSULTORIA.marca.corPrimaria, diasAtualizacaoPadrao: 15,
      whatsapp: '(11) 90000-0000', emailRemetenteNome: 'Consultoria Fictícia', emailResponderPara: 'contato@exemplo.invalid', metaDoPeso: 'REDUZIR',
    });
    expect(estado.consultoria).toMatchObject({ modoDoEditor: 'SIMPLES', whatsapp: '(11) 90000-0000', versao: 5 });
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('"Editor de treino": erro ao gravar mostra a mensagem e mantém o gravado; erro ao ler oferece tentar de novo', async ({ page }) => {
  let falhasNaLeitura = 1;
  const api = await abrirConfiguracoes(page, 1280, {
    marcaAlterar: true, administrador: true, rotas: {
      'GET /consultoria': (_p, route) => (falhasNaLeitura-- > 0 ? json(route, erroApi(503, 'Serviço indisponível. Tente de novo.').corpo, 503) : json(route, DA_CONSULTORIA)),
      'PUT /consultoria/marca': erroApi(503, 'Não foi possível salvar agora. Tente de novo.'),
    },
  }, '/treinador/configuracoes/editor-de-treino');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  const grupo = page.getByRole('radiogroup', { name: 'Modo padrão do editor de treino' });
  await expect(grupo.getByRole('radio', { name: 'Avançado', exact: true })).toBeChecked();
  await grupo.getByRole('radio', { name: 'Simples', exact: true }).click();
  await expect(page.getByText('Não foi possível salvar agora. Tente de novo.')).toBeVisible();
  await expect(grupo.getByRole('radio', { name: 'Avançado', exact: true })).toBeChecked();
  expect(api.errosDaPagina).toEqual([]);
});
