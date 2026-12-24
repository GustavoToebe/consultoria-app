import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { ALUNO_ID, detalhe, DIETA, ERGOGENICOS, MODELO_DIETA, MODELO_REFEICAO, MODELOS, PLANO_ID, POR_DIA } from './modo-somente-leitura-dieta.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Modo somente leitura (Frente 4, `docs/planos/modo-somente-leitura.md`), passo 4: a visualização da dieta do aluno em
 * `/treinador/dietas/:id` e dos modelos de dieta e de refeição em `/treinador/planejamento/modelo/:id`. Desde 15/12 é o
 * próprio editor em leitura: Configuração do plano recolhida, em duas colunas (1024 px em diante) a lista à esquerda com a
 * refeição ou o complemento escolhido no centro e, da faixa larga, o Total do dia à direita; empilhado, as refeições abertas
 * e os complementos em cartões. Mostra o rascunho
 * atual inteiro (D10: variações, refeições, opções, alimentos com quantidade, total do dia, complementos), com o selo
 * "Somente leitura" e nenhum controle de escrita; "Editar" só com DIETA_ALTERAR (modelo: MODELO_ALTERAR); o PDF do
 * rascunho sai sem salvar (R1); Outros (medicação e ergogênicos) só com ERGOGENICO_LER, e só o que a API mandou (R2).
 * Só dados fictícios.
 */

const SO_VER = [...PERMISSOES_TREINADOR, 'DIETA_LER'];
const EDITA = [...SO_VER, 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER'];

// Fora o refresh da sessão (a API falsa o recusa ao abrir).
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);
const biblioteca = (pedidos: PedidoFalso[]) => pedidos.filter((p) => /^\/(ergogenicos|alimentos)(\?|$)/.test(p.caminho)).map((p) => p.caminho);

async function contarImpressoes(page: Page) {
  // `window.print` só conta: o diálogo do navegador não abre no teste.
  await page.addInitScript(() => {
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  });
}

async function abrir(page: Page, permissoes: string[], plano: PlanoDetalhe<ConteudoDieta> = detalhe(DIETA)) {
  await contarImpressoes(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos/fatores': { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: (_p, route) => json(route, plano),
    [`GET /planos-dieta/${PLANO_ID}/versoes/1`]: { corpo: { id: 'v0000000-0000-4000-8000-0000000000f4', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia', inicio: '2026-11-02', fim: '2026-11-29', publicadoEm: '2026-11-01T12:00:00Z', conteudo: plano.rascunho } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Dieta de Aluna Fictícia' })).toBeVisible();
  return api;
}

const cartaoDaRefeicao = (page: Page, nome: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: nome, exact: true }) });

/** Em duas colunas só a refeição ou o complemento escolhido aparece: escolhe na lista. Empilhado, tudo já está à vista. */
async function escolher(page: Page, largura: number, nome: RegExp) {
  if (largura >= 1024) await page.getByTestId('coluna-lista-dieta').getByRole('button', { name: nome }).click();
}
const abrirConfiguracao = (page: Page) => page.getByRole('button', { name: /^Configuração do plano/ }).click();

async function semEscrita(page: Page) {
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.getByTestId('alca-de-arraste')).toHaveCount(0);
  for (const nome of [/^Adicionar/, /^Excluir/, /^Mais ações/, /^Arrastar/, /^Salvar/, /^Publicar/, /^Validar/, /^Desfazer/, /^Novo alimento/, /^Item manual/, /^Nova opção/, /^Nova variação/, /^Modelos prontos/]) {
    await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  }
}

