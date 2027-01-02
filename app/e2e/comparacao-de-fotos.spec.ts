import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { ALTURAS, LARGURA_DA_ARTE, lugaresDasFotos, type FormatoDaArte, type Retangulo } from '../src/dominio/arte';
import { arteDaComparacao, type OpcoesDaArte, type PedidoDeComparacao } from '../src/dominio/comparacaoDeFotos';
import { ajustePadrao, girarAjuste, moverPorTeclado, zoomPorPasso, type Geometria } from '../src/dominio/enquadramento';
import { ALUNO, json, MARCA, PERMISSOES_TREINADOR, type Resposta, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { pngDeTeste } from './fotoDeTeste';
import { historicoAssentado } from './historico';
import { caixaParada } from './layoutEstavel';

/**
 * Comparação de fotos na ficha e no Histórico, e a folha "Criar imagem" (E4). A API é falsa e as fotos são um JPEG mínimo,
 * sem imagem de pessoa.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const FOTOS: FotoDaLinha[] = [
  { fotoId: 'f1', origem: 'ANAMNESE', origemId: 'n1', data: '2026-01-01', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 80 },
  { fotoId: 'f2', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-01-10', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 79.5 },
  { fotoId: 'f3', origem: 'ATUALIZACAO', origemId: 'u2', data: '2026-01-20', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 79.3 },
  { fotoId: 'f4', origem: 'ATUALIZACAO', origemId: 'u3', data: '2026-02-01', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 79 },
  { fotoId: 'f5', origem: 'ATUALIZACAO', origemId: 'u4', data: '2026-02-10', perguntaId: 'frente', posicao: 'Frente', ordem: 0, pesoKg: 78.5 },
];

const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=',
  'base64',
);

function jpeg(_pedido: unknown, route: Parameters<typeof json>[0]) {
  return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
}

const PERMISSOES = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'];

for (const largura of [390, 1280, 3440]) {
  test(`treinador compara fotos e cria a imagem em ${largura}px`, async ({ page }) => {
    const altura = largura === 3440 ? 1440 : 900;
    await page.setViewportSize({ width: largura, height: altura });
    const marca = { ...MARCA, logoUrl: '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo?v=1' };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, marca })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
      [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: FOTOS },
      'GET /atualizacoes/{id}/fotos/{fotoId}': jpeg,
      'GET /anamneses/{id}/fotos/{fotoId}': jpeg,
      'GET /publico/marcas/{id}/logo': jpeg,
      [`POST /alunos/${ALUNO_ID}/fotos/comparacao`]: (pedido, route) => {
        expect(pedido.corpo).toMatchObject({
          formato: 'STORIES', comLogo: false, imagens: [{ fotoIds: ['f1', 'f5'] }],
          moldura: 'MARCA', titulo: '40 dias de evolução', etiquetas: true,
        });
        return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
      },
    });

    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
    await page.getByRole('tab', { name: 'Comparar' }).click();
    await page.getByRole('button', { name: 'Frente', exact: true }).click();
    await page.getByRole('button', { name: 'Primeira × última' }).click();
    await expect(page.getByText('01/01 → 10/02: −1,5 kg em 40 dias')).toBeVisible();

    await page.getByRole('button', { name: '10/01', exact: true }).click();
    await page.getByRole('button', { name: '20/01', exact: true }).click();
    await page.getByRole('button', { name: '01/02', exact: true }).click();
    const quinta = page.getByRole('button', { name: '10/02', exact: true });
    await expect(quinta).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: '01/02', exact: true }).click();
    await expect(page.getByRole('button', { name: '01/02', exact: true })).not.toHaveAttribute('aria-selected', 'true');

    const previa = page.getByLabel('Prévia da comparação');
    const caixas = await previa.locator('> div').all();
    expect(caixas.length).toBe(4);
    const pontos = await Promise.all(caixas.map(async (c) => caixaParada(c)));
    const ys = pontos.map((p) => p?.y ?? 0);
    const xs = pontos.map((p) => p?.x ?? 0);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(8);
    expect(xs[1]).toBeGreaterThan(xs[0]);
    expect(xs[3]).toBeGreaterThan(xs[2]);

    await page.getByRole('button', { name: 'Criar imagem' }).click();
    await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeDisabled();
    // A falta de autorização aparece uma vez só, como o motivo do botão.
    await expect(page.getByText('O aluno ainda não autorizou o uso das fotos para divulgação.', { exact: false })).toHaveCount(1);
    await page.getByRole('button', { name: 'Fechar' }).click();
    // Fechar a Folha volta a entrada dela no histórico (`history.go`, assíncrono); recarregar antes do `popstate` aborta a
    // navegação (ERR_ABORTED). Espera a entrada da Folha sair do histórico.
    await expect(page.getByRole('dialog', { name: 'Criar imagem' })).toHaveCount(0);
    await historicoAssentado(page);

    await page.route(`**/api/alunos/${ALUNO_ID}`, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      return json(route, { ...FICHA, usoDeImagemAutorizadoEm: '2026-10-01T12:00:00Z' });
    });
    await page.reload();
    await page.getByRole('tab', { name: 'Comparar' }).click();
    await page.getByRole('button', { name: 'Primeira × última' }).click();
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    await expect(page.getByText('Autorizado pelo aluno em 01/10/2026 para divulgação da consultoria')).toBeVisible();
    const dialog = page.getByRole('dialog', { name: 'Criar imagem' });
    const caixaDialog = await caixaParada(dialog);
    expect(caixaDialog).not.toBeNull();
    expect(caixaDialog!.x).toBeGreaterThanOrEqual(-1);
    expect(caixaDialog!.y).toBeGreaterThanOrEqual(-1);
    expect(caixaDialog!.width).toBeLessThanOrEqual(largura + 1);
    expect(caixaDialog!.height).toBeLessThanOrEqual(altura + 1);
    // A prévia nasce depois de medir o corpo da folha e as fotos chegam pela API: espera as duas.
    await expect(dialog.getByRole('application')).toHaveCount(2);
    const linhas = await Promise.all((await dialog.getByRole('application').all()).map(async (c) => (await caixa(c)).y));
    expect(Math.max(...linhas) - Math.min(...linhas)).toBeLessThan(8);
    await expect(page.getByRole('radio', { name: 'Quadrado' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('switch', { name: 'Baixar os três formatos' }).click();
    await expect(page.getByRole('button', { name: 'Baixar 3 imagens (.zip)' })).toBeVisible();
    await page.getByRole('switch', { name: 'Baixar os três formatos' }).click();
    await page.getByRole('radio', { name: 'Stories' }).click();
    const logo = page.getByRole('img', { name: 'Logo da consultoria', exact: true });
    await expect(logo).toBeVisible();
    await page.getByRole('switch', { name: 'Com a logo da consultoria' }).click();
    await expect(logo).toHaveCount(0);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar imagem' }).click();
    expect((await download).suggestedFilename()).toBe('stories.jpg');
    expect(errosDaPagina).toEqual([]);
    expect(pedidos.some((p) => p.caminho.endsWith('/fotos/comparacao'))).toBe(true);
  });

  test(`aluno autoriza na conta e compara no histórico em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: largura === 3440 ? 1440 : 900 });
    let autorizado = false;
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/uso-de-imagem': (_pedido, route) => json(route, { autorizadoEm: autorizado ? '2026-10-23T15:00:00Z' : null }),
      'PUT /aluno/uso-de-imagem': (pedido, route) => {
        autorizado = (pedido.corpo as { autorizado: boolean }).autorizado;
        return json(route, { autorizadoEm: '2026-10-23T15:00:00Z' });
      },
      'GET /aluno/fotos/linha-do-tempo': { corpo: FOTOS },
      'GET /aluno/fotos/{id}': jpeg,
      'GET /aluno/pesos': { corpo: [] },
      'GET /aluno/execucoes': { corpo: [] },
    });
    await page.goto('/aluno/conta');
    await page.getByRole('switch', { name: /Autorizo a consultoria/ }).click();
    await expect(page.getByText('Autorizado em 23/10/2026')).toBeVisible();

    await page.goto('/aluno/historico?aba=corpo');
    await page.getByRole('tab', { name: 'Comparar' }).click();
    await page.getByRole('button', { name: 'Primeira × última' }).click();
    await expect(page.getByText('01/01 → 10/02: −1,5 kg em 40 dias')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar imagem' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('uma imagem para cada pose: pares das duas datas, pela ordem', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const fotos: FotoDaLinha[] = [
    { fotoId: 'a1', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 0, pesoKg: 80 },
    { fotoId: 'a2', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 1, pesoKg: 80 },
    { fotoId: 'b1', origem: 'ATUALIZACAO', origemId: 'u2', data: '2026-02-20', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 0, pesoKg: 78 },
    { fotoId: 'b2', origem: 'ATUALIZACAO', origemId: 'u2', data: '2026-02-20', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 1, pesoKg: 78 },
    { fotoId: 'l1', origem: 'ATUALIZACAO', origemId: 'u1', data: '2026-01-01', perguntaId: 'livre', posicao: 'Foto livre', ordem: 0, pesoKg: 80 },
    { fotoId: 'l2', origem: 'ATUALIZACAO', origemId: 'u2', data: '2026-02-20', perguntaId: 'livre', posicao: 'Foto livre', ordem: 0, pesoKg: 78 },
  ];
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, marca: MARCA })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: '2026-10-01T12:00:00Z' } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: fotos },
    'GET /atualizacoes/{id}/fotos/{fotoId}': jpeg,
    [`POST /alunos/${ALUNO_ID}/fotos/comparacao`]: (pedido, route) => {
      expect(pedido.corpo).toMatchObject({
        formato: 'QUADRADO',
        comLogo: true,
        imagens: [{ fotoIds: ['a1', 'b1'] }, { fotoIds: ['a2', 'b2'] }, { fotoIds: ['l1', 'l2'] }],
      });
      return route.fulfill({ status: 200, contentType: 'application/zip', body: Buffer.from('PK') });
    },
  });

  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('tab', { name: 'Comparar' }).click();
  await page.getByRole('button', { name: 'Fotos em jejum', exact: true }).click();
  await page.getByRole('button', { name: 'Primeira × última' }).click();
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar imagem' });
  await expect(dialog.getByLabel('Prévia da imagem')).toHaveCount(1);
  await abrirAba(dialog, 'Fotos');
  await dialog.getByRole('switch', { name: 'Uma imagem para cada pose (3)' }).click();
  await expect(dialog.getByText('Fotos em jejum, 1, 1 de 3')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Pose anterior' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Próxima pose' }).click();
  await dialog.getByRole('button', { name: 'Próxima pose' }).click();
  await expect(dialog.getByText('Foto livre, 3 de 3')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar 3 imagens (.zip)' }).click();
  expect((await download).suggestedFilename()).toBe('comparacao.zip');
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Composição (passo 4b de `docs/planos/composicao-visual.md`): posição e tamanho medidos na tela, sem captura.

const TEMAS = {
  claro: { tema: 'CLARO' }, escuro: { tema: 'ESCURO' }, areia: { tema: 'AREIA' }, 'contraste-alto': { tema: 'CLARO', contraste: 'ALTO' },
} as const;
const AUTORIZADO_EM = '2026-10-01T12:00:00Z';

async function caixa(l: Locator) {
  const b = await caixaParada(l);
  expect(b).not.toBeNull();
  return b!;
}

/** O centro do elemento está na janela e nada o cobre (o `elementFromPoint` devolve ele ou um filho). */
function semNadaPorCima(l: Locator) {
  return l.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
    const no = document.elementFromPoint(x, y);
    return !!no && (no === e || e.contains(no));
  });
}

