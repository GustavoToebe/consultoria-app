import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../src/api/tipos';
import { erroApi, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { DIETA, MOBILIDADE, TREINO } from './sem-faixa-vazia/dados-b/planejamento';

/**
 * Editor da pasta (pedido de 18/12, `docs/planos/editor-da-pasta-18-12.md`): Treino, Dieta e Mobilidade da mesma pasta
 * trocam sem perguntar e voltam como estavam (rascunhos só em memória); bolinha "Alterações não salvas" na aba;
 * "Publicar alterações (N)" com seleção, "Salvar rascunho de todos" e resultado item a item; ao sair da pasta, a janela
 * única "Sair sem salvar?" (um pendente: cartão; dois ou mais: uma linha por item); `beforeunload`; conflito 409. Só dados
 * fictícios. Com `E2E_CAPTURAS=<pasta>`, grava as capturas da janela.
 */

const CAMINHO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
const PREFIXO: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };
const CONTEUDO: Record<TipoPlano, unknown> = { treino: TREINO, dieta: DIETA, mobilidade: MOBILIDADE };
const PRONTA: Record<TipoPlano, RegExp> = { treino: /Peito e tríceps/, dieta: /Lanche da tarde/, mobilidade: /Quadril/ };
const H1: Record<TipoPlano, string> = { treino: 'Treino de Aluno fictício 07', dieta: 'Dieta de Aluno fictício 07', mobilidade: 'Mobilidade de Aluno fictício 07' };
const TIPOS = ['treino', 'dieta', 'mobilidade'] as const;