for (const largura of [390, 1280]) {
  test.describe(`visualização da dieta em ${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('quem só vê: o rascunho inteiro, com o selo "Somente leitura", sem Outros (R2) e nenhum controle de escrita', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      // A estrutura do editor: lista à esquerda em duas colunas; empilhado, sem ela.
      await expect(page.getByTestId('coluna-lista-dieta')).toHaveCount(largura >= 1024 ? 1 : 0);
      // A Configuração do plano do editor, recolhida com o resumo em chips; aberta, os valores dela como texto.
      await expect(page.getByTestId('resumo-da-configuracao').getByText('Objetivo fictício', { exact: true })).toBeVisible();
      await expect(page.getByText('3 L por dia', { exact: true })).toHaveCount(0);
      await abrirConfiguracao(page);
      await expect(page.getByText('Objetivo fictício', { exact: true })).toBeVisible();
      await expect(page.getByText('3 L por dia', { exact: true })).toBeVisible();
      await expect(page.getByText('Profissional fictício', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Total do dia' })).toBeVisible();

      // A refeição com as opções em abas, a observação, o modo de preparo e o alimento com a quantidade e a observação.
      const cafe = cartaoDaRefeicao(page, '07:00 · Café da manhã');
      await expect(cafe.getByText('Observação fictícia do café.')).toBeVisible();
      await expect(cafe.getByText(/Bater tudo no liquidificador/)).toBeVisible();
      await expect(cafe.getByRole('tab', { name: /^Opção A/ })).toHaveAttribute('aria-selected', 'true');
      await expect(cafe.getByText('Ovo fictício', { exact: true })).toBeVisible();
      await expect(cafe.getByText('Mexido, sem óleo.', { exact: true })).toBeVisible();
      await expect(cafe.getByRole('listitem').filter({ hasText: 'Ovo fictício' }).getByText('100 g', { exact: true })).toBeVisible();
      // Trocar de opção é leitura também.
      await cafe.getByRole('tab', { name: /^Opção B/ }).click();
      await expect(cafe.getByText('Aveia fictícia', { exact: true })).toBeVisible();
      // Sem quantidade nem valor: "—", nunca zero.
      await escolher(page, largura, /Almoço/);
      await expect(cartaoDaRefeicao(page, '12:30 · Almoço').getByRole('listitem').filter({ hasText: 'Tempero fictício' }).getByText('—').first()).toBeVisible();

      // Complementos (em duas colunas, cada um escolhido no índice).
      await escolher(page, largura, /^Orientações/);
      await expect(page.getByText('Hidratação', { exact: true })).toBeVisible();
      await escolher(page, largura, /^Observações/);
      await expect(page.getByText('Observação geral fictícia.', { exact: true })).toBeVisible();
      await escolher(page, largura, /^Suplementação/);
      await expect(page.getByText('Creatina fictícia', { exact: true })).toBeVisible();
      await expect(page.getByText('Cupom: FICTICIO10', { exact: true })).toBeVisible();
      // R2: sem ERGOGENICO_LER a API manda nulo, o cartão (e o item do índice) não existe e nada é buscado na biblioteca.
      await expect(page.getByRole('heading', { name: 'Outros', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Outros/ })).toHaveCount(0);
      expect(biblioteca(pedidos)).toEqual([]);

      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await expect(page.getByText('Editando', { exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('R2: com ERGOGENICO_LER, os Outros que a API mandou aparecem, sem buscar a biblioteca', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, [...SO_VER, 'ERGOGENICO_LER'], detalhe({ ...DIETA, ergogenicos: ERGOGENICOS }));
      await escolher(page, largura, /^Outros/);
      await expect(page.getByRole('heading', { name: 'Outros', exact: true })).toBeVisible();
      await expect(page.getByText('Medicação fictícia', { exact: true })).toBeVisible();
      await expect(page.getByText('Prescrição fictícia', { exact: true })).toBeVisible();
      expect(biblioteca(pedidos)).toEqual([]);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('dieta por dia: as variações em abas, cada uma com o total e as refeições dela', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, detalhe(POR_DIA));
      await abrirConfiguracao(page);
      await expect(page.getByTestId('bloco-da-configuracao').getByText('2 variações', { exact: true })).toBeVisible();
      // Os dias só mostram de quem são (22/12): nada de passar dia.
      await expect(page.getByRole('group', { name: 'Dias da semana e a variação de cada um' }).getByRole('button')).toHaveCount(0);
      await expect(page.getByRole('tab', { name: /^Dia de treino/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('heading', { name: 'Total do dia · Dia de treino' })).toBeVisible();
      // Sem vão entre o total e as refeições (o total depois das abas não herda a base de largura da linha do topo).
      const fimDoTotal = await caixaParada(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Total do dia · Dia de treino' }) }));
      const titulo = await caixaParada(page.getByRole('heading', { name: 'Refeições', exact: true }));
      expect(titulo!.y - (fimDoTotal!.y + fimDoTotal!.height)).toBeLessThan(48);
      await expect(page.getByText('Sem dieta marcada: Dom.', { exact: true })).toBeVisible();
      await page.getByRole('tab', { name: /^Descanso/ }).click();
      await expect(page.getByRole('heading', { name: 'Total do dia · Descanso' })).toBeVisible();
      await expect(page.getByRole('heading', { name: '12:30 · Almoço', exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: '07:00 · Café da manhã', exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('quem edita: o mesmo selo, "Editar" leva ao …/editar e a visualização não grava nada', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await page.reload();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/treinador/dietas/${PLANO_ID}$`));
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/dietas/${PLANO_ID}/editar$`));
      await expect(page.getByRole('button', { name: /^Adicionar refeição/ }).first()).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('rascunho novo, sem refeição nem complemento: o vazio diz o porquê, sem total e sem ação de escrita', async ({ page }) => {
      const vazia: ConteudoDieta = { ...DIETA, refeicoes: [], orientacoes: [], observacoes: '', suplementacao: [] };
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, SO_VER, detalhe(vazia, 0));
      await expect(page.getByText('Sem refeições', { exact: true })).toBeVisible();
      await expect(page.getByText('Esta dieta ainda não tem refeições.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: /^Total do dia/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Mostrar o primeiro/ })).toHaveCount(0);
      await escolher(page, largura, /^Orientações/);
      await expect(page.getByText('Nenhuma orientação.', { exact: true })).toBeVisible();
      await escolher(page, largura, /^Suplementação/);
      await expect(page.getByText('Nenhum suplemento.', { exact: true })).toBeVisible();
      await semEscrita(page);
      // Sem o total ao lado, a Configuração do plano ocupa a linha inteira.
      const plano = await caixaParada(page.getByTestId('cartao').filter({ hasText: 'Configuração do plano' }).first());
      const refeicoes = await caixaParada(page.getByRole('heading', { name: 'Refeições', exact: true }));
      expect(plano!.x + plano!.width).toBeGreaterThan(largura - 64);
      expect(refeicoes!.x).toBeLessThan(plano!.x + 1);
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      const previa = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(previa).toBeVisible();
      await previa.getByRole('button', { name: 'Fechar', exact: true }).click();
      await page.getByRole('button', { name: largura < 768 ? 'PDF do rascunho' : 'PDF (rascunho)', exact: true }).click();
      await page.getByRole('dialog', { name: 'PDF da dieta' }).getByRole('button', { name: 'Baixar PDF', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
      expect(escritas(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Ver como o aluno" abre a prévia e o PDF do rascunho nunca publicado sai sem salvar (R1)', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, EDITA, detalhe(DIETA, 0));
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      const previa = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(previa).toBeVisible();
      await previa.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(previa).toHaveCount(0);
      await page.getByRole('button', { name: largura < 768 ? 'PDF do rascunho' : 'PDF (rascunho)', exact: true }).click();
      const folha = page.getByRole('dialog', { name: 'PDF da dieta' });
      await folha.getByRole('button', { name: 'Baixar PDF', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
      await expect(folha).toHaveCount(0);
      expect(escritas(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

for (const largura of [1920, 3440]) {
  test(`a estrutura do editor: lista à esquerda, refeição no centro e o Total do dia à direita, sem nenhum campo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1080 });
    const { errosDaPagina } = await abrir(page, [...SO_VER, 'ERGOGENICO_LER'], detalhe({ ...DIETA, ergogenicos: ERGOGENICOS }));
    const lista = page.getByTestId('coluna-lista-dieta');
    const total = page.getByTestId('coluna-total-dieta');
    await expect(lista).toBeVisible();
    await expect(total).toBeVisible();
    await expect(total.getByRole('heading', { name: 'Total do dia' })).toBeVisible();
    // A refeição escolhida (a primeira) entre as duas colunas, sem o selo "Editando" nem a alça.
    const cafe = cartaoDaRefeicao(page, '07:00 · Café da manhã');
    await expect(cafe).toBeVisible();
    const [l, r, t] = await Promise.all([caixaParada(lista), caixaParada(cafe), caixaParada(total)]);
    expect(l!.x + l!.width).toBeLessThanOrEqual(r!.x);
    expect(r!.x + r!.width).toBeLessThanOrEqual(t!.x);
    await expect(page.getByText('Editando', { exact: true })).toHaveCount(0);
    // O complemento escolhido abre no mesmo lugar.
    await lista.getByRole('button', { name: /^Outros/ }).click();
    await expect(page.getByText('Medicação fictícia', { exact: true })).toBeVisible();
    await semEscrita(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('PDF da versão publicada: a folha lê a versão 1 e baixa sem escrita (1280px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, SO_VER);
  await page.getByRole('button', { name: 'PDF v1', exact: true }).click();
  await page.getByRole('dialog', { name: 'PDF da dieta' }).getByRole('button', { name: 'Baixar PDF', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
  expect(pedidos.some((p) => p.caminho === `/planos-dieta/${PLANO_ID}/versoes/1`)).toBe(true);
  expect(escritas(pedidos)).toEqual([]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('sem o DIETA_LER: o aviso de sem acesso, sem pedir o plano', async ({ page }) => {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })) });
  await page.goto(`/treinador/dietas/${PLANO_ID}`);
  await expect(page.getByText('Sem acesso a esta tela', { exact: true })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === `/planos-dieta/${PLANO_ID}`)).toBe(false);
});