/** Contraste do texto com o primeiro fundo opaco atrás dele (WCAG 2.2, 1.4.3). */
function contraste(l: Locator) {
  return l.evaluate((e) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const luz = ([r, g, b]: number[]) => {
      const canal = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
    };
    let fundo: number[] | null = null;
    for (let no: Element | null = e; no && !fundo; no = no.parentElement) {
      const c = rgb(getComputedStyle(no).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] === 1)) fundo = c.slice(0, 3);
    }
    const [a, b] = [luz(rgb(getComputedStyle(e).color)), luz(fundo ?? [255, 255, 255])].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  });
}

async function abrirComparacao(page: Page, opcoes: {
  largura: number; altura: number; preferencias?: object; autorizadoEm?: string | null; fotos?: FotoDaLinha[];
  gerar?: Resposta; foto?: Resposta; logo?: Resposta;
}) {
  await page.setViewportSize({ width: opcoes.largura, height: opcoes.altura });
  await page.addInitScript(([id, pref]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(pref)),
    [TREINADOR.id, { dicaDoEnquadramentoVista: true, ...(opcoes.preferencias ?? TEMAS.claro) }] as const);
  const marca = { ...MARCA, logoUrl: '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo?v=1' };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, marca })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: opcoes.autorizadoEm === undefined ? AUTORIZADO_EM : opcoes.autorizadoEm } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: opcoes.fotos ?? FOTOS },
    'GET /atualizacoes/{id}/fotos/{fotoId}': opcoes.foto ?? jpeg,
    'GET /anamneses/{id}/fotos/{fotoId}': opcoes.foto ?? jpeg,
    'GET /publico/marcas/{id}/logo': opcoes.logo ?? jpeg,
    ...(opcoes.gerar ? { [`POST /alunos/${ALUNO_ID}/fotos/comparacao`]: opcoes.gerar } : {}),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('tab', { name: 'Comparar' }).click();
  await page.getByRole('button', { name: 'Primeira × última' }).click();
  return api;
}

const MARCA_DO_TESTE = { nomeDaMarca: MARCA.nome, corDaMarca: MARCA.corPrimaria, fonteDaMarca: MARCA.fonteTitulo } as const;
/** As opções com que a folha abre: moldura da marca, título do intervalo, etiquetas e a logo (1×1 no teste). A foto de 1×1 dá o quadro de 4:5. */
const AO_ABRIR: OpcoesDaArte = { proporcao: 4 / 5, moldura: 'MARCA', titulo: '40 dias de evolução', antes: 0, comMarca: true, logoLargura: 1, logoAltura: 1, ...MARCA_DO_TESTE };

const abrirAba = (dialogo: Locator, nome: 'Modelo' | 'Fotos' | 'Ajustar' | 'Texto') => dialogo.getByRole('tab', { name: nome, exact: true }).click();
/** As setas de mover, "Mexer nas duas juntas" e "Ver a foto inteira" ficam recolhidas na aba "Ajustar". */
async function abrirMaisAjustes(dialogo: Locator) {
  await abrirAba(dialogo, 'Ajustar');
  await dialogo.getByRole('button', { name: 'Mais ajustes' }).click();
}

async function abrirCriar(page: Page) {
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
  await expect(dialogo.getByRole('application').first()).toBeVisible();
  // O quadro das fotos só é o definitivo com o tamanho de todas; antes disso nada se ajusta.
  await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
  return dialogo;
}

/** Medidas da folha: mesa, prévia, controles, ação e o topo do rodapé. */
async function medirFolha(dialogo: Locator) {
  const acao = dialogo.getByRole('button', { name: /^Baixar/ });
  const status = dialogo.getByText(/^Autorizado pelo aluno em/);
  const mesa = await caixa(dialogo.getByTestId('mesa-da-previa'));
  const previa = await caixa(dialogo.getByLabel('Prévia da imagem'));
  const formato = await caixa(dialogo.getByRole('radio', { name: 'Stories' }));
  const botao = await caixa(acao);
  const topoDoRodape = (await status.count()) ? Math.min(botao.y, (await caixa(status)).y) : botao.y;
  return { acao, mesa, previa, formato, botao, topoDoRodape };
}

function proporcao(b: { width: number; height: number }) {
  return b.width / b.height;
}

const LARGURAS_DA_COMPOSICAO = [[390, 844], [768, 1024], [1280, 900], [1920, 1080]] as const;
const CASOS_DA_COMPOSICAO: (readonly [number, number, keyof typeof TEMAS])[] = [
  ...LARGURAS_DA_COMPOSICAO.flatMap(([l, a]) => (['claro', 'escuro'] as const).map((t) => [l, a, t] as const)),
  [390, 844, 'areia'], [1280, 900, 'areia'], [390, 844, 'contraste-alto'], [1280, 900, 'contraste-alto'],
];