const resumo = (id: string, titulo: string, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: ALUNO_ID, pastaId: PASTA.id, titulo, inicio: PASTA.inicio, fim: PASTA.fim, ativo: false,
  versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const detalhe = (tipo: TipoPlano, p: PlanoResumo): PlanoDetalhe<unknown> => ({
  plano: p, rascunho: CONTEUDO[tipo], versoes: p.versaoPublicada ? [{ id: `v-${p.id}`, numero: p.versaoPublicada, publicadoEm: '2026-12-01T12:00:00Z' }] : [],
});

/** Treino e Mobilidade em rascunho (o aluno não vê), Dieta publicada e igual. */
const PLANOS: Record<TipoPlano, PlanoResumo> = {
  treino: resumo('p2000000-0000-4000-8000-0000000000a1', 'Treino da pasta'),
  dieta: resumo('p2000000-0000-4000-8000-0000000000a2', 'Dieta da pasta', { ativo: true, versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z' }),
  mobilidade: resumo('p2000000-0000-4000-8000-0000000000a3', 'Mobilidade da pasta'),
};

type Falha = 'conflito' | 'invalido' | 'servidor';
/** Listas, detalhe, salvar e publicar dos três; `falhar` faz o salvar/publicar de um tipo responder com erro. */
function rotasDaPasta({ falharPublicar = {}, falharSalvar = {} }: { falharPublicar?: Partial<Record<TipoPlano, Falha>>; falharSalvar?: Partial<Record<TipoPlano, Falha>> } = {}): RespostasApi {
  const rotas: RespostasApi = {};
  for (const tipo of TIPOS) {
    let atual = PLANOS[tipo];
    rotas[`GET /alunos/${ALUNO_ID}/${PREFIXO[tipo]}`] = (_p, route) => json(route, [atual]);
    rotas[`GET /${PREFIXO[tipo]}/${atual.id}`] = (_p, route) => json(route, detalhe(tipo, atual));
    rotas[`PUT /${PREFIXO[tipo]}/${atual.id}/rascunho`] = (p, route) => {
      if (falharSalvar[tipo] === 'servidor') return json(route, erroApi(500, 'Falha fictícia.').corpo, 500);
      if (falharSalvar[tipo] === 'conflito') {
        const e = erroApi(409, 'Este plano foi alterado por outra pessoa.', 'CONFLITO_EDICAO');
        return json(route, e.corpo, e.status);
      }
      atual = { ...atual, titulo: (p.corpo as { titulo: string }).titulo, versao: atual.versao + 1, rascunhoAlteradoDepoisDePublicar: atual.versaoPublicada > 0 };
      return json(route, detalhe(tipo, atual));
    };
    rotas[`POST /${PREFIXO[tipo]}/${atual.id}/publicar`] = (_p, route) => {
      const f = falharPublicar[tipo];
      if (f) {
        const e = f === 'conflito'
          ? erroApi(409, 'Mudou.', 'CONFLITO_EDICAO')
          : erroApi(422, 'Corrija os erros antes de publicar.', 'PLANO_INVALIDO', [{ field: 'secoes', message: 'A seção precisa de um item.' }]);
        return json(route, e.corpo, e.status);
      }
      atual = { ...atual, ativo: true, versaoPublicada: atual.versaoPublicada + 1, publicadoEm: '2026-12-18T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: atual.versao + 1 };
      return json(route, detalhe(tipo, atual));
    };
  }
  return rotas;
}

async function abrir(page: Page, tipo: TipoPlano, { largura = 1280, altura = 900, extra = rotasDaPasta() as RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE,
    ...ROTAS_DOS_EDITORES,
    ...extra,
  });
  await page.goto(`${CAMINHO[tipo]}/${PLANOS[tipo].id}/editar`);
  await expect(page.getByText(PRONTA[tipo]).first()).toBeVisible();
  return api;
}

const seletor = (page: Page) => page.getByRole('tablist', { name: 'Planos desta pasta' });
const aba = (page: Page, tipo: TipoPlano) => seletor(page).getByRole('tab', { name: new RegExp(`^${H1[tipo].split(' ')[0]}`) });
const noEditor = async (page: Page, tipo: TipoPlano) => {
  await expect(page).toHaveURL(new RegExp(`${CAMINHO[tipo]}/${PLANOS[tipo].id}/editar$`));
  await expect(page.getByRole('heading', { level: 1, name: H1[tipo] })).toBeVisible();
  await expect(aba(page, tipo)).toHaveAttribute('aria-selected', 'true');
};
const configuracao = (page: Page, estado: 'recolhido' | 'expandido') => page.getByRole('button', { name: `Configuração do plano, ${estado}`, exact: true });
/** Abre a Configuração do plano (se fechada) e muda o Título: o editor fica com alteração não salva. */
async function alterarTitulo(page: Page, titulo: string) {
  if (await configuracao(page, 'recolhido').count()) await configuracao(page, 'recolhido').click();
  await page.getByRole('textbox', { name: 'Título', exact: true }).fill(titulo);
  await expect(page.getByText('Alterações não salvas').first()).toBeVisible();
}
const pedidos = (api: Awaited<ReturnType<typeof abrir>>, metodo: string, fim: string) => api.pedidos.filter((p) => p.metodo === metodo && p.caminho.endsWith(fim));
const janelaDeSaida = (page: Page) => page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
const botao = (janela: Locator, nome: string) => janela.getByRole('button', { name: nome, exact: true });
const NOTA = 'O aluno só vê depois que você publicar.';
const FALHA = /Falha fictícia\.|Algo deu errado/;
const capturar = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `${nome}.png`) });
};
/** No PC os três numa linha, "Sair sem salvar" à esquerda; no celular em coluna, na largura toda, com o principal em cima. */
async function conferirRodape(janela: Locator, largura: number, principal: string) {
  const painel = (await caixaParada(janela))!;
  const [sair, continuar, salvar] = await Promise.all(['Sair sem salvar', 'Continuar editando', principal].map((n) => caixaParada(botao(janela, n))));
  for (const b of [sair!, continuar!, salvar!]) {
    expect(b.x).toBeGreaterThanOrEqual(painel.x);
    expect(b.x + b.width).toBeLessThanOrEqual(painel.x + painel.width);
    expect(b.height).toBeGreaterThanOrEqual(44);
  }
  if (largura >= 768) {
    expect(sair!.x + sair!.width).toBeLessThan(continuar!.x);
    expect(continuar!.x + continuar!.width).toBeLessThanOrEqual(salvar!.x);
    expect(Math.abs(sair!.y - salvar!.y)).toBeLessThan(4);
  } else {
    expect(salvar!.y + salvar!.height).toBeLessThanOrEqual(continuar!.y);
    expect(continuar!.y + continuar!.height).toBeLessThanOrEqual(sair!.y);
    for (const b of [sair!, continuar!, salvar!]) expect(b.width).toBeGreaterThan(painel.width - 60);
  }
}
/** O nó que rola a página do editor (a rolagem da moldura). */
const rolagem = (page: Page) => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('div')].map((d) => d.scrollTop)));