for (const largura of [390, 1280]) {
  test(`a API devolvendo 404: a mensagem de não encontrado, com "Voltar à lista" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: SO_VER })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /planos-dieta/${PLANO_ID}`]: erroApi(404, 'Plano não encontrado.', 'NAO_ENCONTRADO'),
    });
    await page.goto(`/treinador/dietas/${PLANO_ID}`);
    await expect(page.getByText('Plano não encontrado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voltar à lista' })).toBeVisible();
  });
}

// ---- Modelos de dieta e de refeição (Planejamento) ----

async function abrirModelo(page: Page, id: string, permissoes: string[]) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /receitas/${id}`]: { corpo: MODELOS[id] },
  });
  await page.goto(`/treinador/planejamento/modelo/${id}`);
  await expect(page.getByRole('heading', { level: 1, name: MODELOS[id].nome })).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`visualização dos modelos de dieta em ${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('modelo de dieta só com MODELO_LER: a dieta inteira, sem Editar nem escrita, sem PDF', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrirModelo(page, MODELO_DIETA, [...PERMISSOES_TREINADOR, 'MODELO_LER']);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText('Descrição fictícia do modelo.', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: '07:00 · Café da manhã', exact: true })).toBeVisible();
      await escolher(page, largura, /^Suplementação/);
      await expect(page.getByText('Creatina fictícia', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Outros', exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^PDF/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toBeVisible();
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('modelo de refeição com MODELO_ALTERAR: só a refeição, e "Editar" leva ao …/editar', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrirModelo(page, MODELO_REFEICAO, [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR']);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: '12:30 · Almoço', exact: true })).toBeVisible();
      await expect(page.getByText('Arroz fictício', { exact: true })).toBeVisible();
      // O modelo de uma refeição não tem total do dia nem complementos, como no editor.
      await expect(page.getByRole('heading', { name: 'Total do dia' })).toHaveCount(0);
      await expect(page.getByText('Creatina fictícia', { exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO_REFEICAO}/editar$`));
      expect(errosDaPagina).toEqual([]);
    });
  });
}

// Capturas (só com `E2E_CAPTURAS=<pasta>`): a visualização no layout do editor, claro e escuro, em 390, 1280 e 1920.
const CAPTURAS = process.env.E2E_CAPTURAS;
if (CAPTURAS) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    for (const [largura, altura] of [[390, 844], [1280, 900], [1920, 1080]] as const) {
      test(`capturas da visualização da dieta: ${tema.toLowerCase()} em ${largura}px`, async ({ page }) => {
        await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
        await page.setViewportSize({ width: largura, height: altura });
        await abrir(page, [...EDITA, 'ERGOGENICO_LER'], detalhe({ ...DIETA, ergogenicos: ERGOGENICOS }));
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `${CAPTURAS}/dieta-leitura-${largura}-${tema.toLowerCase()}.png` });
        // A tela rola por dentro: as partes de baixo, uma captura por parte.
        for (const [parte, alvo] of [['refeicao', page.getByText('Observação fictícia do café.')], ['complementos', page.getByText('Hidratação', { exact: true })]] as const) {
          if (!(await alvo.isVisible())) continue;
          await alvo.evaluate((e) => e.scrollIntoView({ block: 'start' }));
          await page.screenshot({ path: `${CAPTURAS}/dieta-leitura-${largura}-${tema.toLowerCase()}-${parte}.png` });
        }
      });
    }
  }
}
