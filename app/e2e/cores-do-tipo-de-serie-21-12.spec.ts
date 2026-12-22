import { expect, test, type Page } from '@playwright/test';
import type { Configuracao, Receita } from '../src/api/tipos';
import { COR_DO_TIPO_LIGADA } from '../src/dominio/coresDeSerie';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Cor do tipo de série (21/12, `docs/planos/cores-e-acessibilidade-21-12.md`, passo 5): no tipo aberto da metodologia, as
 * cores prontas e a "Personalizada" (com a trava de contraste: a cor recusada mostra o motivo e não entra), a prévia no claro
 * e no escuro, "Voltar à cor padrão" e a `cor` no corpo do tipo ao salvar. API simulada, dados fictícios. Capturas só com
 * `CAPTURAS_COR_DO_TIPO` (pasta fora do git).
 */
const ID = 'm0000000-0000-4000-8000-0000000000c1';
const CAPTURAS = process.env.CAPTURAS_COR_DO_TIPO;

async function metodologia(page: Page, tema: 'CLARO' | 'ESCURO', falharAoSalvar = false, comExtra = false) {
  const conteudo: Configuracao = structuredClone(CONFIGURACAO_PADRAO);
  // Tipo do treinador com papel "Outro" e código fora dos cinco padrão: o único caso sem cor padrão.
  if (comExtra) conteudo.tipos.push({ codigo: 'EXTRA_FICTICIO', nome: 'Extra', papel: 'OUTRO', repeticoes: null, cargaPadrao: null, esforcoPadrao: null, regraPercentuais: null, explicacao: null });
  let atual: Receita = { id: ID, tipo: 'METODOLOGIA', origem: 'CONSULTORIA', nome: 'Metodologia fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo };
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /receitas/${ID}`]: (_p, route) => json(route, atual),
    'GET /receitas': (_p, route) => json(route, [atual]),
    [`PUT /receitas/${ID}`]: (p, route) => {
      if (falharAoSalvar) return json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falha fictícia.' }, 500);
      atual = { ...atual, ...p.corpo as Receita, versao: atual.versao + 1 };
      return json(route, atual);
    },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return { ...api, salvo: () => atual.conteudo as Configuracao };
}

const ws = (salvo: Configuracao) => salvo.tipos.find((t) => t.codigo === 'WORKING');
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Com a chave desligada o seletor não existe; os testes dele voltam sozinhos quando ela ligar.
for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`cor do tipo: chave desligada esconde o seletor (${largura}px)`, async ({ page }) => {
    test.skip(COR_DO_TIPO_LIGADA, 'Chave ligada: valem os testes do seletor.');
    await page.setViewportSize({ width: largura, height: 900 });
    await metodologia(page, 'CLARO');
    await page.getByRole('button', { name: 'WS, recolhido', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Prescrição padrão', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cor', exact: true })).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'Cor do tipo WS', exact: true })).toHaveCount(0);
    expect(await semRolagemLateral(page)).toBe(true);
    await page.getByRole('heading', { name: 'Explicação', exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cor-do-tipo-escondida-${largura}.png`, fullPage: true });
  });
}

test.describe('com o seletor ligado', () => {
  test.skip(!COR_DO_TIPO_LIGADA, 'Chave desligada até a OTA tolerante (`COR_DO_TIPO_LIGADA`).');

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`cor do tipo: pronta, recusada, padrão e salva (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width: largura, height: 900 });
      const api = await metodologia(page, tema);
      await page.getByRole('button', { name: 'WS, recolhido', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Cor', exact: true })).toBeVisible();
      const grupo = page.getByRole('radiogroup', { name: 'Cor do tipo WS', exact: true });
      // Sem cor: nenhuma pronta escolhida, a padrão do papel e sem "Voltar à cor padrão".
      await expect(grupo.getByRole('radio', { checked: true })).toHaveCount(0);
      await expect(page.getByText('Usando a cor padrão deste tipo.', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Voltar à cor padrão' })).toHaveCount(0);
      // Prévia no claro e no escuro.
      const previa = page.getByRole('group', { name: 'Prévia da cor no tema claro e no escuro' }).first();
      await expect(previa.getByText('Claro', { exact: true })).toBeVisible();
      await expect(previa.getByText('Escuro', { exact: true })).toBeVisible();

      // Uma pronta.
      await grupo.getByRole('radio', { name: 'Verde', exact: true }).click();
      await expect(grupo.getByRole('radio', { name: 'Verde', exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('button', { name: 'Voltar à cor padrão' })).toBeVisible();

      // Personalizada recusada pela trava: o motivo aparece e a cor do tipo não muda.
      await grupo.getByRole('radio', { name: /^Personalizada/ }).click();
      const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
      await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#FDE68A');
      await expect(seletor.getByText('Cor muito clara: escolha um tom mais escuro.', { exact: true })).toBeVisible();
      await seletor.getByRole('button', { name: 'Usar a cor #FDE68A' }).click();
      await expect(seletor).toHaveCount(0);
      await expect(page.getByText('#FDE68A não foi usada: Cor muito clara: escolha um tom mais escuro.', { exact: true })).toBeVisible();
      await expect(grupo.getByRole('radio', { name: 'Verde', exact: true })).toHaveAttribute('aria-checked', 'true');

      // Personalizada aceita.
      await grupo.getByRole('radio', { name: /^Personalizada/ }).click();
      await seletor.getByRole('textbox', { name: 'Código HEX' }).fill('#5B21B6');
      await seletor.getByRole('button', { name: 'Usar a cor #5B21B6' }).click();
      await expect(grupo.getByRole('radio', { name: 'Personalizada. #5B21B6', exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText(/não foi usada:/)).toHaveCount(0);
      expect(await semRolagemLateral(page)).toBe(true);
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cor-do-tipo-${largura}-${tema.toLowerCase()}.png`, fullPage: true });

      await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
      expect(ws(api.salvo())?.cor).toBe('#5B21B6');

      // Salvar recarrega o modelo e os tipos voltam a nascer fechados (18/11): reabre, já com a cor que o servidor guardou.
      await page.getByRole('button', { name: 'WS, recolhido', exact: true }).click();
      await expect(grupo.getByRole('radio', { name: 'Personalizada. #5B21B6', exact: true })).toHaveAttribute('aria-checked', 'true');

      // Voltar à cor padrão limpa a cor (nulo no corpo).
      await page.getByRole('button', { name: 'Voltar à cor padrão' }).click();
      await expect(page.getByText('Usando a cor padrão deste tipo.', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(2);
      expect(ws(api.salvo())?.cor ?? null).toBeNull();
    });
  }
}

test('cor do tipo: erro da API ao salvar não perde a cor escolhida (1280px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await metodologia(page, 'CLARO', true);
  await page.getByRole('button', { name: 'WS, recolhido', exact: true }).click();
  const grupo = page.getByRole('radiogroup', { name: 'Cor do tipo WS', exact: true });
  await grupo.getByRole('radio', { name: 'Azul', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
  await expect(grupo.getByRole('radio', { name: 'Azul', exact: true })).toHaveAttribute('aria-checked', 'true');
});

test('cor do tipo: tipo do treinador com papel "Outro" fica neutro e diz como escolher (390px)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await metodologia(page, 'ESCURO', false, true);
  await page.getByRole('button', { name: 'Extra, recolhido', exact: true }).click();
  await expect(page.getByText('Sem cor padrão: escolha uma ou deixe o selo neutro.', { exact: true })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Cor do tipo Extra', exact: true }).getByRole('radio', { checked: true })).toHaveCount(0);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/cor-do-tipo-outro-390-escuro.png`, fullPage: true });
});
});