for (const largura of [390, 1280]) {
  test(`troca Treino → Dieta → Mobilidade sem perguntar, com a bolinha nas pendentes, e cada aba volta como estava (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', { largura });
    await alterarTitulo(page, 'Treino editado');
    await expect(aba(page, 'treino').getByTestId('ponto-naoSalvo')).toBeVisible();
    await expect(aba(page, 'treino')).toHaveAccessibleName(/^Treino, Alterações não salvas/);
    if (largura >= 768) await expect(aba(page, 'treino')).toHaveAttribute('title', 'Alterações não salvas');
    // Rola um pouco: ao voltar, o Treino está no mesmo lugar.
    await page.mouse.move(largura / 2, 600);
    // Só até onde as abas seguem à vista: para tocar numa que saiu da tela é preciso voltar até ela, e o lugar guardado passa a ser esse.
    await page.mouse.wheel(0, 120);
    await expect.poll(() => rolagem(page)).toBeGreaterThan(100);
    await expect(aba(page, 'dieta')).toBeInViewport({ ratio: 1 });
    const antes = await rolagem(page);

    await aba(page, 'dieta').click();
    await noEditor(page, 'dieta');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await alterarTitulo(page, 'Dieta editada');
    await aba(page, 'mobilidade').click();
    await noEditor(page, 'mobilidade');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(aba(page, 'treino').getByTestId('ponto-naoSalvo')).toBeVisible();
    await expect(aba(page, 'dieta').getByTestId('ponto-naoSalvo')).toBeVisible();
    await expect(aba(page, 'mobilidade').getByTestId('ponto-naoSalvo')).toHaveCount(0);

    await aba(page, 'treino').click();
    await noEditor(page, 'treino');
    // Como estava: a Configuração aberta, o título digitado, a rolagem e o selo de não salvo.
    await expect(configuracao(page, 'expandido')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Treino editado');
    await expect.poll(async () => Math.abs((await rolagem(page)) - antes), { timeout: 15_000 }).toBeLessThanOrEqual(40);
    await aba(page, 'dieta').click();
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Dieta editada');
    // Nada foi ao servidor: os rascunhos ficaram só em memória.
    expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
    expect(await page.evaluate(() => Object.keys(localStorage).some((k) => localStorage.getItem(k)?.includes('Treino editado')))).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('sair pela trilha: janela única com uma linha por pendente; continuar fica, Salvar de um e Descartar do outro saem (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  await aba(page, 'dieta').click();
  await noEditor(page, 'dieta');
  await alterarTitulo(page, 'Dieta editada');
  const sair = () => page.getByRole('navigation', { name: 'Trilha' }).getByRole('link', { name: 'Ficha do aluno' }).click();
  await sair();
  const janela = janelaDeSaida(page);
  await expect(janela).toBeVisible();
  // O nome da pasta uma vez só no topo; as linhas trazem o tipo e o resumo, sem repetir o nome do plano.
  await expect(janela.getByText(`Você tem alterações não salvas na pasta ${PLANOS.treino.titulo}.`)).toBeVisible();
  await expect(janela.getByTestId('linha-da-saida')).toHaveCount(2);
  await expect(janela.getByTestId('resumo-da-saida')).toHaveText(['1 alteração', '1 alteração']);
  await expect(janela.getByText(PLANOS.treino.titulo)).toHaveCount(1);
  await expect(janela.getByText(NOTA)).toBeVisible();
  await expect(botao(janela, 'Sair sem salvar')).toBeVisible();
  await expect(botao(janela, 'Salvar tudo e sair')).toBeVisible();
  await botao(janela, 'Continuar editando').click();
  await expect(janela).toHaveCount(0);
  await noEditor(page, 'dieta');

  await sair();
  await janela.getByRole('button', { name: 'Salvar: Treino' }).click();
  // A linha salva fica, sem botões, com "✓ Rascunho salvo"; a outra segue com os dela.
  await expect(janela.getByTestId('linha-da-saida')).toHaveCount(2);
  await expect(janela.getByTestId('linha-da-saida').first().getByText('✓ Rascunho salvo')).toBeVisible();
  await expect(janela.getByRole('button', { name: 'Salvar: Treino' })).toHaveCount(0);
  await expect(janela.getByRole('button', { name: 'Descartar: Treino' })).toHaveCount(0);
  expect(pedidos(api, 'PUT', `/planos-treino/${PLANOS.treino.id}/rascunho`)[0]?.corpo).toMatchObject({ titulo: 'Treino editado' });
  await janela.getByRole('button', { name: 'Descartar: Dieta' }).click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
  expect(pedidos(api, 'PUT', `/planos-dieta/${PLANOS.dieta.id}/rascunho`)).toHaveLength(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('o pendente de outra aba segura a saída: a seta Voltar pergunta e "Salvar e sair" salva e sai (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  await aba(page, 'mobilidade').click();
  await noEditor(page, 'mobilidade');
  await page.getByRole('button', { name: 'Voltar', exact: true }).click();
  const janela = janelaDeSaida(page);
  // Um só: o cartão, sem as ações repetidas na linha.
  const cartao = janela.getByTestId('linha-da-saida');
  await expect(cartao).toHaveCount(1);
  await expect(cartao.getByTestId('resumo-da-saida')).toHaveText('Treino · 1 alteração');
  await expect(janela.getByText(PLANOS.treino.titulo)).toHaveCount(1);
  await expect(cartao.getByRole('button')).toHaveCount(0);
  await botao(janela, 'Salvar e sair').click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
  expect(pedidos(api, 'PUT', `/planos-treino/${PLANOS.treino.id}/rascunho`)).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('"Sair sem salvar" sai sem salvar; o voltar do navegador depois de trocar de aba também pergunta (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  await aba(page, 'dieta').click();
  await noEditor(page, 'dieta');
  await page.goBack();
  const janela = janelaDeSaida(page);
  await expect(janela).toBeVisible();
  await botao(janela, 'Continuar editando').click();
  await noEditor(page, 'dieta');
  await page.getByRole('navigation', { name: 'Trilha' }).getByRole('link', { name: 'Ficha do aluno' }).click();
  await botao(janela, 'Sair sem salvar').click();
  await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ALUNO_ID}`));
  expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
  expect(api.errosDaPagina).toEqual([]);
});