for (const [largura, altura, tema] of CASOS_DA_COMPOSICAO) {
  test(`composição da comparação e da folha Criar imagem em ${largura}px, tema ${tema}`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, { largura, altura, preferencias: TEMAS[tema] });

    // 01: par de fotos junto, áreas iguais na proporção da foto, data e peso dentro da célula, resumo embaixo.
    const fileira = page.getByLabel('Prévia da comparação');
    // `.all()` não espera: a fileira pode estar montada antes das células.
    await expect(fileira.locator('> div')).toHaveCount(2);
    const celulas = await fileira.locator('> div').all();
    const [a, b] = await Promise.all(celulas.map(caixa));
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
    expect(b.x - (a.x + a.width)).toBeLessThanOrEqual(16);
    for (const celula of celulas) {
      const c = await caixa(celula);
      const foto = await caixa(celula.getByRole('img').first());
      // A imagem fica dentro da moldura de 1 px da `ImagemProtegida`.
      expect(Math.abs(foto.width - c.width)).toBeLessThanOrEqual(2);
      expect(Math.abs(proporcao(foto) - 3 / 4) / (3 / 4)).toBeLessThan(0.02);
      const legenda = await celula.locator('div[dir="auto"]').all();
      expect(legenda.length).toBe(2);
      for (const texto of legenda) {
        const t = await caixa(texto);
        expect(t.x).toBeGreaterThanOrEqual(c.x - 1);
        expect(t.y + t.height).toBeLessThanOrEqual(c.y + c.height + 1);
        expect(await contraste(texto)).toBeGreaterThanOrEqual(4.5);
      }
    }
    const resumo = page.getByText('01/01 → 10/02: −1,5 kg em 40 dias');
    const r = await caixa(resumo);
    expect(r.y).toBeGreaterThanOrEqual(Math.max(a.y + a.height, b.y + b.height));
    expect(Math.abs(r.x - a.x)).toBeLessThanOrEqual(1);
    expect(await contraste(resumo)).toBeGreaterThanOrEqual(4.5);
    // Criar imagem é do cartão, separada do Comparar: fica no topo, não embaixo das fotos.
    expect((await caixa(page.getByRole('button', { name: 'Criar imagem' }))).y).toBeLessThan(a.y);

    // 02: a folha abre com a ação à vista, sem rolar, e a prévia inteira acima do rodapé.
    const dialogo = await abrirCriar(page);
    await expect(dialogo.getByRole('application')).toHaveCount(2);
    const aberta = await medirFolha(dialogo);
    expect(await semNadaPorCima(aberta.acao)).toBe(true);
    expect(aberta.mesa.y).toBeGreaterThanOrEqual(0);
    expect(aberta.mesa.y + aberta.mesa.height).toBeLessThanOrEqual(aberta.topoDoRodape);
    // As molduras aparecem na abertura, sem rolar, também no celular.
    for (const nome of ['Nenhuma', 'Marca', 'Escura', 'Clara']) {
      const opcao = await caixa(dialogo.getByRole('radio', { name: nome }));
      expect(opcao.y + opcao.height).toBeLessThanOrEqual(aberta.topoDoRodape);
    }
    // No celular o formato começa na dobra: as medidas partem dele à vista.
    await dialogo.getByRole('radio', { name: 'Stories' }).scrollIntoViewIfNeeded();
    const inicio = await medirFolha(dialogo);
    expect(inicio.botao).toEqual(aberta.botao);
    if (largura >= 768) expect(inicio.formato.x).toBeGreaterThan(inicio.mesa.x + inicio.mesa.width);
    else expect(inicio.formato.y).toBeGreaterThan(inicio.mesa.y + inicio.mesa.height);

    // Prévia fiel ao arquivo em cada formato: fotos e logo no lugar da `arteDaComparacao`, na escala da tela, inteira dentro da
    // mesa. A mesa, os controles e a ação não saem do lugar ao trocar.
    // Sem moldura, as fotos coladas e a logo numa faixa embaixo, fora delas.
    const daMoldura = (['MARCA', null] as const).flatMap((m) => ([['Stories', 'STORIES'], ['Feed', 'FEED'], ['Quadrado', 'QUADRADO']] as [string, FormatoDaArte][])
      .map(([nome, formato]) => ({ nome, formato, opcoes: m ? AO_ABRIR : { ...AO_ABRIR, moldura: null, titulo: null } })));
    for (const { nome, formato, opcoes } of daMoldura) {
      await dialogo.getByRole('radio', { name: opcoes.moldura ? 'Marca' : 'Nenhuma' }).click();
      await dialogo.getByRole('radio', { name: nome, exact: true }).click();
      await expect.poll(async () => proporcao(await caixa(dialogo.getByLabel('Prévia da imagem')))).toBeCloseTo(LARGURA_DA_ARTE / ALTURAS[formato], 1);
      const m = await medirFolha(dialogo);
      expect(m.mesa).toEqual(inicio.mesa);
      expect(m.formato).toEqual(inicio.formato);
      expect(m.botao).toEqual(inicio.botao);
      expect(m.previa.x).toBeGreaterThanOrEqual(m.mesa.x);
      expect(m.previa.y).toBeGreaterThanOrEqual(m.mesa.y);
      expect(m.previa.x + m.previa.width).toBeLessThanOrEqual(m.mesa.x + m.mesa.width);
      expect(m.previa.y + m.previa.height).toBeLessThanOrEqual(m.mesa.y + m.mesa.height);
      const escala = m.previa.width / LARGURA_DA_ARTE;
      const noLugar = async (l: Locator, lugar: Retangulo) => {
        const c = await caixa(l);
        expect(Math.abs(c.x - m.previa.x - lugar.x * escala)).toBeLessThanOrEqual(2);
        expect(Math.abs(c.y - m.previa.y - lugar.y * escala)).toBeLessThanOrEqual(2);
        expect(Math.abs(c.width - lugar.largura * escala)).toBeLessThanOrEqual(2);
        expect(Math.abs(c.height - lugar.altura * escala)).toBeLessThanOrEqual(2);
      };
      const esperada = arteDaComparacao(formato, 2, opcoes);
      const quadros = await dialogo.getByRole('application').all();
      for (const [i, quadro] of quadros.entries()) await noLugar(quadro, lugaresDasFotos(esperada)[i]);
      await noLugar(dialogo.getByRole('img', { name: 'Logo da consultoria', exact: true }), esperada.elementos.find((e) => e.tipo === 'logo')!.lugar);
    }
    // Trocar de aba também não move a ação.
    await expect(dialogo.getByRole('tab')).toHaveText(['Modelo', 'Fotos', 'Ajustar', 'Texto']);
    for (const nome of ['Fotos', 'Ajustar', 'Texto', 'Modelo'] as const) {
      await abrirAba(dialogo, nome);
      expect(await caixa(inicio.acao)).toEqual(inicio.botao);
      expect((await caixa(dialogo.getByTestId('mesa-da-previa'))).height).toBe(inicio.mesa.height);
    }
    // A ação principal fica na borda direita do rodapé no PC e ocupa a largura no celular.
    const folha = await caixa(dialogo);
    expect(Math.abs(folha.x + folha.width - 16 - (inicio.botao.x + inicio.botao.width))).toBeLessThanOrEqual(2);
    if (largura < 768) expect(Math.abs(inicio.botao.x - (folha.x + 16))).toBeLessThanOrEqual(2);
    // O rodapé fica no pé da folha: a altura é fixa (90%) e o corpo cresce até ele, sem faixa vazia embaixo (P1).
    expect(await dialogo.evaluate((d) => d.getBoundingClientRect().bottom - d.lastElementChild!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(3);

    // 03: a autorização com a finalidade, uma vez só, como status; sempre à vista.
    await expect(dialogo.getByText(/^Autorizado pelo aluno em .* para divulgação da consultoria$/)).toHaveCount(1);
    expect(await contraste(dialogo.getByText(/^Autorizado pelo aluno em/))).toBeGreaterThanOrEqual(4.5);
    // Fim da rolagem: o último controle aparece inteiro, acima do rodapé, sem nada por cima.
    await dialogo.evaluate((d) => {
      for (const no of d.querySelectorAll<HTMLElement>('div')) {
        if (no.scrollHeight > no.clientHeight + 1 && getComputedStyle(no).overflowY !== 'visible') no.scrollTop = no.scrollHeight;
      }
    });
    const interruptor = dialogo.getByRole('switch', { name: 'Com a logo da consultoria' });
    const fim = await caixa(interruptor);
    expect(fim.y + fim.height).toBeLessThanOrEqual((await medirFolha(dialogo)).topoDoRodape);
    expect(await semNadaPorCima(interruptor)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test(`sem autorização, o motivo aparece uma vez e a ação fica à vista em ${largura}px`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, { largura, altura, autorizadoEm: null });
    const dialogo = await abrirCriar(page);
    const acao = dialogo.getByRole('button', { name: 'Baixar imagem' });
    await expect(acao).toBeDisabled();
    await expect(dialogo.getByText(/autoriz/i)).toHaveCount(1);
    const motivo = dialogo.getByText(/^O aluno ainda não autorizou/);
    expect(await semNadaPorCima(motivo)).toBe(true);
    expect(await contraste(motivo)).toBeGreaterThanOrEqual(4.5);
    const b = await caixa(acao);
    expect(b.y + b.height).toBeLessThanOrEqual(altura);
    expect(errosDaPagina).toEqual([]);
  });

  test(`erro ao gerar aparece junto da ação, que não sai do lugar, em ${largura}px`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, {
      largura, altura, gerar: (_p, route) => json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Não foi possível gerar a imagem.' }, 500),
    });
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
    const acao = dialogo.getByRole('button', { name: 'Baixar imagem' });
    const antes = await caixa(acao);
    await acao.click();
    const alerta = dialogo.getByRole('alert');
    await expect(alerta).toBeVisible();
    expect(await semNadaPorCima(alerta)).toBe(true);
    const depois = await caixa(acao);
    expect(Math.abs(depois.y - antes.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(depois.x + depois.width - (antes.x + antes.width))).toBeLessThanOrEqual(1);
    expect(await semNadaPorCima(acao)).toBe(true);
    await expect(acao).toBeEnabled();
    expect(errosDaPagina).toEqual([]);
  });

  test(`autorização revogada ao gerar trava a ação com um motivo só em ${largura}px`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, {
      largura, altura,
      gerar: (_p, route) => json(route, { codigo: 'USO_DE_IMAGEM_NAO_AUTORIZADO', mensagem: 'O aluno não autorizou o uso das fotos.' }, 409),
    });
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
    await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
    await expect(dialogo.getByRole('button', { name: 'Baixar imagem' })).toBeDisabled();
    await expect(dialogo.getByText(/autoriz/i)).toHaveCount(1);
    await expect(dialogo.getByRole('alert')).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('no formato, o foco do teclado é distinto da opção marcada', async ({ page }) => {
  await abrirComparacao(page, { largura: 1280, altura: 900 });
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
  const stories = dialogo.getByRole('radio', { name: 'Stories' });
  const feed = dialogo.getByRole('radio', { name: 'Feed', exact: true });
  await stories.click();
  await page.keyboard.press('ArrowLeft');
  await expect(feed).toBeFocused();
  await expect(feed).toHaveAttribute('aria-checked', 'false');
  await expect(stories).toHaveAttribute('aria-checked', 'true');
  const estilo = (l: Locator) => l.evaluate((e) => {
    const s = getComputedStyle(e);
    return { foco: e.matches(':focus-visible'), contorno: s.outlineStyle, fundo: s.backgroundColor };
  });
  const focado = await estilo(feed);
  // A cor da marcada chega por transição: medir no meio dela daria um branco quase opaco.
  await stories.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((t) => t.finished)));
  const marcado = await estilo(stories);
  expect(focado.foco).toBe(true);
  expect(focado.contorno).not.toBe('none');
  expect(marcado.contorno).toBe('none');
  expect(focado.fundo).not.toBe(marcado.fundo);
  // Marcado pelo mouse e com o ponteiro longe: a seleção invertida não depende do hover.
  await feed.click();
  await page.mouse.move(0, 0);
  await expect(feed).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await estilo(feed)).fundo).toBe(marcado.fundo);
  expect(await contraste(feed.locator('div[dir="auto"]').first())).toBeGreaterThanOrEqual(4.5);
});

// ---------------------------------------------------------------------------------------------------------------------
// Enquadramento (F6, R1130-C74): zoom, arrastar e girar cada foto antes de gerar; o corpo do pedido leva `ajustes`.
// A foto é um PNG fictício 300×400 (grade e um bloco no canto), para o zoom e o giro mexerem na caixa da imagem.

const PNG = pngDeTeste(300, 400);
function png(_pedido: unknown, route: Parameters<typeof json>[0]) {
  return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
}
/** O quadro de uma foto na proporção: 3:4 com as duas de pé; com uma deitada, a média para em 4:5. */
const geo = (proporcao: number): Geometria => ({
  foto: { largura: 300, altura: 400 }, quadro: lugaresDasFotos(arteDaComparacao('QUADRADO', 2, { ...AO_ABRIR, proporcao }))[0], cobrir: true,
});

