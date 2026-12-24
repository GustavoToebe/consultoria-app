import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { ALTURAS, LARGURA_DA_ARTE, lugaresDasFotos, type FormatoDaArte, type Retangulo } from '../src/dominio/arte';
import { arteDaComparacao, type OpcoesDaArte, type PedidoDeComparacao } from '../src/dominio/comparacaoDeFotos';
import { ajustePadrao, girarAjuste, moverPorTeclado, zoomPorPasso, type Geometria } from '../src/dominio/enquadramento';
import { ALUNO, json, MARCA, PERMISSOES_TREINADOR, type Resposta, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { pngDeTeste } from './fotoDeTeste';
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
    await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);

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
    await page.getByRole('tab', { name: 'Título e marca' }).click();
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
  gerar?: Resposta; foto?: Resposta;
}) {
  await page.setViewportSize({ width: opcoes.largura, height: opcoes.altura });
  await page.addInitScript(([id, pref]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(pref)),
    [TREINADOR.id, opcoes.preferencias ?? TEMAS.claro] as const);
  const marca = { ...MARCA, logoUrl: '/publico/marcas/c0000000-0000-4000-8000-000000000001/logo?v=1' };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, marca })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: opcoes.autorizadoEm === undefined ? AUTORIZADO_EM : opcoes.autorizadoEm } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: opcoes.fotos ?? FOTOS },
    'GET /atualizacoes/{id}/fotos/{fotoId}': opcoes.foto ?? jpeg,
    'GET /anamneses/{id}/fotos/{fotoId}': opcoes.foto ?? jpeg,
    'GET /publico/marcas/{id}/logo': jpeg,
    ...(opcoes.gerar ? { [`POST /alunos/${ALUNO_ID}/fotos/comparacao`]: opcoes.gerar } : {}),
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  await page.getByRole('tab', { name: 'Comparar' }).click();
  await page.getByRole('button', { name: 'Primeira × última' }).click();
  return api;
}

const MARCA_DO_TESTE = { nomeDaMarca: MARCA.nome, corDaMarca: MARCA.corPrimaria, fonteDaMarca: MARCA.fonteTitulo } as const;
/** As opções com que a folha abre: moldura da marca, título do intervalo, etiquetas e a logo (1×1 no teste). */
const AO_ABRIR: OpcoesDaArte = { moldura: 'MARCA', titulo: '40 dias de evolução', antes: 0, comMarca: true, logoLargura: 1, logoAltura: 1, ...MARCA_DO_TESTE };