const voltarDoEditor = (page: Page) => page.getByRole('button', { name: 'Voltar', exact: true }).click();

for (const largura of [390, 1280]) {
  test(`um pendente: cartão, nota e três botões; o salvar que falha fica no cartão e ninguém sai (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', { largura, extra: rotasDaPasta({ falharSalvar: { treino: 'servidor' } }) });
    await alterarTitulo(page, 'Treino editado');
    await voltarDoEditor(page);
    const janela = janelaDeSaida(page);
    await expect(janela.getByTestId('resumo-da-saida')).toHaveText('Treino · 1 alteração');
    await expect(janela.getByText(NOTA)).toBeVisible();
    await expect(botao(janela, 'Salvar e sair')).toBeFocused();
    await conferirRodape(janela, largura, 'Salvar e sair');
    await capturar(page, `sair-um-${largura}`);
    await botao(janela, 'Salvar e sair').click();
    await expect(janela.getByTestId('linha-da-saida').getByText(FALHA)).toBeVisible();
    await capturar(page, `sair-um-falha-${largura}`);
    await expect(botao(janela, 'Salvar e sair')).toBeEnabled();
    await expect(page).toHaveURL(new RegExp(`${CAMINHO.treino}/${PLANOS.treino.id}/editar$`));
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`dois pendentes: a falha fica na linha do item e ninguém sai; o que passou fica salvo (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', { largura, extra: rotasDaPasta({ falharSalvar: { dieta: 'servidor' } }) });
    await alterarTitulo(page, 'Treino editado');
    await aba(page, 'dieta').click();
    await noEditor(page, 'dieta');
    await alterarTitulo(page, 'Dieta editada');
    await voltarDoEditor(page);
    const janela = janelaDeSaida(page);
    const linhas = janela.getByTestId('linha-da-saida');
    await expect(linhas).toHaveCount(2);
    await expect(janela.getByText(NOTA)).toBeVisible();
    await expect(botao(janela, 'Salvar tudo e sair')).toBeFocused();
    await conferirRodape(janela, largura, 'Salvar tudo e sair');
    // O Tab segue o que se vê: as linhas (Descartar, Salvar) e depois o rodapé.
    const nomes: (string | null | undefined)[] = [];
    for (let i = 0; i < 7; i += 1) {
      await page.keyboard.press('Tab');
      nomes.push(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent));
    }
    const dasLinhas = ['Descartar: Treino', 'Salvar: Treino', 'Descartar: Dieta', 'Salvar: Dieta'];
    // O foco abre no principal, que no celular é o primeiro do rodapé e no PC o último.
    expect(nomes).toEqual(largura >= 768
      ? [...dasLinhas, 'Sair sem salvar', 'Continuar editando', 'Salvar tudo e sair']
      : ['Continuar editando', 'Sair sem salvar', ...dasLinhas, 'Salvar tudo e sair']);
    await capturar(page, `sair-dois-${largura}`);
    await botao(janela, 'Salvar tudo e sair').click();
    await expect(linhas.nth(0).getByText('✓ Rascunho salvo')).toBeVisible();
    await expect(linhas.nth(1).getByText(FALHA)).toBeVisible();
    await capturar(page, `sair-dois-falha-${largura}`);
    expect(pedidos(api, 'PUT', `/planos-treino/${PLANOS.treino.id}/rascunho`)).toHaveLength(1);
    await expect(page).toHaveURL(new RegExp(`${CAMINHO.dieta}/${PLANOS.dieta.id}/editar$`));
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`descartar um só não toca no outro (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', { largura });
    await alterarTitulo(page, 'Treino editado');
    await aba(page, 'dieta').click();
    await noEditor(page, 'dieta');
    await alterarTitulo(page, 'Dieta editada');
    await voltarDoEditor(page);
    const janela = janelaDeSaida(page);
    await botao(janela, 'Descartar: Treino').click();
    // A janela continua a de dois itens, com a linha resolvida.
    await expect(janela.getByTestId('linha-da-saida')).toHaveCount(2);
    await expect(janela.getByTestId('linha-da-saida').nth(0).getByText('Descartado')).toBeVisible();
    await botao(janela, 'Continuar editando').click();
    await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Dieta editada');
    await expect(aba(page, 'treino').getByTestId('ponto-naoSalvo')).toHaveCount(0);
    await expect(aba(page, 'dieta').getByTestId('ponto-naoSalvo')).toBeVisible();
    await voltarDoEditor(page);
    await expect(janela.getByTestId('resumo-da-saida')).toHaveText('Dieta · 1 alteração');
    expect(api.pedidos.some((p) => p.metodo === 'PUT')).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('fechar ou recarregar a aba com pendência em outra aba do editor cai no aviso do navegador (beforeunload) (1280px)', async ({ page }) => {
  await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  await aba(page, 'dieta').click();
  await noEditor(page, 'dieta');
  const dialogo = page.waitForEvent('dialog');
  void page.close({ runBeforeUnload: true });
  const d = await dialogo;
  expect(d.type()).toBe('beforeunload');
  await d.dismiss();
});

test('"Publicar alterações (N)" salva o que está na tela e publica tudo o que está pendente (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  // Treino (não salvo) e Mobilidade (rascunho nunca publicado); a Dieta está publicada e igual.
  const botao = page.getByRole('button', { name: 'Publicar alterações (2)', exact: true });
  await botao.click();
  await expect(page.getByText('Publicado: Treino e Mobilidade.')).toBeVisible();
  expect(pedidos(api, 'PUT', `/planos-treino/${PLANOS.treino.id}/rascunho`)).toHaveLength(1);
  expect(pedidos(api, 'POST', `/planos-treino/${PLANOS.treino.id}/publicar`)).toHaveLength(1);
  expect(pedidos(api, 'POST', `/planos-mobilidade/${PLANOS.mobilidade.id}/publicar`)).toHaveLength(1);
  expect(pedidos(api, 'POST', `/planos-dieta/${PLANOS.dieta.id}/publicar`)).toHaveLength(0);
  await expect(page.getByRole('button', { name: 'Publicar alterações', exact: true })).toBeDisabled();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('pela seta: só o marcado é publicado; "Salvar rascunho de todos" salva os de todas as abas (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino');
  await alterarTitulo(page, 'Treino editado');
  await aba(page, 'dieta').click();
  await noEditor(page, 'dieta');
  await alterarTitulo(page, 'Dieta editada');
  await page.getByRole('button', { name: 'Escolher o que publicar' }).click();
  let menu = page.getByRole('dialog', { name: 'Escolher o que publicar' });
  await expect(menu.getByRole('checkbox')).toHaveCount(3);
  await menu.getByRole('button', { name: 'Salvar rascunho de todos' }).click();
  await expect(page.getByText('Rascunhos salvos.')).toBeVisible();
  expect(pedidos(api, 'PUT', `/planos-treino/${PLANOS.treino.id}/rascunho`)).toHaveLength(1);
  expect(pedidos(api, 'PUT', `/planos-dieta/${PLANOS.dieta.id}/rascunho`)).toHaveLength(1);
  await expect(seletor(page).getByTestId('ponto-naoSalvo')).toHaveCount(0);

  await page.getByRole('button', { name: 'Escolher o que publicar' }).click();
  menu = page.getByRole('dialog', { name: 'Escolher o que publicar' });
  await menu.getByRole('checkbox', { name: 'Treino' }).click();
  await menu.getByRole('checkbox', { name: 'Mobilidade' }).click();
  await menu.getByRole('button', { name: 'Publicar selecionados (1)' }).click();
  await expect(page.getByText('Publicado: Dieta.')).toBeVisible();
  expect(pedidos(api, 'POST', `/planos-dieta/${PLANOS.dieta.id}/publicar`)).toHaveLength(1);
  expect(pedidos(api, 'POST', `/planos-treino/${PLANOS.treino.id}/publicar`)).toHaveLength(0);
  expect(pedidos(api, 'POST', `/planos-mobilidade/${PLANOS.mobilidade.id}/publicar`)).toHaveLength(0);
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('falha parcial: o que passou fica publicado e o que falhou mostra o motivo, item a item (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', { extra: rotasDaPasta({ falharPublicar: { mobilidade: 'invalido' } }) });
  await page.getByRole('button', { name: 'Publicar alterações (2)', exact: true }).click();
  await expect(page.getByText('Publicado: Treino. Não publicado: Mobilidade (confira o motivo).')).toBeVisible();
  const folha = page.getByRole('dialog', { name: 'Resultado da publicação' });
  const linhas = folha.getByTestId('resultado-da-publicacao');
  await expect(linhas).toHaveCount(2);
  await expect(linhas.nth(0)).toContainText('Treino');
  await expect(linhas.nth(0)).toContainText('Publicado (versão 1).');
  await expect(linhas.nth(1)).toContainText('Mobilidade');
  await expect(linhas.nth(1)).toContainText('Não publicado: 1 erro para corrigir.');
  await expect(linhas.nth(1)).toContainText('A seção precisa de um item.');
  await folha.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('button', { name: 'Publicar alterações (1)', exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

test('conflito: outro membro salvou antes; salvar avisa e oferece recarregar, e o publicar de outra aba diz o motivo (1280px)', async ({ page }) => {
  const api = await abrir(page, 'treino', { extra: rotasDaPasta({ falharSalvar: { treino: 'conflito' }, falharPublicar: { mobilidade: 'conflito' } }) });
  await alterarTitulo(page, 'Treino editado');
  await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  const painel = page.getByRole('alertdialog', { name: 'Este plano foi alterado' });
  await expect(painel.getByText(/^Outro membro da equipe alterou este plano\./)).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Recarregar' })).toBeVisible();
  await painel.getByRole('button', { name: 'Recarregar' }).click();
  await expect(page.getByRole('textbox', { name: 'Título', exact: true })).toHaveValue('Treino da pasta');

  await page.getByRole('button', { name: 'Escolher o que publicar' }).click();
  const menu = page.getByRole('dialog', { name: 'Escolher o que publicar' });
  await menu.getByRole('checkbox', { name: 'Treino' }).click();
  await menu.getByRole('button', { name: 'Publicar selecionados (1)' }).click();
  const folha = page.getByRole('dialog', { name: 'Resultado da publicação' });
  await expect(folha.getByTestId('resultado-da-publicacao')).toContainText('Outro membro da equipe alterou este plano.');
  expect(api.errosDaPagina).toEqual([]);
});

for (const [largura, altura] of [[1280, 900], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [360, 780], [390, 844], [430, 932]] as const) {
  test(`sem rolagem horizontal com o botão dividido e as bolinhas (${largura}px)`, async ({ page }) => {
    await abrir(page, 'treino', { largura, altura });
    await alterarTitulo(page, 'Treino editado');
    await aba(page, 'dieta').click();
    await noEditor(page, 'dieta');
    await expect(page.getByRole('button', { name: 'Publicar alterações (2)', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Escolher o que publicar' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Escolher o que publicar' }).click();
    const menu = (await page.getByRole('dialog', { name: 'Escolher o que publicar' }).boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(largura);
  });
}
