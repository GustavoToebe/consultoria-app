import { expect, test, type Locator, type Page } from '@playwright/test';

import type { PainelTreinador, ReengajamentoConfiguracao } from '../src/api/tipos';
import { PRINCIPAL_MAXIMA_COM_PREVIA } from '../src/dominio/arranjoPrincipalComApoio';
import { LARGURA_FORMULARIO } from '../src/tema/tokens';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Reengajamento automático (05/12): Configurações › Aviso para quem sumiu (ligar, dias, texto, prévia "Como o aluno vê",
 * salvar com o corpo inteiro, 409, texto inválido, somente leitura, erro de carga e recurso desligado) e a folha "Sem
 * registro" do Início com "Aviso enviado em dd/mm". API simulada, só dados fictícios. Com `E2E_CAPTURAS=<pasta>` grava as
 * imagens (390 e 1280, claro, escuro e areia).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAMINHO = '/treinador/configuracoes/reengajamento';
// A regra da Marca (05/12): só o administrador com MARCA_ALTERAR abre a tela.
const ALTERAR = [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'];
const ADMINISTRADOR = { id: 'p1', nome: 'Administrador', acessoTotal: true };
const PADRAO = 'Oi, {primeiro_nome}! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na {consultoria} está esperando.';
const DADOS: ReengajamentoConfiguracao = { ligado: false, dias: 7, texto: PADRAO, versao: 2 };

type Tema = 'CLARO' | 'ESCURO' | 'AREIA';

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  const janela = page.viewportSize()!;
  await page.setViewportSize({ width: janela.width, height: 1600 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  await page.setViewportSize(janela);
}

async function abrir(page: Page, o: { largura: number; permissoes?: string[]; tema?: Tema; contrasteAlto?: boolean; rotas?: RespostasApi; dados?: ReengajamentoConfiguracao }) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  if (o.tema || o.contrasteAlto) await page.addInitScript(([id, tema, alto]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ ...(tema ? { tema } : {}), ...(alto ? { contraste: 'ALTO' } : {}) })), [TREINADOR.id, o.tema ?? '', o.contrasteAlto ?? false] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? ALTERAR, perfil: ADMINISTRADOR, pagamentosHabilitados: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /reengajamento/configuracao': { corpo: o.dados ?? DADOS },
    ...o.rotas,
  });
  await page.goto(CAMINHO);
  await expect(page.getByRole('heading', { level: 1, name: 'Aviso para quem sumiu' })).toBeVisible();
  return api;
}

const interruptor = (page: Page) => page.getByRole('switch', { name: 'Avisar quem parou de registrar' });
const campoDoTexto = (page: Page) => page.getByRole('textbox', { name: 'Texto' });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar aviso' });
const previa = (page: Page) => page.getByTestId('previa-do-aviso');
const puts = (pedidos: { metodo: string; caminho: string; corpo: unknown }[]) =>
  pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/reengajamento/configuracao').map((p) => p.corpo as ReengajamentoConfiguracao);
