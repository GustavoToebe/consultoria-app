import { expect, test, type Page } from '@playwright/test';
import type { Configuracao, Receita } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirRota, RESOLUCOES } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { medirFaixasInternas } from './sem-faixa-vazia/faixas';
import { limiteDeSobra, medirSobra, vazaParaOLado } from './sem-faixa-vazia/medida';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';
import { caixaParada } from './layoutEstavel';

/**
 * Editor do tipo de série na metodologia (11/12, `docs/planos/editor-tipo-de-serie-11-12.md`): blocos com título, código
 * num selo de leitura, prévia da explicação, prescrição padrão em frase com o resumo ao vivo e a tabela de percentuais por
 * quantidade. Só a organização mudou: os valores gravados são os mesmos. API simulada, dados fictícios.
 */
const ID = 'm0000000-0000-4000-8000-0000000000a1';
const CAPTURAS = process.env.CAPTURAS_TIPO_DE_SERIE;

async function metodologia(page: Page, tema?: 'CLARO' | 'AREIA' | 'ESCURO') {
  let atual: Receita = { id: ID, tipo: 'METODOLOGIA', origem: 'CONSULTORIA', nome: 'Metodologia fictícia', descricao: null, pastaId: null, ordem: 1, versao: 1,
    conteudo: structuredClone(CONFIGURACAO_PADRAO) };
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /receitas/${ID}`]: (_p, route) => json(route, atual),
    'GET /receitas': (_p, route) => json(route, [atual]),
    [`PUT /receitas/${ID}`]: (p, route) => { atual = { ...atual, ...p.corpo as Receita, versao: atual.versao + 1 }; return json(route, atual); },
  });
  await page.goto(`/treinador/planejamento/modelo/${ID}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return { ...api, salvo: () => atual.conteudo as Configuracao };
}

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const resumo = (page: Page) => page.getByText(/^Séries novas:/).locator('xpath=..');