/** A imagem dentro do quadro (passa do quadro com zoom; com giro, a caixa é a girada). */
async function caixaDaFoto(quadro: Locator) {
  return caixa(quadro.locator('img').first());
}

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  for (const tema of ['claro', 'escuro'] as const) {
    test(`enquadra com teclado, mouse e roda, e o pedido leva os ajustes, em ${largura}px, tema ${tema}`, async ({ page }) => {
      const corpos: PedidoDeComparacao[] = [];
      const { errosDaPagina } = await abrirComparacao(page, {
        largura, altura, preferencias: TEMAS[tema], foto: png,
        gerar: (pedido, route) => {
          corpos.push(pedido.corpo as PedidoDeComparacao);
          return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
        },
      });
      const dialogo = await abrirCriar(page);
      await expect(dialogo.getByRole('application')).toHaveCount(2);
      const primeira = dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ });
      const segunda = dialogo.getByRole('application', { name: /^Enquadrar foto de 10\/02/ });
      const restaurar = dialogo.getByRole('button', { name: 'Restaurar enquadramento' });
      // Tocar na foto abre a aba "Ajustar" com os controles dela, sem mexer na foto; no padrão, "Restaurar" diz por que não vale.
      await expect(dialogo.getByTestId('controles-da-foto')).toHaveCount(0);
      await primeira.click();
      await expect(dialogo.getByRole('tab', { name: 'Ajustar' })).toHaveAttribute('aria-selected', 'true');
      await expect(dialogo.getByRole('group', { name: 'Ajustar foto de Início · 01/01' })).toBeVisible();
      await expect(dialogo.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
      // Zoom mínimo 1: a foto sempre cobre o quadro.
      await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeDisabled();
      await expect(restaurar).toBeDisabled();
      // 10/12 (item 1b): no PC o motivo fica na dica do botão (mouse ou foco), sem linha solta; no celular, sob o botão.
      if (largura >= 768) {
        await restaurar.hover();
        // A dica mora num portal fora do painel do diálogo (15/12): a busca é na página.
        await expect(page.getByTestId('dica-do-botao')).toHaveText('Já está no enquadramento original.');
        await page.mouse.move(0, 0);
      } else {
        await expect(dialogo.getByText('Já está no enquadramento original.')).toBeVisible();
      }
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 100%');

      // Teclado: `+` aproxima 25%, setas movem 2% do quadro, `]` gira à direita (duas vezes = 180).
      const antes = await caixaDaFoto(primeira);
      await primeira.focus();
      await page.keyboard.press('+');
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
      await expect.poll(async () => (await caixaDaFoto(primeira)).width).toBeGreaterThan(antes.width * 1.2);
      const aproximada = await caixaDaFoto(primeira);
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
      await expect.poll(async () => (await caixaDaFoto(primeira)).x).toBeGreaterThan(aproximada.x);
      await page.keyboard.press(']');
      await page.keyboard.press(']');
      await expect(restaurar).toBeEnabled();

      // Mouse: Ctrl + roda aproxima no ponteiro e escolhe a foto; arrastar a leva junto.
      const quadro = await caixa(segunda);
      const meio = { x: quadro.x + quadro.width / 2, y: quadro.y + quadro.height / 2 };
      await page.mouse.move(meio.x, quadro.y + quadro.height * 0.25);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 140%');
      await expect(dialogo.getByRole('group', { name: 'Ajustar foto de 10/02' })).toBeVisible();
      const fotoAntes = await caixaDaFoto(segunda);
      await page.mouse.move(meio.x, meio.y);
      await page.mouse.down();
      await page.mouse.move(meio.x + 40, meio.y, { steps: 8 });
      await page.mouse.up();
      await expect.poll(async () => (await caixaDaFoto(segunda)).x).toBeGreaterThan(fotoAntes.x + 10);
      // 10/12 (item 1b): o zoom é um deslizante com a porcentagem ao lado.
      await expect(dialogo.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '140%');
      await expect(dialogo.getByText('140%', { exact: true })).toBeVisible();

      const download = page.waitForEvent('download');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await download;
      expect(corpos).toHaveLength(1);
      let esperado = ajustePadrao();
      esperado = zoomPorPasso(esperado, geo(3 / 4), 1);
      for (let i = 0; i < 3; i++) esperado = moverPorTeclado(esperado, geo(3 / 4), 1, 0, false);
      esperado = girarAjuste(girarAjuste(esperado, geo(4 / 5), 'direita'), geo(3 / 4), 'direita');
      const [a1, a2] = corpos[0].ajustes ?? [];
      expect(corpos[0].ajustes).toHaveLength(2);
      expect(a1).toMatchObject({ fotoId: 'f1', zoom: 1.25, rotacao: 180 });
      expect(a1.centroX).toBeCloseTo(esperado.centroX, 6);
      expect(a1.centroY).toBeCloseTo(esperado.centroY, 6);
      expect(a2).toMatchObject({ fotoId: 'f5', rotacao: 0 });
      expect(a2.zoom).toBeCloseTo(Math.exp(1 / 3), 3);
      expect(a2.centroX).toBeLessThan(0.5);

      // Reabrir: o rascunho continua. `0` restaura a primeira; "Restaurar enquadramento" a segunda; o pedido sai sem `ajustes`.
      await expect(dialogo).toHaveCount(0);
      await historicoAssentado(page);
      await abrirCriar(page);
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
      await primeira.focus();
      await page.keyboard.press('0');
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 100%');
      await segunda.click();
      await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 140%');
      await restaurar.click();
      await expect(restaurar).toBeDisabled();
      await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 100%');
      const outro = page.waitForEvent('download');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await outro;
      expect(corpos).toHaveLength(2);
      expect(corpos[1]).not.toHaveProperty('ajustes');
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('roda numa foto e na outra sem pausa: os dois ajustes ficam, e restaurar logo depois da roda não volta atrás', async ({ page }) => {
  const corpos: PedidoDeComparacao[] = [];
  const { errosDaPagina } = await abrirComparacao(page, {
    largura: 1280, altura: 900, foto: png,
    gerar: (pedido, route) => {
      corpos.push(pedido.corpo as PedidoDeComparacao);
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
    },
  });
  const dialogo = await abrirCriar(page);
  const quadros = dialogo.getByRole('application');
  // Tudo num passo só da página: dentro dos 150 ms em que a roda ainda não gravou, em máquina rápida ou lenta.
  const semPausa = (rodarEm: number[], teclaNaPrimeira?: string) => quadros.evaluateAll((nos, [quais, tecla]) => {
    for (const i of quais) {
      const c = nos[i].getBoundingClientRect();
      nos[i].dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: c.x + c.width / 2, clientY: c.y + c.height / 2, bubbles: true, cancelable: true }));
    }
    if (tecla) nos[0].dispatchEvent(new KeyboardEvent('keydown', { key: tecla, bubbles: true, cancelable: true }));
  }, [rodarEm, teclaNaPrimeira] as const);
  const original = await caixaDaFoto(quadros.first());

  await semPausa([0], '0');
  await page.waitForTimeout(400);
  await expect(quadros.first()).toHaveAccessibleName(/zoom 100%/);
  expect(await caixaDaFoto(quadros.first())).toEqual(original);

  await semPausa([0, 1]);
  await expect(quadros.nth(1)).toHaveAccessibleName(/zoom 140%/);
  await expect(quadros.first()).toHaveAccessibleName(/zoom 140%/);
  const download = page.waitForEvent('download');
  await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
  await download;
  expect(corpos[0].ajustes?.map((a) => a.fotoId)).toEqual(['f1', 'f5']);
  for (const a of corpos[0].ajustes!) expect(a.zoom).toBeCloseTo(Math.exp(1 / 3), 3);
  expect(errosDaPagina).toEqual([]);
});

test('sem autorização dá para enquadrar, e o Baixar continua bloqueado', async ({ page }) => {
  const { errosDaPagina } = await abrirComparacao(page, { largura: 1280, altura: 900, autorizadoEm: null, foto: png });
  const dialogo = await abrirCriar(page);
  await dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ }).click();
  await dialogo.getByRole('button', { name: 'Aproximar' }).click();
  await expect(dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ })).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
  await dialogo.getByRole('button', { name: 'Girar à esquerda' }).click();
  await expect(dialogo.getByRole('button', { name: 'Restaurar enquadramento' })).toBeEnabled();
  await expect(dialogo.getByRole('button', { name: 'Baixar imagem' })).toBeDisabled();
  await expect(dialogo.getByText(/autoriz/i)).toHaveCount(1);
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Modal reorganizado (10/12, plano `ajuste-de-foto-10-12.md`, Parte A): a foto escolhida na prévia, o
// zoom deslizante, girar, restaurar, a grade só durante o gesto e o Baixar com os ajustes (E4: nos três formatos).

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test(`escolhe a foto na prévia, ajusta e baixa os três formatos em ${largura}px`, async ({ page }) => {
    const corpos: PedidoDeComparacao[] = [];
    const { errosDaPagina } = await abrirComparacao(page, {
      largura, altura, foto: png,
      gerar: (pedido, route) => {
        corpos.push(pedido.corpo as PedidoDeComparacao);
        return route.fulfill({ status: 200, contentType: 'application/zip', body: JPEG });
      },
    });
    const dialogo = await abrirCriar(page);
    await expect(dialogo.getByRole('application')).toHaveCount(2);
    const primeira = dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ });
    const segunda = dialogo.getByRole('application', { name: /^Enquadrar foto de 10\/02/ });
    const deslizante = dialogo.getByRole('slider', { name: 'Zoom' });
    const guias = dialogo.getByTestId('guias-do-enquadramento');
    // Sem foto tocada, a aba "Ajustar" diz o que fazer.
    await abrirAba(dialogo, 'Ajustar');
    await expect(dialogo.getByText('Toque numa foto da prévia para aproximar, mover ou girar.')).toBeVisible();
    // Tocar numa foto da prévia só a escolhe (não mexe nela); pelo teclado, Enter.
    await segunda.click();
    await expect(dialogo.getByRole('group', { name: 'Ajustar foto de 10/02' })).toBeVisible();
    await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 100%');
    await primeira.focus();
    await page.keyboard.press('Enter');
    await expect(dialogo.getByRole('group', { name: 'Ajustar foto de Início · 01/01' })).toBeVisible();
    // Parada, a prévia fica sem grade.
    await expect(guias).toHaveCount(0);

    // Deslizante: End vai ao máximo, Home ao mínimo (100%, a foto cobre o quadro), as setas andam 5%. Mexer liga a grade, que some parada.
    await deslizante.focus();
    await page.keyboard.press('End');
    await expect(deslizante).toHaveAttribute('aria-valuetext', '300%');
    await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 300%');
    await expect(guias).toBeVisible();
    await expect(guias).toHaveCount(0, { timeout: 3000 });
    await page.keyboard.press('Home');
    await expect(deslizante).toHaveAttribute('aria-valuenow', '100');
    await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeDisabled();
    await page.keyboard.press('ArrowRight');
    await expect(deslizante).toHaveAttribute('aria-valuenow', '105');
    // − e + nas pontas, de 25 em 25; os botões de mover fazem o que o arrasto faz (WCAG 2.5.7).
    await dialogo.getByRole('button', { name: 'Aproximar' }).click();
    await expect(deslizante).toHaveAttribute('aria-valuenow', '130');
    await abrirMaisAjustes(dialogo);
    // Medida dentro do quadro: no celular o toque pode rolar o corpo.
    const noQuadro = async () => (await caixaDaFoto(primeira)).y - (await caixa(primeira)).y;
    const parada = await noQuadro();
    await dialogo.getByRole('button', { name: 'Mover para baixo' }).click();
    await expect.poll(noQuadro).toBeGreaterThan(parada + 2);

    // Girar e restaurar.
    await dialogo.getByRole('button', { name: 'Girar à direita' }).click();
    const restaurar = dialogo.getByRole('button', { name: 'Restaurar enquadramento' });
    await expect(restaurar).toBeEnabled();
    await restaurar.click();
    await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 100%');
    await expect(restaurar).toBeDisabled();

    // A segunda foto: teclado no quadro (setas, +) e a grade só um instante.
    await segunda.focus();
    await page.keyboard.press('+');
    await page.keyboard.press('ArrowLeft');
    await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 125%');
    await expect(guias).toHaveCount(0, { timeout: 3000 });
    await dialogo.getByRole('button', { name: 'Girar à esquerda' }).click();

    // Os três formatos: o pedido sai com TODOS e o ajuste da segunda foto, que o servidor prende em cada lugar.
    await abrirAba(dialogo, 'Modelo');
    await dialogo.getByRole('switch', { name: 'Baixar os três formatos' }).click();
    const download = page.waitForEvent('download');
    await dialogo.getByRole('button', { name: 'Baixar 3 imagens (.zip)' }).click();
    expect((await download).suggestedFilename()).toBe('comparacao.zip');
    expect(corpos).toHaveLength(1);
    expect(corpos[0].formato).toBe('TODOS');
    expect(corpos[0].ajustes).toHaveLength(1);
    expect(corpos[0].ajustes![0]).toMatchObject({ fotoId: 'f5', zoom: 1.25, rotacao: 270 });
    expect(errosDaPagina).toEqual([]);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Alinhar corpos (AD-3, plano `antes-e-depois-alinhar.md`). As fotos são bonecos desenhados em SVG, de proporção, tamanho e