const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  test.describe(`Aviso para quem sumiu em ${largura} px`, () => {
    test('ligar, mudar dias e texto, ver a prévia e salvar o corpo inteiro', async ({ page }) => {
      const api = await abrir(page, {
        largura,
        rotas: { 'PUT /reengajamento/configuracao': (p, r) => json(r, { ...(p.corpo as ReengajamentoConfiguracao), versao: 3 }) },
      });
      await expect(page.getByText('Desligado: nenhum aviso automático é enviado.')).toBeVisible();
      await expect(page.getByText(/^1 aviso por sumiço, às 10h \(nunca de madrugada\)/)).toBeVisible();
      await expect(previa(page)).toContainText('Oi, Ana! Faz alguns dias que você não registra um treino. Que tal voltar hoje? Seu treino na Equipe Teste está esperando.');
      // Sem alteração, sem rodapé de salvar; o texto padrão já está, sem "Usar o texto padrão".
      await expect(salvar(page)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Usar o texto padrão' })).toHaveCount(0);
      await capturar(page, `reengajamento-${largura}-claro-inicio`);

      await interruptor(page).click();
      await expect(interruptor(page)).toBeChecked();
      await expect(page.getByRole('radio')).toHaveCount(3); // só 3, 7 e 14 dias (sem 30)
      await page.getByRole('radio', { name: '14 dias', exact: true }).click();
      await expect(page.getByText('Ligado: avisa quem ficar 14 dias sem registrar, 1 vez por sumiço.')).toBeVisible();
      await campoDoTexto(page).fill('{primeiro_nome}, sentimos sua falta na {consultoria}!');
      await expect(previa(page)).toContainText('Ana, sentimos sua falta na Equipe Teste!');
      await expect(page.getByText(`${'{primeiro_nome}, sentimos sua falta na {consultoria}!'.length}/300`)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Usar o texto padrão' })).toBeVisible();
      await expect(page.getByText('Alterações não salvas')).toBeVisible();
      await semRolagemHorizontal(page);
      await capturar(page, `reengajamento-${largura}-claro-editando`);

      await salvar(page).click();
      await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
      expect(puts(api.pedidos)).toEqual([{ ligado: true, dias: 14, texto: '{primeiro_nome}, sentimos sua falta na {consultoria}!', versao: 2 }]);
      // Salvo: o formulário nasce da resposta, sem rodapé.
      await expect(salvar(page)).toHaveCount(0);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('primeira gravação: o GET sem versão (padrão do servidor) e o PUT com a versão nula', async ({ page }) => {
      const api = await abrir(page, {
        largura,
        dados: { ...DADOS, versao: null },
        rotas: { 'PUT /reengajamento/configuracao': (p, r) => json(r, { ...(p.corpo as ReengajamentoConfiguracao), versao: 0 }) },
      });
      await expect(previa(page)).toContainText('Hora de voltar ao treino');
      await interruptor(page).click();
      await salvar(page).click();
      await expect(page.getByText('Aviso para quem sumiu salvo.')).toBeVisible();
      expect(puts(api.pedidos)).toEqual([{ ligado: true, dias: 7, texto: PADRAO, versao: null }]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('entrada pelo hub de Configurações, mesmo com o Financeiro desligado', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: ALTERAR, perfil: ADMINISTRADOR, pagamentosHabilitados: false })),
        'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /reengajamento/configuracao': { corpo: DADOS },
      });
      await page.goto('/treinador/configuracoes');
      await page.getByRole('link', { name: /^Aviso para quem sumiu/ }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Aviso para quem sumiu' })).toBeVisible();
      await expect(page).toHaveURL(/\/treinador\/configuracoes\/reengajamento$/);
      await expect(interruptor(page)).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('409: avisa, recarrega e mostra o que está gravado', async ({ page }) => {
      let leituras = 0;
      const api = await abrir(page, {
        largura,
        rotas: {
          'GET /reengajamento/configuracao': (_p, r) => {
            leituras += 1;
            return json(r, leituras === 1 ? DADOS : { ...DADOS, ligado: true, dias: 14, versao: 5 });
          },
          'PUT /reengajamento/configuracao': (_p, r) => r.fulfill({
            status: 409, contentType: 'application/json', body: JSON.stringify(erroApi(409, 'Outra pessoa alterou.', 'CONFLITO_EDICAO').corpo),
          }),
        },
      });
      await interruptor(page).click();
      await salvar(page).click();
      await expect(page.getByText('O aviso foi alterado em outro lugar. Recarregamos para você conferir.')).toBeVisible();
      await expect(page.getByText('Ligado: avisa quem ficar 14 dias sem registrar, 1 vez por sumiço.')).toBeVisible();
      await expect(page.getByRole('radio', { name: '14 dias', exact: true })).toBeChecked();
      await expect(salvar(page)).toHaveCount(0);
      expect(leituras).toBe(2);
      expect(puts(api.pedidos)).toHaveLength(1);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('texto inválido: erro ao sair do campo e Salvar travado com o motivo', async ({ page }) => {
      const api = await abrir(page, { largura });
      await campoDoTexto(page).fill('Oi, {nome}!');
      await expect(page.getByText('{nome} não é reconhecido. Use só {primeiro_nome} e {consultoria}.')).toHaveCount(0);
      await campoDoTexto(page).blur();
      await expect(page.getByText('{nome} não é reconhecido. Use só {primeiro_nome} e {consultoria}.')).toBeVisible();
      await expect(salvar(page)).toBeDisabled();
      await expect(page.getByText('Confira o texto do aviso.')).toBeVisible();
      await campoDoTexto(page).fill('');
      await expect(page.getByText('Escreva o texto do aviso.', { exact: true })).toBeVisible();
      await expect(previa(page)).toContainText('Escreva o texto do aviso para ver a prévia.');
      await capturar(page, `reengajamento-${largura}-claro-erro-no-texto`);
      // "Usar o texto padrão" resolve; Cancelar volta ao gravado.
      await page.getByRole('button', { name: 'Usar o texto padrão' }).click();
      await expect(campoDoTexto(page)).toHaveValue(PADRAO);
      await expect(salvar(page)).toHaveCount(0);
      expect(puts(api.pedidos)).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('erro de carga com "Tentar de novo"; 503 diz que não está ativo', async ({ page }) => {
      let falhar = true;
      const api = await abrir(page, {
        largura,
        rotas: {
          'GET /reengajamento/configuracao': (_p, r) => (falhar
            ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Falha interna.').corpo) })
            : json(r, DADOS)),
        },
      });
      await expect(page.getByText(/^Não foi possível carregar o aviso\./)).toBeVisible();
      await capturar(page, `reengajamento-${largura}-claro-erro-de-carga`);
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(interruptor(page)).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('503: recurso desligado vira aviso, sem erro', async ({ page }) => {
      await abrir(page, {
        largura,
        rotas: { 'GET /reengajamento/configuracao': erroApi(503, 'Indisponível.', 'REENGAJAMENTO_INDISPONIVEL') },
      });
      await expect(page.getByText('O aviso para quem sumiu não está ativo')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    });

    test('folha "Sem registro" do Início: "Aviso enviado em dd/mm" só em quem foi avisado', async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);
      const painel: PainelTreinador = {
        atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 3,
        alunosSemRegistro: [
          { id: 'a0000000-0000-4000-8000-000000000101', nome: 'Aluna Fictícia Um', ultimoRegistro: '2026-10-05', avisoEnviadoEm: '2026-10-12T13:00:00Z' },
          { id: 'a0000000-0000-4000-8000-000000000102', nome: 'Aluno Fictício Dois', ultimoRegistro: '2026-10-08', avisoEnviadoEm: null },
        ],
        ultimasExecucoes: [], planosTerminando: [], pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0,
        alunosSemRegistroTotal: 2, alunosSemAcesso: 0, alunosInativos: 0, sessoesConcluidas7Dias: 0,
      };
      const api = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
        'GET /painel': { corpo: painel },
      });
      await page.goto('/treinador');
      await page.getByRole('button', { name: 'Alunos sem registro há 7 dias: 2. Abre a lista' }).click();
      const folha = page.getByRole('dialog', { name: 'Sem registro há 7 dias' });
      await expect(folha.getByText('Aviso enviado em 12/10', { exact: true })).toBeVisible();
      await expect(folha.getByRole('link', { name: 'Aluna Fictícia Um, sem registro há 14 dias, aviso enviado em 12/10. Abrir a ficha' })).toBeVisible();
      await expect(folha.getByRole('link', { name: 'Aluno Fictício Dois, sem registro há 11 dias. Abrir a ficha' })).toBeVisible();
      await expect(folha.getByText(/^Aviso enviado em/)).toHaveCount(1);
      await capturar(page, `reengajamento-${largura}-folha-sem-registro`);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

for (const tema of ['ESCURO', 'AREIA'] as const) {
  for (const largura of [390, 1280, 1920]) {
    test(`tema ${tema.toLowerCase()} em ${largura} px: a tela abre e edita sem erro`, async ({ page }) => {
      const api = await abrir(page, { largura, tema });
      await interruptor(page).click();
      await campoDoTexto(page).fill('Oi, {nome}');
      await campoDoTexto(page).blur();
      await expect(page.getByText('{nome} não é reconhecido. Use só {primeiro_nome} e {consultoria}.')).toBeVisible();
      await capturar(page, `reengajamento-${largura}-${tema.toLowerCase()}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

// Contraste alto (decisão de 05/12: uma captura da tela nova): abre e edita sem erro de página.
test('contraste alto em 1280 px: a tela abre e edita sem erro', async ({ page }) => {
  const api = await abrir(page, { largura: 1280, contrasteAlto: true });
  await interruptor(page).click();
  await campoDoTexto(page).fill('Oi, {primeiro_nome}');
  await capturar(page, 'reengajamento-1280-contraste-alto');
  expect(api.errosDaPagina).toEqual([]);
});

const cartao = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

/** Caixas dos dois cartões do formulário, da prévia e do bloco da página, e a borda direita da lista de Configurações. */
async function caixas(page: Page) {
  const caixa = async (l: Locator) => (await l.boundingBox())!;
  const lista = await page.getByRole('navigation', { name: 'Configurações' }).evaluate((nav) => {
    let c = nav as HTMLElement;
    while (c.parentElement && c.getBoundingClientRect().width < 300) c = c.parentElement;
    return c.getBoundingClientRect().right;
  });
  return {
    quando: await caixa(cartao(page, 'Quando avisar')), texto: await caixa(cartao(page, 'Texto do aviso')),
    previa: await caixa(cartao(page, 'Como o aluno vê')), bloco: await caixa(page.getByTestId('bloco-do-aviso')), lista,
  };
}

// Tela larga (06/12): o bloco começa colado à lista de Configurações (só o recuo de 16 da `Tela`); com a área do item
// comportando as duas colunas (07/12, `colunasComPrevia`), "Quando avisar" e "Texto do aviso" à esquerda (até 760) e "Como o
// aluno vê" à direita, fixa ao rolar; o rodapé de salvar fica embaixo, na largura das duas colunas.
const RECUO = 16;

for (const largura of [1920, 2560]) {
  test(`${largura} px: duas colunas, a prévia fixa à direita e o rodapé na largura das duas`, async ({ page }) => {
    const api = await abrir(page, { largura });
    await page.setViewportSize({ width: largura, height: 520 });
    await expect(page.getByRole('complementary', { name: 'Como o aluno vê' })).toBeVisible();
    await expect(previa(page)).toBeVisible();
    await expect(async () => {
      const c = await caixas(page);
      expect(c.bloco.x - c.lista).toBeLessThanOrEqual(RECUO + 1);
      expect(Math.abs(c.quando.x - c.bloco.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.texto.x - c.quando.x)).toBeLessThanOrEqual(1);
      expect(c.texto.y).toBeGreaterThanOrEqual(c.quando.y + c.quando.height);
      expect(c.quando.width).toBeLessThanOrEqual(PRINCIPAL_MAXIMA_COM_PREVIA + 1);
      expect(c.previa.x).toBeGreaterThan(c.quando.x + c.quando.width);
      expect(Math.abs(c.previa.y - c.quando.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.previa.x + c.previa.width - (c.bloco.x + c.bloco.width))).toBeLessThanOrEqual(1);
    }).toPass();

    // Editar o texto atualiza a prévia ao lado; o rodapé ocupa a largura das duas colunas.
    await campoDoTexto(page).fill('{primeiro_nome}, sentimos sua falta na {consultoria}!');
    await expect(previa(page)).toContainText('Ana, sentimos sua falta na Equipe Teste!');
    const rodape = (await page.getByText('Alterações não salvas').locator('xpath=../..').boundingBox())!;
    const { bloco, quando } = await caixas(page);
    expect(Math.abs(rodape.x - bloco.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(rodape.x + rodape.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(1);
    expect(rodape.width).toBeGreaterThan(quando.width + RECUO);

    // Fixa ao rolar: com a área do item rolada até o fim, o topo da prévia continua à vista (sem `sticky` sairia por cima).
    await page.getByRole('button', { name: 'Usar o texto padrão' }).scrollIntoViewIfNeeded();
    await previa(page).evaluate((el) => {
      let r = el.parentElement;
      while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
      // A coluna da prévia também rola por dentro quando passa da janela: sobe até a rolagem da página.
      while (r && r.scrollHeight <= r.clientHeight + 1) {
        r = r.parentElement;
        while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
      }
      if (r) r.scrollTop = r.scrollHeight;
    });
    await expect.poll(async () => (await cartao(page, 'Como o aluno vê').boundingBox())!.y).toBeGreaterThanOrEqual(0);
    // A página rolou de verdade: o topo de "Quando avisar", que começa na mesma linha da prévia, saiu por cima.
    expect((await cartao(page, 'Quando avisar').boundingBox())!.y).toBeLessThan(0);
    await semRolagemHorizontal(page);
    await capturar(page, `reengajamento-${largura}-claro-duas-colunas`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('1280 px: uma coluna, como antes, com o bloco colado à lista e a prévia embaixo do texto', async ({ page }) => {
  const api = await abrir(page, { largura: 1280 });
  await expect(previa(page)).toBeVisible();
  const c = await caixas(page);
  expect(c.bloco.x - c.lista).toBeLessThanOrEqual(RECUO + 1);
  expect(c.bloco.width).toBeLessThanOrEqual(LARGURA_FORMULARIO + 1);
  expect(Math.abs(c.previa.x - c.texto.x)).toBeLessThanOrEqual(1);
  expect(c.previa.y).toBeGreaterThanOrEqual(c.texto.y + c.texto.height);
  expect(api.errosDaPagina).toEqual([]);
});