async function abrirCriar(page: Page, aba?: 'Título e marca' | 'Enquadrar') {
  await page.getByRole('button', { name: 'Criar imagem' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Criar imagem' });
  await expect(dialogo.getByRole('application').first()).toBeVisible();
  if (aba) await dialogo.getByRole('tab', { name: aba }).click();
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
    const dialogo = await abrirCriar(page, 'Título e marca');
    await expect(dialogo.getByRole('application')).toHaveCount(2);
    const inicio = await medirFolha(dialogo);
    expect(await semNadaPorCima(inicio.acao)).toBe(true);
    expect(inicio.mesa.y).toBeGreaterThanOrEqual(0);
    expect(inicio.mesa.y + inicio.mesa.height).toBeLessThanOrEqual(inicio.topoDoRodape);
    if (largura >= 768) expect(inicio.formato.x).toBeGreaterThan(inicio.mesa.x + inicio.mesa.width);
    else expect(inicio.formato.y).toBeGreaterThan(inicio.mesa.y + inicio.mesa.height);

    // Prévia fiel ao arquivo em cada formato: fotos e logo no lugar da `arteDaComparacao`, na escala da tela, inteira dentro da
    // mesa. A mesa, os controles e a ação não saem do lugar ao trocar.
    for (const [nome, formato] of [['Stories', 'STORIES'], ['Feed', 'FEED'], ['Quadrado', 'QUADRADO']] as [string, FormatoDaArte][]) {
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
      const esperada = arteDaComparacao(formato, 2, AO_ABRIR);
      const quadros = await dialogo.getByRole('application').all();
      for (const [i, quadro] of quadros.entries()) await noLugar(quadro, lugaresDasFotos(esperada)[i]);
      await noLugar(dialogo.getByRole('img', { name: 'Logo da consultoria', exact: true }), esperada.elementos.find((e) => e.tipo === 'logo')!.lugar);
    }
    // Trocar de aba também não move a ação.
    for (const nome of ['Fotos', 'Enquadrar', 'Título e marca']) {
      await dialogo.getByRole('tab', { name: nome }).click();
      expect((await medirFolha(dialogo)).botao).toEqual(inicio.botao);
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
const GEO: Geometria = { foto: { largura: 300, altura: 400 }, quadro: lugaresDasFotos(arteDaComparacao('QUADRADO', 2, AO_ABRIR))[0] };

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
      const dialogo = await abrirCriar(page, 'Enquadrar');
      await expect(dialogo.getByRole('application')).toHaveCount(2);
      const primeira = dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ });
      const segunda = dialogo.getByRole('application', { name: /^Enquadrar foto de 10\/02/ });
      const restaurar = dialogo.getByRole('button', { name: 'Restaurar enquadramento' });
      // Botões só depois de a foto dar o tamanho natural; no padrão, "Restaurar" fica desabilitado com o motivo.
      await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeEnabled();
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

      // Teclado: setas movem 2% do quadro, `+` aproxima 25%, `]` gira à direita (duas vezes = 180).
      const antes = await caixaDaFoto(primeira);
      await primeira.focus();
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
      await expect.poll(async () => (await caixaDaFoto(primeira)).x).toBeGreaterThan(antes.x);
      await page.keyboard.press('+');
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
      await expect.poll(async () => (await caixaDaFoto(primeira)).width).toBeGreaterThan(antes.width * 1.2);
      await page.keyboard.press(']');
      await page.keyboard.press(']');
      await expect(restaurar).toBeEnabled();

      // Mouse: arrastar a segunda foto a leva junto e a escolhe em "Ajustar a foto de"; Ctrl + roda aproxima no ponteiro.
      const quadro = await caixa(segunda);
      const fotoAntes = await caixaDaFoto(segunda);
      const meio = { x: quadro.x + quadro.width / 2, y: quadro.y + quadro.height / 2 };
      await page.mouse.move(meio.x, meio.y);
      await page.mouse.down();
      await page.mouse.move(meio.x + 40, meio.y, { steps: 8 });
      await page.mouse.up();
      await expect.poll(async () => (await caixaDaFoto(segunda)).x).toBeGreaterThan(fotoAntes.x + 10);
      await expect(dialogo.getByRole('radio', { name: '10/02' })).toHaveAttribute('aria-checked', 'true');
      await page.mouse.move(meio.x, quadro.y + quadro.height * 0.25);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 140%');
      // 10/12 (item 1b): o zoom é um deslizante com a porcentagem ao lado.
      await expect(dialogo.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '140%');
      await expect(dialogo.getByText('140%', { exact: true })).toBeVisible();

      const download = page.waitForEvent('download');
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await download;
      expect(corpos).toHaveLength(1);
      let esperado = ajustePadrao();
      for (let i = 0; i < 3; i++) esperado = moverPorTeclado(esperado, GEO, 1, 0, false);
      esperado = zoomPorPasso(esperado, GEO, 1);
      esperado = girarAjuste(girarAjuste(esperado, GEO, 'direita'), GEO, 'direita');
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
      await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
      await abrirCriar(page, 'Enquadrar');
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
      await primeira.focus();
      await page.keyboard.press('0');
      await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 100%');
      await dialogo.getByRole('radio', { name: '10/02' }).click();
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

test('sem autorização dá para enquadrar, e o Baixar continua bloqueado', async ({ page }) => {
  const { errosDaPagina } = await abrirComparacao(page, { largura: 1280, altura: 900, autorizadoEm: null, foto: png });
  const dialogo = await abrirCriar(page, 'Enquadrar');
  await dialogo.getByRole('button', { name: 'Aproximar' }).click();
  await expect(dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ })).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 125%');
  await dialogo.getByRole('button', { name: 'Girar à esquerda' }).click();
  await expect(dialogo.getByRole('button', { name: 'Restaurar enquadramento' })).toBeEnabled();
  await expect(dialogo.getByRole('button', { name: 'Baixar imagem' })).toBeDisabled();
  await expect(dialogo.getByText(/autoriz/i)).toHaveCount(1);
  expect(errosDaPagina).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// Modal reorganizado (10/12, plano `ajuste-de-foto-10-12.md`, Parte A): a foto escolhida pela miniatura e pela prévia, o
// zoom deslizante, girar, restaurar, a grade só durante o gesto e o Baixar com os ajustes (E4: nos três formatos).

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test(`escolhe a foto pela miniatura e pela prévia, ajusta e baixa os três formatos em ${largura}px`, async ({ page }) => {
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
    // Tocar numa foto da prévia abre os controles dela, sem mexer na foto.
    await dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ }).click();
    await expect(dialogo.getByRole('tab', { name: 'Enquadrar' })).toHaveAttribute('aria-selected', 'true');
    const miniaturaInicio = dialogo.getByRole('radio', { name: 'Início · 01/01' });
    const miniaturaFim = dialogo.getByRole('radio', { name: '10/02' });
    const primeira = dialogo.getByRole('application', { name: /^Enquadrar foto de Início · 01\/01/ });
    const segunda = dialogo.getByRole('application', { name: /^Enquadrar foto de 10\/02/ });
    const deslizante = dialogo.getByRole('slider', { name: 'Zoom' });
    const guias = dialogo.getByTestId('guias-do-enquadramento');
    await expect(miniaturaInicio).toHaveAttribute('aria-checked', 'true');
    await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeEnabled();
    // Parada, a prévia fica sem grade.
    await expect(guias).toHaveCount(0);

    // Pela prévia: tocar na outra foto só a escolhe (não mexe nela); pela miniatura, volta.
    await segunda.click();
    await expect(miniaturaFim).toHaveAttribute('aria-checked', 'true');
    await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 100%');
    await miniaturaInicio.click();
    await expect(miniaturaInicio).toHaveAttribute('aria-checked', 'true');
    await expect(miniaturaFim).toHaveAttribute('aria-checked', 'false');

    // Deslizante: End vai ao máximo, Home ao mínimo (a foto inteira cabe), as setas andam 5%. Mexer liga a grade, que some parada.
    await deslizante.focus();
    await page.keyboard.press('End');
    await expect(deslizante).toHaveAttribute('aria-valuetext', '300%');
    await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 300%');
    await expect(guias).toBeVisible();
    await expect(guias).toHaveCount(0, { timeout: 3000 });
    await page.keyboard.press('Home');
    const minimo = Number(await deslizante.getAttribute('aria-valuenow'));
    expect(minimo).toBeLessThan(100);
    await expect(dialogo.getByRole('button', { name: 'Afastar' })).toBeDisabled();
    await page.keyboard.press('ArrowRight');
    await expect(deslizante).toHaveAttribute('aria-valuenow', String(minimo + 5));
    // − e + nas pontas, de 25 em 25.
    await dialogo.getByRole('button', { name: 'Aproximar' }).click();
    await expect(deslizante).toHaveAttribute('aria-valuenow', String(minimo + 30));

    // Girar e restaurar.
    await dialogo.getByRole('button', { name: 'Girar à direita' }).click();
    const restaurar = dialogo.getByRole('button', { name: 'Restaurar enquadramento' });
    await expect(restaurar).toBeEnabled();
    await restaurar.click();
    await expect(primeira).toHaveAccessibleName('Enquadrar foto de Início · 01/01, zoom 100%');
    await expect(restaurar).toBeDisabled();

    // A segunda foto: escolhida pela miniatura, com a borda na prévia; teclado no quadro (setas, +) e a grade só um instante.
    await miniaturaFim.click();
    await segunda.focus();
    await page.keyboard.press('+');
    await page.keyboard.press('ArrowLeft');
    await expect(segunda).toHaveAccessibleName('Enquadrar foto de 10/02, zoom 125%');
    await expect(guias).toHaveCount(0, { timeout: 3000 });
    await dialogo.getByRole('button', { name: 'Girar à esquerda' }).click();

    // Os três formatos: o pedido sai com TODOS e o ajuste da segunda foto preso aos três lugares.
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
      await dialogo.getByRole('tab', { name: 'Título e marca' }).click();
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
      await dialogo.getByRole('tab', { name: 'Fotos' }).click();
      await dialogo.getByRole('button', { name: 'Baixar imagem' }).click();
      await expect(dialogo.getByText(recusa)).toBeVisible();
      await expect(campo).toHaveValue('Nome em 21 dias');
      await campo.fill('21 dias de foco');
      await expect(dialogo.getByText(recusa)).toHaveCount(0);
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