// altura diferentes: o pescoço e o umbigo têm lugar conhecido, e a conferência é na tela, pela caixa da imagem.

interface Boneco { largura: number; altura: number; pescoco: number; umbigo: number; cor: string }
/** 9:16 e 3:4, com o segundo corpo menor e mais alto na foto. Frações da altura da foto. */
const ANTES: Boneco = { largura: 540, altura: 960, pescoco: 0.24, umbigo: 0.47, cor: '#8a5a44' };
const DEPOIS: Boneco = { largura: 600, altura: 800, pescoco: 0.3, umbigo: 0.46, cor: '#5a6f8a' };

function boneco({ largura: l, altura: a, pescoco, umbigo, cor }: Boneco): string {
  const [x, p, u] = [l / 2, pescoco * a, umbigo * a];
  const d = u - p;
  const membro = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${cor}" stroke-width="${d * 0.3}" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l}" height="${a}"><rect width="${l}" height="${a}" fill="#dfe3e6"/><rect y="${a * 0.86}" width="${l}" height="${a * 0.14}" fill="#b9b2a6"/>`
    + `<circle cx="${x}" cy="${p - d * 0.42}" r="${d * 0.34}" fill="${cor}"/><rect x="${x - d * 0.45}" y="${p}" width="${d * 0.9}" height="${d * 1.5}" rx="${d * 0.2}" fill="${cor}"/>`
    + membro(x - d * 0.55, p + d * 0.2, x - d * 0.75, p + d * 1.4) + membro(x + d * 0.55, p + d * 0.2, x + d * 0.75, p + d * 1.4)
    + membro(x - d * 0.25, p + d * 1.5, x - d * 0.28, p + d * 2.9) + membro(x + d * 0.25, p + d * 1.5, x + d * 0.28, p + d * 2.9)
    + `<rect x="${x - d * 0.47}" y="${p + d * 1.15}" width="${d * 0.94}" height="${d * 0.55}" fill="#222"/><circle cx="${x}" cy="${u}" r="${d * 0.05}" fill="#fff"/></svg>`;
}
const bonecos: Resposta = (pedido, route) => route.fulfill({
  status: 200, contentType: 'image/svg+xml', body: boneco(pedido.caminho.endsWith('/f1') ? ANTES : DEPOIS),
});

/** Onde o pescoço e o umbigo aparecem na tela, em px a partir do alto do quadro, e se a foto cobre o quadro inteiro. */
async function corpoNaTela(quadro: Locator, b: Boneco) {
  const [q, f] = [await quadro.boundingBox(), await quadro.locator('img').first().boundingBox()];
  expect(q && f).toBeTruthy();
  expect(f!.x).toBeLessThanOrEqual(q!.x + 0.1);
  expect(f!.y).toBeLessThanOrEqual(q!.y + 0.1);
  expect(f!.x + f!.width).toBeGreaterThanOrEqual(q!.x + q!.width - 0.1);
  expect(f!.y + f!.height).toBeGreaterThanOrEqual(q!.y + q!.height - 0.1);
  return { pescoco: f!.y + b.pescoco * f!.height - q!.y, umbigo: f!.y + b.umbigo * f!.height - q!.y };
}
async function conferirAlinhados(dialogo: Locator) {
  const quadros = dialogo.getByRole('application');
  const [a, d] = [await corpoNaTela(quadros.nth(0), ANTES), await corpoNaTela(quadros.nth(1), DEPOIS)];
  expect(Math.abs(a.pescoco - d.pescoco)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(a.umbigo - d.umbigo)).toBeLessThanOrEqual(1.5);
}
/** Toca no pescoço e no umbigo da foto da vez. */
async function marcarBoneco(passo: Locator, b: Boneco) {
  const alvo = passo.getByRole('application');
  await expect(passo.getByTestId('ponto-pescoco')).toBeVisible();
  for (const y of [b.pescoco, b.umbigo]) {
    const c = await caixa(alvo);
    await alvo.click({ position: { x: c.width / 2, y: y * c.height } });
  }
}
async function alinharPorToque(page: Page, dialogo: Locator) {
  await abrirAba(dialogo, 'Ajustar');
  await dialogo.getByRole('button', { name: 'Alinhar corpos' }).click();
  const passo = page.getByRole('dialog', { name: 'Alinhar corpos' });
  await expect(passo.getByText('Toque na base do pescoço')).toBeVisible();
  await marcarBoneco(passo, ANTES);
  await passo.getByRole('button', { name: 'Próxima foto' }).click();
  await expect(passo.getByText('Foto 2 de 2 · 10/02')).toBeVisible();
  await marcarBoneco(passo, DEPOIS);
  await passo.getByRole('button', { name: 'Alinhar corpos' }).click();
  await expect(passo).toHaveCount(0);
  await expect(dialogo.getByText('Corpos alinhados: mesmo tamanho e mesma altura.')).toBeVisible();
}

/** Os dois pontos de cada foto pelo teclado, a partir do meio, de 1 em 1%: sempre o mesmo alinhamento. */
async function marcarPorTeclado(page: Page, passo: Locator) {
  const levar = async (para: number) => {
    const passos = Math.round((para - 0.5) * 100);
    const tecla = passos < 0 ? 'ArrowUp' : 'ArrowDown';
    for (let i = 0; i < Math.floor(Math.abs(passos) / 10); i++) await page.keyboard.press(`Shift+${tecla}`);
    for (let i = 0; i < Math.abs(passos) % 10; i++) await page.keyboard.press(tecla);
    await page.keyboard.press('Enter');
  };
  for (const [i, b] of [ANTES, DEPOIS].entries()) {
    await expect(passo.getByText(`Foto ${i + 1} de 2`)).toBeVisible();
    await expect(passo.getByRole('application')).toBeFocused();
    await expect(passo.getByTestId('ponto-pescoco')).toBeVisible();
    await levar(b.pescoco);
    await levar(b.umbigo);
    await page.keyboard.press('Enter');
  }
  await expect(passo).toHaveCount(0);
}

const PASTA_DAS_CAPTURAS = process.env.CAPTURAS_PASTA;
const capturar = async (page: Page, nome: string) => {
  if (PASTA_DAS_CAPTURAS) await page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/${nome}.png` });
};