for (const largura of [390, 1280]) {
  test(`tipo de série: identificação, código, prévia e prescrição padrão em frase (${largura}px)`, async ({ page }) => {
    // Fluxo longo (editar, salvar e recarregar): o triplo do tempo padrão.
    test.slow();
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await metodologia(page);
    // Recolhido: nome, papel e a prescrição padrão num selo.
    const aquecimento = page.getByRole('button', { name: 'Aquecimento, recolhido', exact: true });
    await expect(aquecimento.getByText('Aquecimento', { exact: true }).last()).toBeVisible();
    await expect(page.getByText('10–15 reps', { exact: true })).toBeVisible();
    await aquecimento.click();
    // Blocos com título de verdade.
    for (const titulo of ['Identificação', 'Explicação', 'Prescrição padrão']) await expect(page.getByRole('heading', { name: titulo, exact: true })).toBeVisible();
    // Código: selo de leitura, sem campo; a explicação dele fica no ⓘ.
    await expect(page.getByText('Código: WARM_UP', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Código' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Sobre o código', exact: true }).click();
    await expect(page.getByText(/^O código é gerado quando o tipo é criado e não muda mais/)).toBeVisible();
    // Nome e papel.
    await page.getByRole('textbox', { name: 'Nome do tipo', exact: true }).fill('Aquecimento leve');
    await expect(page.getByRole('button', { name: 'Aquecimento leve, aberto', exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Outro', exact: true }).click();
    await page.getByRole('radio', { name: 'Aquecimento', exact: true }).click();
    // Prévia: o selo com o nome e a explicação, ao vivo.
    const previa = page.getByRole('group', { name: 'Prévia: como o aluno vê' });
    await expect(previa.getByText('Aquecimento leve', { exact: true })).toBeVisible();
    await page.getByRole('textbox', { name: 'Explicação para o aluno', exact: true }).fill('Série leve fictícia para preparar.');
    await expect(previa.getByText('Série leve fictícia para preparar.', { exact: true })).toBeVisible();
    await expect(page.getByText('34/500', { exact: true })).toBeVisible();
    // Resumo ao vivo da prescrição padrão.
    await expect(resumo(page)).toHaveText(/Séries novas:\s*10–15 reps · sem sugestão de carga/);
    const carga = page.getByRole('radiogroup', { name: 'Carga padrão', exact: true });
    await carga.getByRole('radio', { name: '% da WS', exact: true }).click();
    await page.getByRole('textbox', { name: 'Mínimo (%)', exact: true }).fill('50');
    await page.getByRole('textbox', { name: 'Máximo (%)', exact: true }).fill('60');
    await expect(resumo(page)).toHaveText(/Séries novas:\s*10–15 reps · 50–60% da WS/);
    await page.getByRole('textbox', { name: 'Reps mín.', exact: true }).fill('12');
    // Aquecimento não leva esforço (decisão de 23/12): o tipo não oferece RIR.
    await expect(page.getByRole('button', { name: /^RIR padrão/ })).toHaveCount(0);
    await expect(resumo(page)).toHaveText(/Séries novas:\s*12–15 reps · 50–60% da WS/);
    await expect(resumo(page)).not.toHaveText(/RIR/);
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/aquecimento-${largura}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    expect(api.salvo().tipos[0]).toMatchObject({
      codigo: 'WARM_UP', nome: 'Aquecimento leve', papel: 'AQUECIMENTO', explicacao: 'Série leve fictícia para preparar.', repeticoes: { min: 12, max: 15 },
      cargaPadrao: { modo: 'PERCENTUAL_WS', percentualMin: 50, percentualMax: 60 }, esforcoPadrao: null,
    });
    // Recarregar mostra os mesmos valores.
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('12–15 reps · 50–60% da WS', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Aquecimento leve, recolhido', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Reps mín.', exact: true })).toHaveValue('12');
    await expect(page.getByRole('textbox', { name: 'Máximo (%)', exact: true })).toHaveValue('60');
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`tipo de série: tabela de percentuais por quantidade (${largura}px)`, async ({ page }) => {
    // Fluxo longo (editar, salvar e recarregar): o triplo do tempo padrão.
    test.slow();
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await metodologia(page);
    await page.getByRole('button', { name: 'FS, recolhido', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Regra de percentuais por quantidade', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Como funciona', exact: true }).click();
    // "Como funciona" na lista com ícones (14/12): uma ideia por item.
    await expect(page.getByText('Máximo vazio = percentual único.', { exact: true })).toBeVisible();
    await expect(page.getByText('Vale quando a série está em percentual.', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Exemplo: com a regra de 3 séries/)).toBeVisible();
    // Uma linha por quantidade, com o resultado ao vivo no fim.
    const linha = (n: string) => page.getByRole('group', { name: n, exact: true });
    // No PC (item de ~400 px), as células formam colunas sob "1ª (%)", "2ª (%)"…; no celular, quebram linha com o "1ª" à frente.
    const coluna = page.getByText('1ª (%)', { exact: true });
    if (largura === 1280) {
      await expect(coluna).toBeVisible();
      for (const n of ['1 série', '2 séries', '3 séries']) {
        const [x, celula] = [(await caixaParada(coluna))?.x, (await caixaParada(page.getByRole('textbox', { name: `${n} · 1ª mín. (%)`, exact: true })))?.x];
        expect(Math.abs((x ?? 0) - (celula ?? -99))).toBeLessThanOrEqual(4);
      }
      await expect(page.getByText('3ª (%)', { exact: true })).toBeVisible();
    } else {
      await expect(coluna).toHaveCount(0);
    }
    await expect(linha('3 séries').getByText('50% · 70% · 85–90% da WS', { exact: true })).toBeVisible();
    await expect(linha('2 séries').getByText('70% · 85–90% da WS', { exact: true })).toBeVisible();
    // Editar uma célula e esvaziar um máximo (percentual único).
    await page.getByRole('textbox', { name: '3 séries · 1ª mín. (%)', exact: true }).fill('55');
    await page.getByRole('textbox', { name: '3 séries · 3ª máx. (%)', exact: true }).fill('');
    await expect(linha('3 séries').getByText('55% · 70% · 85% da WS', { exact: true })).toBeVisible();
    // Máximo menor que o mínimo: a célula fica marcada e a mensagem de hoje aparece junto dela.
    const maximo = page.getByRole('textbox', { name: '2 séries · 1ª máx. (%)', exact: true });
    await maximo.fill('60');
    await expect(maximo).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('textbox', { name: '2 séries · 2ª máx. (%)', exact: true })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(linha('2 séries').getByText('Preencha todas as faixas da regra: de 1 a 200%, com máximo maior ou igual ao mínimo.', { exact: true })).toBeVisible();
    await maximo.fill('75');
    await expect(maximo).not.toHaveAttribute('aria-invalid', 'true');
    // Remover pede confirmação; "Manter" não remove.
    await page.getByRole('button', { name: 'Remover a regra de 1 série', exact: true }).click();
    await page.getByRole('button', { name: 'Manter regra', exact: true }).click();
    await expect(linha('1 série')).toBeVisible();
    await page.getByRole('button', { name: 'Remover a regra de 1 série', exact: true }).click();
    await page.getByRole('button', { name: 'Remover regra', exact: true }).click();
    await expect(linha('1 série')).toHaveCount(0);
    // A próxima quantidade livre é a 1; depois dela, a 4.
    await page.getByRole('button', { name: 'Regra para 1 série', exact: true }).click();
    await page.getByRole('textbox', { name: '1 série · 1ª mín. (%)', exact: true }).fill('80');
    await page.getByRole('button', { name: 'Regra para 4 séries', exact: true }).click();
    for (const [i, v] of ['40', '55', '70', '85'].entries()) await page.getByRole('textbox', { name: `4 séries · ${i + 1}ª mín. (%)`, exact: true }).fill(v);
    await expect(linha('4 séries').getByText('40% · 55% · 70% · 85% da WS', { exact: true })).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/fs-tabela-${largura}.png`, fullPage: true });
    // Carga fixa ou sem sugestão: a tabela some (a regra fica guardada) e uma linha apagada diz por quê.
    const carga = page.getByRole('radiogroup', { name: 'Carga padrão', exact: true });
    await carga.getByRole('radio', { name: 'Carga fixa (kg)', exact: true }).click();
    await page.getByRole('textbox', { name: 'Peso da carga fixa padrão (kg)', exact: true }).fill('20');
    await expect(page.getByRole('button', { name: /^Regra para \d+ séries?$/ })).toHaveCount(0);
    await expect(page.getByText(/^Vale só com a carga padrão em “% da WS”\./)).toBeVisible();
    await expect(resumo(page)).toHaveText(/Séries novas:\s*3–5 reps · 20 kg/);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/fs-carga-fixa-${largura}.png`, fullPage: true });
    await carga.getByRole('radio', { name: 'Sem sugestão de carga', exact: true }).click();
    await expect(page.getByRole('textbox', { name: /^\d+ séries? · 1ª mín\. \(%\)$/ })).toHaveCount(0);
    await expect(resumo(page)).toHaveText(/Séries novas:\s*3–5 reps · sem sugestão de carga/);
    await carga.getByRole('radio', { name: '% da WS', exact: true }).click();
    await page.getByRole('textbox', { name: 'Mínimo (%)', exact: true }).fill('85');
    await expect(page.getByRole('textbox', { name: '4 séries · 4ª mín. (%)', exact: true })).toHaveValue('85');
    await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT').length).toBe(1);
    const fs = api.salvo().tipos.find((t) => t.codigo === 'FEEDER')!;
    expect(fs.regraPercentuais).toEqual({
      '1': [{ min: 80, max: null }],
      '2': [{ min: 70, max: 75 }, { min: 85, max: 90 }],
      '3': [{ min: 55, max: null }, { min: 70, max: null }, { min: 85, max: null }],
      '4': [{ min: 40, max: null }, { min: 55, max: null }, { min: 70, max: null }, { min: 85, max: null }],
    });
    // Recarregar mostra os mesmos valores.
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'FS, recolhido', exact: true }).click();
    await expect(page.getByRole('textbox', { name: '2 séries · 1ª máx. (%)', exact: true })).toHaveValue('75');
    await expect(linha('3 séries').getByText('55% · 70% · 85% da WS', { exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

// Conferência visual nos três temas (só com `CAPTURAS_TIPO_DE_SERIE`): o FS aberto em 390 e 1280.
for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
  for (const largura of [390, 1280]) {
    test(`tipo de série: captura no tema ${tema.toLowerCase()} (${largura}px)`, async ({ page }) => {
      test.skip(!CAPTURAS, 'só gera captura com CAPTURAS_TIPO_DE_SERIE');
      // Alta o bastante para o tipo aberto caber inteiro (a página rola por dentro e a captura de página cheia não a segue).
      await page.setViewportSize({ width: largura, height: 2600 });
      const api = await metodologia(page, tema);
      await page.getByRole('button', { name: 'FS, recolhido', exact: true }).click();
      await page.getByRole('textbox', { name: '2 séries · 1ª máx. (%)', exact: true }).fill('60');
      await page.screenshot({ path: `${CAPTURAS}/fs-${tema.toLowerCase()}-${largura}.png`, fullPage: true });
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

// O teste-guarda "sem faixa vazia" com um tipo aberto (o FS, com a tabela): a entrada da Metodologia no guarda abre tudo recolhido.
const ROTA = ROTAS_DO_PAINEL.find((r) => r.nome === 'Modelo · Metodologia')!;
for (const resolucao of RESOLUCOES) {
  test(`sem faixa vazia com o FS aberto · ${resolucao.nome}`, async ({ page }) => {
    const falhas: string[] = [];
    for (const recolhido of [false, true]) {
      const pagina = recolhido ? await page.context().newPage() : page;
      const api = await abrirRota(pagina, ROTA, resolucao, recolhido);
      await pagina.getByRole('button', { name: 'FS, recolhido', exact: true }).click();
      await expect(pagina.getByRole('heading', { name: 'Regra de percentuais por quantidade', exact: true })).toBeVisible();
      await pagina.waitForTimeout(500);
      const menu = recolhido ? 'recolhido' : 'aberto';
      const medida = await medirSobra(pagina);
      if (!medida) falhas.push(`menu ${menu}: nada desenhado`);
      else if (medida.esquerda > limiteDeSobra(medida.area) || medida.direita > limiteDeSobra(medida.area)) falhas.push(`menu ${menu}: sobra ${medida.esquerda}/${medida.direita}`);
      const vaza = await vazaParaOLado(pagina);
      if (vaza) falhas.push(`menu ${menu}: ${vaza}`);
      for (const f of (await medirFaixasInternas(pagina))?.faixas ?? []) falhas.push(`menu ${menu}: faixa vazia de ${f.largura} × ${f.altura} a ${f.esquerda} px`);
      for (const c of await medirColunasQueAcabamCedo(pagina)) falhas.push(`menu ${menu}: coluna de ${c.largura} px acaba ${c.sobra} px antes da base de ${c.conteiner}`);
      if (CAPTURAS) await pagina.screenshot({ path: `${CAPTURAS}/guarda-${resolucao.largura}-${menu}.png`, fullPage: true });
      expect(api.errosDaPagina).toEqual([]);
      if (recolhido) await pagina.close();
    }
    expect(falhas).toEqual([]);
  });
}