for (const [largura, altura, tema] of [[390, 844, 'claro'], [1280, 900, 'escuro']] as const) {
  test(`Stories sem moldura: o fundo é a primeira foto desfocada, girada com ela; só some quando as fotos enchem o quadro (${largura}px)`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, { largura, altura, preferencias: TEMAS[tema], foto: bonecos });
    const dialogo = await abrirCriar(page);
    await abrirAba(dialogo, 'Modelo');
    await dialogo.getByRole('radio', { name: 'Nenhuma' }).click();
    await dialogo.getByRole('radio', { name: 'Stories', exact: true }).click();
    const fundo = dialogo.getByTestId('mesa-da-previa').getByTestId('fundo-desfocado');
    await expect(fundo.locator('img')).toHaveCount(2);
    await expect(fundo.locator('img').last()).toHaveCSS('filter', /^blur\(/);
    const [doFundo, daPrevia] = [await caixa(fundo), await caixa(dialogo.getByLabel('Prévia da imagem'))];
    for (const lado of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(doFundo[lado] - daPrevia[lado])).toBeLessThanOrEqual(1);
    await capturar(page, `desfoque-${largura}-stories`);
    // Girar a primeira foto gira o fundo junto.
    await dialogo.getByRole('application').first().click();
    await dialogo.getByRole('button', { name: /^Girar.*direita/ }).click();
    await expect.poll(() => fundo.locator('img').last().evaluate((e) => {
      for (let no: Element | null = e; no; no = no.parentElement) if (getComputedStyle(no).transform !== 'none') return true;
      return false;
    })).toBe(true);
    await capturar(page, `desfoque-${largura}-girado`);
    await abrirAba(dialogo, 'Modelo');
    await dialogo.getByRole('radio', { name: 'Feed', exact: true }).click();
    // No Feed ele é a faixa da logo; sem a logo, as duas fotos enchem a imagem.
    await expect(fundo).toBeVisible();
    await dialogo.getByRole('switch', { name: 'Com a logo da consultoria' }).click();
    await expect(fundo).toHaveCount(0);
    // A Escura também não deixa faixa lisa no Stories.
    await dialogo.getByRole('radio', { name: 'Escura' }).click();
    await dialogo.getByRole('radio', { name: 'Stories', exact: true }).click();
    await expect(fundo).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, altura] of [[360, 740], [390, 844], [1280, 900], [1920, 1080]] as const) {
  for (const tema of ['claro', 'escuro'] as const) {
    test(`alinha os corpos com toques e mexe nas duas juntas em ${largura}px, tema ${tema}`, async ({ page }) => {
      const corpos: PedidoDeComparacao[] = [];
      const nome = `${tema}-${largura}`;
      const { errosDaPagina } = await abrirComparacao(page, {
        largura, altura, preferencias: TEMAS[tema], foto: bonecos,
        gerar: (pedido, route) => {
          corpos.push(pedido.corpo as PedidoDeComparacao);
          return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
        },
      });
      const dialogo = await abrirCriar(page);
      const quadros = dialogo.getByRole('application');
      await capturar(page, `${nome}-1-abre`);
      // Medido a partir da mesa: no celular o corpo pode ter rolado.
      const lugares = async () => {
        await abrirAba(dialogo, 'Modelo');
        const [m, f] = [await caixa(dialogo.getByTestId('mesa-da-previa')), await caixa(dialogo.getByRole('radio', { name: 'Stories' }))];
        return { largura: m.width, altura: m.height, formatoX: f.x - m.x, formatoY: f.y - m.y };
      };
      const antes = await lugares();
      await abrirAba(dialogo, 'Ajustar');

      await dialogo.getByRole('button', { name: 'Alinhar corpos' }).click();
      const passo = page.getByRole('dialog', { name: 'Alinhar corpos' });
      await expect(passo.getByTestId('ponto-pescoco')).toBeVisible();
      await capturar(page, `${nome}-2-pescoco`);
      // Encostar abre a lupa no canto oposto; soltar marca e segue para o umbigo.
      const alvo = await caixa(passo.getByRole('application'));
      await page.mouse.move(alvo.x + alvo.width / 2, alvo.y + ANTES.pescoco * alvo.height);
      await page.mouse.down();
      await expect(passo.getByTestId('lupa')).toBeVisible();
      // A lupa nunca cobre o ponto que amplia.
      const [lupa, marca] = [await caixa(passo.getByTestId('lupa')), await caixa(passo.getByTestId('ponto-pescoco'))];
      expect(lupa.x + lupa.width <= marca.x || lupa.x >= marca.x + marca.width).toBe(true);
      await capturar(page, `${nome}-3-lupa`);
      await page.mouse.up();
      await expect(passo.getByTestId('lupa')).toHaveCount(0);
      await expect(passo.getByText('Toque no umbigo', { exact: true })).toBeVisible();
      await passo.getByRole('application').click({ position: { x: alvo.width / 2, y: ANTES.umbigo * alvo.height } });
      await expect(passo.getByText('Confira os dois pontos')).toBeVisible();
      await capturar(page, `${nome}-4-confira`);
      await passo.getByRole('button', { name: 'Próxima foto' }).click();
      await marcarBoneco(passo, DEPOIS);
      await passo.getByRole('button', { name: 'Alinhar corpos' }).click();
      await expect(passo).toHaveCount(0);

      // Mesmo tamanho e mesma altura na tela, sem faixa, e nada saiu do lugar.
      await expect(dialogo.getByText('Corpos alinhados: mesmo tamanho e mesma altura.')).toBeVisible();
      await conferirAlinhados(dialogo);
      expect(await lugares()).toEqual(antes);
      await abrirMaisAjustes(dialogo);
      const juntas = dialogo.getByRole('switch', { name: 'Mexer nas duas juntas' });
      await expect(juntas).toHaveAttribute('aria-checked', 'true');
      await capturar(page, `${nome}-5-alinhado`);

      // Juntas ao vivo: antes de soltar o mouse a outra foto já andou junto.
      await quadros.nth(0).click();
      await dialogo.getByRole('button', { name: 'Aproximar' }).click();
      await conferirAlinhados(dialogo);
      const [antesA, antesB] = [await quadros.nth(0).locator('img').first().boundingBox(), await quadros.nth(1).locator('img').first().boundingBox()];
      const q = await caixa(quadros.nth(0));
      await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2);
      await page.mouse.down();
      // O gesto só começa depois de 10 px, e o deslocamento conta dali.
      await page.mouse.move(q.x + q.width / 2, q.y + q.height / 2 + 30, { steps: 10 });
      await expect.poll(async () => (await quadros.nth(0).locator('img').first().boundingBox())!.y).toBeGreaterThan(antesA!.y + 3);
      const [vivaA, vivaB] = [await quadros.nth(0).locator('img').first().boundingBox(), await quadros.nth(1).locator('img').first().boundingBox()];
      expect(Math.abs((vivaA!.y - antesA!.y) - (vivaB!.y - antesB!.y))).toBeLessThanOrEqual(0.5);
      await conferirAlinhados(dialogo);
      await page.mouse.up();
      await conferirAlinhados(dialogo);
      await page.mouse.move(0, 0);
      await expect(dialogo.getByTestId('guias-do-enquadramento')).toHaveCount(0);
      await capturar(page, `${nome}-6-controles`);

      // Alinhados em todos os formatos, com e sem moldura (o quadro muda de proporção, e a conta é refeita).
      await abrirAba(dialogo, 'Modelo');
      for (const f of ['Stories', 'Feed']) {
        await dialogo.getByRole('radio', { name: f, exact: true }).click();
        await conferirAlinhados(dialogo);
        await capturar(page, `${nome}-7-${f.toLowerCase()}`);
      }
      for (const f of ['Quadrado', 'Stories', 'Feed']) {
        await dialogo.getByRole('radio', { name: 'Nenhuma' }).click();
        await dialogo.getByRole('radio', { name: f, exact: true }).click();
        // A foto que volta ao enquadramento original desliza até ele.
        await expect(() => conferirAlinhados(dialogo)).toPass({ timeout: 3000 });
        await capturar(page, `${nome}-8-sem-moldura-${f.toLowerCase()}`);
      }
      // Sem moldura não há título nem "Ver a foto inteira".
      await abrirAba(dialogo, 'Texto');
      await expect(dialogo.getByText(/^Sem moldura, a imagem não leva título/)).toBeVisible();
      await expect(dialogo.getByRole('textbox', { name: 'Título (opcional)' })).toHaveCount(0);
      await quadros.nth(0).click();
      await abrirMaisAjustes(dialogo);
      await expect(dialogo.getByRole('button', { name: 'Mover para baixo' })).toBeVisible();
      await expect(dialogo.getByRole('switch', { name: 'Ver a foto inteira' })).toHaveCount(0);

      const download = page.waitForEvent('download');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await download;
      expect(corpos[0].imagens).toEqual([{ fotoIds: ['f1', 'f5'] }]);
      expect(corpos[0]).not.toHaveProperty('moldura');
      expect(corpos[0]).not.toHaveProperty('titulo');
      // Neste quadro uma das fotos já fica alinhada no enquadramento original, e quem está nele não vai no pedido.
      expect(corpos[0].ajustes!.length).toBeGreaterThanOrEqual(1);
      for (const a of corpos[0].ajustes!) expect(a.zoom).toBeGreaterThanOrEqual(1);
      // Os pontos ficam no aparelho.
      expect(JSON.stringify(corpos[0])).not.toMatch(/marcas|pescoco|referencia/);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('alinha só com o teclado, avisa ponto fora de ordem, e Esc sai sem mudar nada', async ({ page }) => {
  const { errosDaPagina } = await abrirComparacao(page, { largura: 1280, altura: 900, foto: bonecos });
  const dialogo = await abrirCriar(page);
  const alinhar = dialogo.getByRole('button', { name: 'Alinhar corpos' });
  const passo = page.getByRole('dialog', { name: 'Alinhar corpos' });
  await abrirAba(dialogo, 'Ajustar');
  await alinhar.focus();
  await page.keyboard.press('Enter');
  const alvo = passo.getByRole('application');
  await expect(alvo).toBeFocused();
  // Esc sai só do alinhamento: a folha de trás continua, com o foco no botão e as fotos como estavam.
  await page.keyboard.press('Escape');
  await expect(passo).toHaveCount(0);
  await expect(dialogo).toBeVisible();
  await expect(alinhar).toBeFocused();
  await expect(dialogo.getByRole('application').first()).toHaveAccessibleName(/zoom 100%/);

  await page.keyboard.press('Enter');
  await expect(alvo).toBeFocused();
  // O foco chega antes da foto; as teclas só valem com ela na tela.
  const naTela = () => expect(passo.getByTestId('ponto-pescoco')).toBeVisible();
  await naTela();
  // O ponto nasce no meio: Shift + seta anda 10%, a seta 1%. Os dois no mesmo lugar não servem.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(passo.getByRole('button', { name: 'Próxima foto' })).toBeDisabled();
  await expect(passo.getByText('O ponto 2 precisa ficar abaixo do pescoço.')).toBeVisible();
  await passo.getByRole('button', { name: 'Refazer os pontos desta foto' }).click();
  await alvo.focus();
  await marcarPorTeclado(page, passo);
  await expect(dialogo.getByText('Corpos alinhados: mesmo tamanho e mesma altura.')).toBeVisible();
  await conferirAlinhados(dialogo);
  await expect(alinhar).toBeFocused();
  expect(errosDaPagina).toEqual([]);
});

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test(`ver a foto inteira, realinhar, girar e restaurar em ${largura}px`, async ({ page }) => {
    const corpos: PedidoDeComparacao[] = [];
    const { errosDaPagina } = await abrirComparacao(page, {
      largura, altura, foto: bonecos,
      gerar: (pedido, route) => {
        corpos.push(pedido.corpo as PedidoDeComparacao);
        return route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
      },
    });
    const dialogo = await abrirCriar(page);
    const [primeira, segunda] = [dialogo.getByRole('application').nth(0), dialogo.getByRole('application').nth(1)];
    const juntas = dialogo.getByRole('switch', { name: 'Mexer nas duas juntas' });
    const inteira = dialogo.getByRole('switch', { name: 'Ver a foto inteira' });
    await alinharPorToque(page, dialogo);

    // Inteira: o quadro toma a proporção dela (9:16), "juntas" desliga, e a outra continua cobrindo o quadro.
    await primeira.click();
    await abrirMaisAjustes(dialogo);
    await inteira.click();
    await expect(juntas).toHaveAttribute('aria-checked', 'false');
    await expect.poll(async () => proporcao(await caixa(primeira))).toBeCloseTo(9 / 16, 1);
    const [q, f] = [await caixa(primeira), await caixaDaFoto(primeira)];
    expect(Math.abs(q.height - f.height)).toBeLessThanOrEqual(2);
    expect(Math.abs(q.width - f.width)).toBeLessThanOrEqual(2);
    await corpoNaTela(segunda, DEPOIS);
    await capturar(page, `claro-${largura}-9-inteira`);
    const download = page.waitForEvent('download');
    await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
    await download;
    expect(corpos[0].imagens).toEqual([{ fotoIds: ['f1', 'f5'], fotoInteira: 'f1' }]);

    // Reabrir e tocar em "Alinhar corpos": os pontos já existem, então alinha direto e desliga a foto inteira.
    await expect(dialogo).toHaveCount(0);
    await historicoAssentado(page);
    await abrirCriar(page);
    await abrirMaisAjustes(dialogo);
    await dialogo.getByRole('button', { name: 'Alinhar corpos' }).click();
    await expect(page.getByRole('dialog', { name: 'Alinhar corpos' })).toHaveCount(0);
    await conferirAlinhados(dialogo);
    await primeira.click();
    await expect(inteira).toHaveAttribute('aria-checked', 'false');

    // Girar muda o quadro das duas, e as duas seguem cobertas. De volta de pé, os corpos se alinham sozinhos.
    await dialogo.getByRole('button', { name: 'Girar à direita' }).click();
    await expect.poll(async () => proporcao(await caixa(primeira))).toBeCloseTo(4 / 5, 1);
    await corpoNaTela(segunda, DEPOIS);
    await dialogo.getByRole('button', { name: 'Girar à esquerda' }).click();
    await conferirAlinhados(dialogo);

    // Restaurar com "juntas" vale para as duas e apaga os pontos: "Alinhar corpos" volta a pedir os toques.
    await dialogo.getByRole('button', { name: 'Restaurar enquadramento' }).click();
    await expect(primeira).toHaveAccessibleName(/zoom 100%/);
    await expect(segunda).toHaveAccessibleName(/zoom 100%/);
    await expect(dialogo.getByRole('button', { name: 'Corrigir os pontos' })).toHaveCount(0);
    await dialogo.getByRole('button', { name: 'Alinhar corpos' }).click();
    await expect(page.getByRole('dialog', { name: 'Alinhar corpos' }).getByText('Foto 1 de 2 · Início · 01/01')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });

  test(`foto que não carrega trava os ajustes com o motivo, e tentar de novo libera, em ${largura}px`, async ({ page }) => {
    let falha: 'api' | 'arquivo' | null = 'api';
    const { errosDaPagina } = await abrirComparacao(page, {
      largura, altura,
      foto: (pedido, route) => {
        if (!falha || !pedido.caminho.endsWith('/f5')) return bonecos(pedido, route);
        return falha === 'arquivo' ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: 'quebrado' })
          : json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Não foi possível abrir a foto.' }, 500);
      },
    });
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
    await abrirAba(dialogo, 'Ajustar');
    await expect(dialogo.getByText('A foto não carregou.')).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeDisabled();
    // Baixar continua possível: o servidor calcula com o arquivo.
    await expect(dialogo.getByRole('button', { name: 'Baixar imagem' })).toBeEnabled();
    await capturar(page, `claro-${largura}-10-erro`);
    // Arquivo que chega e não abre é erro também, e tentar de novo baixa outra vez.
    const tentar = dialogo.getByRole('button', { name: /não foi possível carregar/ });
    falha = 'arquivo';
    const quebrada = page.waitForResponse((r) => r.url().endsWith('/f5') && r.ok());
    await tentar.click();
    await quebrada;
    await expect(tentar).toBeVisible();
    falha = null;
    await tentar.click();
    await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
    await expect(dialogo.getByText('A foto não carregou.')).toHaveCount(0);

    // Reabrir sem rede: o tamanho já é conhecido, então nada trava.
    falha = 'api';
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await historicoAssentado(page);
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    await expect(tentar).toBeVisible();
    await abrirAba(dialogo, 'Ajustar');
    await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
    expect(errosDaPagina).toEqual([]);
  });
}

for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
  test(`primeira vez: a dica fica junto da prévia, e não volta depois de vista, em ${largura}px`, async ({ page }) => {
    const { errosDaPagina } = await abrirComparacao(page, { largura, altura, foto: bonecos, preferencias: { ...TEMAS.claro, dicaDoEnquadramentoVista: false } });
    const dialogo = await abrirCriar(page);
    const dica = dialogo.getByTestId('dica-da-primeira-vez');
    await expect(dica.getByRole('listitem')).toHaveText(largura < 768
      ? ['Toque na foto e arraste para mover.', 'Aproxime com dois dedos.', 'Alinhe os corpos marcando dois pontos.']
      : ['Arraste a foto para mover.', 'Aproxime com a roda do mouse.', 'Alinhe os corpos marcando dois pontos.']);
    // À vista ao abrir, embaixo da prévia, com o "Alinhar corpos" entre as duas.
    const [mesa, alinhar, d] = [await caixa(dialogo.getByTestId('mesa-da-previa')), await caixa(dialogo.getByRole('button', { name: 'Alinhar corpos' })), await caixa(dica)];
    expect(alinhar.y).toBeGreaterThanOrEqual(mesa.y + mesa.height);
    expect(d.y).toBeGreaterThanOrEqual(alinhar.y + alinhar.height);
    expect(d.y + d.height).toBeLessThanOrEqual((await medirFolha(dialogo)).topoDoRodape);
    await capturar(page, `dica-${largura}`);
    await dica.getByRole('button', { name: 'Entendi' }).click();
    await expect(dica).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await historicoAssentado(page);
    await page.getByRole('button', { name: 'Criar imagem' }).click();
    await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
    await expect(dica).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('fechar sem tocar em "Entendi" também conta como vista', async ({ page }) => {
  await abrirComparacao(page, { largura: 1280, altura: 900, foto: bonecos, preferencias: { ...TEMAS.claro, dicaDoEnquadramentoVista: false } });
  const dialogo = await abrirCriar(page);
  await expect(dialogo.getByTestId('dica-da-primeira-vez')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
  await historicoAssentado(page);
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
  await expect(dialogo.getByTestId('dica-da-primeira-vez')).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// A imagem baixada é a da prévia. Os arquivos de `paridade-comparacao/` saem da API de verdade (o teste de integração
// `oArquivoEODaPrevia` os confere): aqui o pedido da tela tem de ser o deles, e a prévia, a mesma imagem, pixel a pixel.

const PARIDADE = resolve(__dirname, '../../api/src/test/resources/paridade-comparacao');
const deParidade = (arquivo: string) => readFileSync(`${PARIDADE}/${arquivo}`);
const CASOS_DA_PARIDADE = JSON.parse(deParidade('casos.json').toString('utf8')) as { nome: string; pedido: PedidoDeComparacao }[];
/** De 0 a 255: folga do desfoque (o do navegador não é o do Java), da borda das letras e do JPEG. */
const MEDIA_MAXIMA = 4;
const PIOR_MAXIMO = 42;
const NOME_DO_FORMATO = { QUADRADO: 'Quadrado', FEED: 'Feed', STORIES: 'Stories' } as const;
const NOME_DA_MOLDURA = { MARCA: 'Marca', ESCURA: 'Escura', CLARA: 'Clara' } as const;
const FOTOS_DA_PARIDADE: FotoDaLinha[] = [{ ...FOTOS[0], fotoId: 'antes' }, { ...FOTOS[4], fotoId: 'depois' }];

/** A prévia no lugar exato em que está na tela: o recorte do Playwright arredonda para o px inteiro e deslocaria tudo. */
async function recorteDaPrevia(page: Page, previa: Locator) {
  const { x, y, width, height } = await caixa(previa);
  return { imagem: (await page.screenshot()).toString('base64'), lugar: [x, y, width, height].map((v) => v * 3) };
}

/**
 * Quanto a prévia difere do arquivo, de 0 a 255, com os dois a 1/4 do tamanho do arquivo: a média, e o pior quadrado de 48 px,
 * para uma peça fora do lugar não se perder nela. Cada quadrado é procurado até 4 px em volta: a prévia é desenhada em px
 * inteiros de uma imagem várias vezes menor.
 */
function diferenca(page: Page, previa: Awaited<ReturnType<typeof recorteDaPrevia>>, arquivo: Buffer, altura: number) {
  return page.evaluate(async ([de, lugar, para, alto]) => {
    const [L, A, LADO, FOLGA] = [270, Math.round(alto / 4), 12, 1];
    const ler = async (base64: string, recorte?: number[]) => {
      const img = new Image();
      img.src = `data:image/*;base64,${base64}`;
      await img.decode();
      const g = Object.assign(document.createElement('canvas'), { width: L, height: A }).getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      const [x, y, w, h] = recorte ?? [0, 0, img.width, img.height];
      g.drawImage(img, x, y, w, h, 0, 0, L, A);
      return g.getImageData(0, 0, L, A).data;
    };
    const [p, q] = [await ler(de, lugar), await ler(para)];
    const noQuadrado = (x0: number, y0: number, dx: number, dy: number) => {
      let [soma, n] = [0, 0];
      for (let y = y0; y < Math.min(A, y0 + LADO); y++) {
        for (let x = x0; x < Math.min(L, x0 + LADO); x++) {
          if (x + dx < 0 || x + dx >= L || y + dy < 0 || y + dy >= A) return Infinity;
          const [k, m] = [(y * L + x) * 4, ((y + dy) * L + x + dx) * 4];
          soma += (Math.abs(p[k] - q[m]) + Math.abs(p[k + 1] - q[m + 1]) + Math.abs(p[k + 2] - q[m + 2])) / 3;
          n++;
        }
      }
      return soma / n;
    };
    const quadrados: number[] = [];
    for (let y = 0; y < A; y += LADO) {
      for (let x = 0; x < L; x += LADO) {
        let menor = Infinity;
        for (let dy = -FOLGA; dy <= FOLGA; dy++) for (let dx = -FOLGA; dx <= FOLGA; dx++) menor = Math.min(menor, noQuadrado(x, y, dx, dy));
        quadrados.push(menor);
      }
    }
    return { media: quadrados.reduce((s, d) => s + d, 0) / quadrados.length, pior: Math.max(...quadrados) };
  }, [previa.imagem, previa.lugar, arquivo.toString('base64'), altura] as const);
}

test.describe('a imagem baixada é a da prévia', () => {
  test.use({ deviceScaleFactor: 3 });
  for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
    for (const { nome, pedido } of CASOS_DA_PARIDADE) {
      test(`${nome} em ${largura}px`, async ({ page }) => {
        const corpos: PedidoDeComparacao[] = [];
        const { errosDaPagina } = await abrirComparacao(page, {
          largura, altura, fotos: FOTOS_DA_PARIDADE,
          foto: (p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: deParidade(p.caminho.endsWith('/antes') ? 'antes.jpg' : 'depois.jpg') }),
          logo: (_, route) => route.fulfill({ status: 200, contentType: 'image/png', body: deParidade('logo.png') }),
          gerar: (p, route) => {
            corpos.push(p.corpo as PedidoDeComparacao);
            return route.fulfill({ status: 200, contentType: 'image/jpeg', body: deParidade(`${nome}.jpg`) });
          },
        });
        const dialogo = await abrirCriar(page);
        await dialogo.getByRole('radio', { name: pedido.moldura ? NOME_DA_MOLDURA[pedido.moldura] : 'Nenhuma' }).click();
        await dialogo.getByRole('radio', { name: NOME_DO_FORMATO[pedido.formato as FormatoDaArte], exact: true }).click();
        await dialogo.getByRole('button', { name: 'Alinhar corpos' }).click();
        await marcarPorTeclado(page, page.getByRole('dialog', { name: 'Alinhar corpos' }));
        if (nome.includes('girada')) {
          // Fora do alinhamento: uma foto aproximada, deslocada e girada.
          await dialogo.getByRole('button', { name: 'Corrigir os pontos' }).waitFor();
          const segunda = dialogo.getByRole('application').nth(1);
          await segunda.focus();
          await page.keyboard.press('0');
          for (const tecla of ['+', '+', 'ArrowLeft', 'Shift+ArrowUp', ']']) await page.keyboard.press(tecla);
          await abrirAba(dialogo, 'Modelo');
        }
        // A grade some parada, e as fotos terminam de deslizar.
        await page.mouse.move(0, 0);
        await expect(dialogo.getByTestId('guias-do-enquadramento')).toHaveCount(0);
        const previa = dialogo.getByLabel('Prévia da imagem');
        await previa.scrollIntoViewIfNeeded();
        await capturar(page, `item17-previa-${nome}-${largura}`);

        let foto = await recorteDaPrevia(page, previa);
        await expect(async () => {
          foto = await recorteDaPrevia(page, previa);
          const d = await diferenca(page, foto, deParidade(`${nome}.jpg`), ALTURAS[pedido.formato as FormatoDaArte]);
          expect(d.media).toBeLessThan(MEDIA_MAXIMA);
          expect(d.pior).toBeLessThan(PIOR_MAXIMO);
        }).toPass({ timeout: 5000 });
        // A régua enxerga: 2% para o lado já não passa, nem qualquer outro arquivo do mesmo formato.
        const [x, y, l, a] = foto.lugar;
        const torta = await diferenca(page, { ...foto, lugar: [x + l * 0.02, y, l, a] }, deParidade(`${nome}.jpg`), ALTURAS[pedido.formato as FormatoDaArte]);
        expect(torta.pior).toBeGreaterThan(PIOR_MAXIMO);
        for (const outro of CASOS_DA_PARIDADE.filter((c) => c.nome !== nome && c.pedido.formato === pedido.formato)) {
          const errada = await diferenca(page, foto, deParidade(`${outro.nome}.jpg`), ALTURAS[pedido.formato as FormatoDaArte]);
          expect(errada.pior).toBeGreaterThan(PIOR_MAXIMO);
        }

        const download = page.waitForEvent('download');
        await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
        expect(readFileSync(await (await download).path())).toEqual(deParidade(`${nome}.jpg`));
        expect(corpos).toEqual([pedido]);
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
});

test('Esc fecha a folha Criar imagem', async ({ page }) => {
  await abrirComparacao(page, { largura: 1280, altura: 900, foto: png });
  const dialogo = await abrirCriar(page);
  await page.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);
});

// ---------------------------------------------------------------------------------------------------------------------
// Criar imagem (E4, 23/12): pose e datas, inverter, título do intervalo real, moldura e o que a API recusa.

const DUAS_POSES: FotoDaLinha[] = [
  ...FOTOS,
  { fotoId: 'c1', origem: 'ANAMNESE', origemId: 'n1', data: '2026-01-01', perguntaId: 'costas', posicao: 'Costas', ordem: 0, pesoKg: 80 },
];

test('trocar de pose depois de alinhar tira o "Corpos alinhados"; inverter não', async ({ page }) => {
  const { errosDaPagina } = await abrirComparacao(page, {
    largura: 1280, altura: 900, foto: bonecos,
    fotos: [...DUAS_POSES, { ...DUAS_POSES[5], fotoId: 'c2', origem: 'ATUALIZACAO', origemId: 'u4', data: '2026-02-10' }],
  });
  const dialogo = await abrirCriar(page);
  await alinharPorToque(page, dialogo);
  const alinhados = dialogo.getByText('Corpos alinhados: mesmo tamanho e mesma altura.');
  await abrirAba(dialogo, 'Fotos');
  await dialogo.getByRole('button', { name: 'Inverter' }).click();
  await expect(dialogo.getByRole('application').first()).toHaveAccessibleName(/^Enquadrar foto de 10\/02/);
  await abrirAba(dialogo, 'Ajustar');
  await expect(alinhados).toBeVisible();
  await abrirAba(dialogo, 'Fotos');
  await dialogo.getByRole('radio', { name: 'Costas' }).click();
  await expect(dialogo.getByRole('img', { name: /^Costas/ })).toHaveCount(2);
  await abrirAba(dialogo, 'Ajustar');
  // O resultado só aparece com as fotos carregadas: esperar por elas para a ausência valer.
  await expect(dialogo.getByRole('button', { name: 'Alinhar corpos' })).toBeEnabled();
  await expect(alinhados).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  for (const tema of ['claro', 'escuro'] as const) {
    test(`escolhe datas, inverte, edita o título e a API recusa o nome em ${largura}px, tema ${tema}`, async ({ page }) => {
      const corpos: PedidoDeComparacao[] = [];
      const recusa = 'Tire o nome do aluno: a imagem de divulgação não identifica quem está na foto.';
      const { errosDaPagina } = await abrirComparacao(page, {
        largura, altura, preferencias: TEMAS[tema], foto: png, fotos: DUAS_POSES,
        gerar: (pedido, route) => {
          corpos.push(pedido.corpo as PedidoDeComparacao);
          return corpos.length === 1
            ? json(route, { codigo: 'TITULO_INVALIDO', mensagem: recusa, fieldErrors: [{ field: 'titulo', message: recusa }] }, 422)
            : route.fulfill({ status: 200, contentType: 'image/jpeg', body: JPEG });
        },
      });
      await page.getByRole('tab', { name: 'Lista', exact: true }).click();
      const dialogo = await abrirCriar(page);
      const previa = dialogo.getByLabel('Prévia da imagem');
      await expect(previa).toHaveAccessibleName('Prévia da imagem, Quadrado, título “40 dias de evolução”');
      await abrirAba(dialogo, 'Fotos');
      // Pose com uma data só não serve para antes e depois, e diz por quê.
      await expect(dialogo.getByRole('radio', { name: 'Costas' })).toBeDisabled();
      await expect(dialogo.getByText('Costas: só tem fotos de uma data.')).toBeVisible();

      // Trocar a data da esquerda: o título acompanha o intervalo. Inverter muda a ordem, não o que é "Antes".
      await dialogo.getByRole('button', { name: /^Foto da esquerda/ }).click();
      await page.getByRole('option', { name: '20/01/2026' }).click();
      await expect(previa).toHaveAccessibleName(/21 dias de evolução/);
      await dialogo.getByRole('button', { name: 'Inverter' }).click();
      const quadros = dialogo.getByRole('application');
      await expect(quadros.first()).toHaveAccessibleName(/^Enquadrar foto de 10\/02/);
      await expect(previa.locator('text').filter({ hasText: /^(Antes|Depois)$/ })).toHaveText(['Depois', 'Antes']);

      // Título: os prontos do intervalo, o aviso de tempo diferente e a recusa de peso, que não chega à API.
      await abrirAba(dialogo, 'Texto');
      const campo = dialogo.getByRole('textbox', { name: 'Título (opcional)' });
      await expect(campo).toHaveValue('21 dias de evolução');
      await dialogo.getByRole('radio', { name: '3 semanas de evolução' }).click();
      await expect(campo).toHaveValue('3 semanas de evolução');
      await campo.fill('90 dias de foco');
      await expect(dialogo.getByText('Entre as fotos há 21 dias. Confira o título.')).toBeVisible();
      await campo.fill('Menos 8 kg');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await expect(dialogo.getByText(/^Tire o peso e as medidas/)).toBeVisible();
      await expect(campo).toBeFocused();
      expect(corpos).toHaveLength(0);

      // O nome do aluno quem conhece é a API: o 422 vai para o campo e o que foi digitado fica.
      await campo.fill('Nome em 21 dias');
      await abrirAba(dialogo, 'Fotos');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await expect(dialogo.getByText(recusa)).toBeVisible();
      await expect(campo).toHaveValue('Nome em 21 dias');
      await campo.fill('21 dias de foco');
      await expect(dialogo.getByText(recusa)).toHaveCount(0);
      await abrirAba(dialogo, 'Modelo');
      await dialogo.getByRole('radio', { name: 'Escura' }).click();
      const download = page.waitForEvent('download');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      expect((await download).suggestedFilename()).toBe('quadrado.jpg');
      expect(corpos[1]).toEqual({
        formato: 'QUADRADO', comLogo: true, imagens: [{ fotoIds: ['f5', 'f3'] }], etiquetas: true, moldura: 'ESCURA', titulo: '21 dias de foco',
      });
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('sem duas datas da mesma pose, Criar imagem diz o que falta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, marca: MARCA })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: AUTORIZADO_EM } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: DUAS_POSES.filter((f) => f.data === '2026-01-01') },
    'GET /anamneses/{id}/fotos/{fotoId}': jpeg,
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await expect(page.getByRole('button', { name: 'Criar imagem' })).toBeDisabled();
  await expect(page.getByText('Precisa de fotos da mesma pose em duas datas.')).toBeVisible();
});
