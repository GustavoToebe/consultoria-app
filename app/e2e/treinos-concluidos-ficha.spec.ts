import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type {
  AlunoDetalhe, CardioDoTreinador, ComparacaoDoTreino, DiaDeTreino, NotasDoExercicioParaTreinadorResponse, SerieFeita, SessaoConcluidaDoServidor, TreinosMarcadosVistos,
} from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * Ficha › Acompanhamento › "Treinos concluídos" e o painel "Ver treino" (22/12): o cartão clicável com o comentário em destaque, o selo
 * "Dor" (quem decide é o servidor), os chips, a miniatura, o "Visto" que não empurra nada e o "Marcar todos"; no painel, os exercícios do
 * plano, todos, com as séries iguais juntas, o "antes", o recorde, a troca e o "Não fez", e o rodapé com Anterior e Próximo. API simulada,
 * só dados fictícios; relógio em segunda, 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-0000000000c1';
const VERSAO = 't0000000-0000-4000-8000-0000000000c1';
const id = (n: number) => `c0000000-0000-4000-8000-00000000000${n}`;
const FOTO = 'm0000000-0000-4000-8000-0000000000c1';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null, ativo: true, temAcesso: true,
  conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const base = { planoVersaoId: VERSAO, concluida: true, nome: null, inicioEm: null, esforco: null, comNota: false, midias: 0, vistoEm: null } as const;
const treinos = (): SessaoConcluidaDoServidor[] => [
  { ...base, id: id(1), sessaoUid: 'sa', sessaoNome: 'Costas', data: '2026-10-18', resultado: 'PARCIAL', duracaoSegundos: 1800, inicioEm: '2026-10-19T00:03:00Z',
    comentario: 'Senti dor na lombar e parei antes.', comentarioComDor: true, comNota: true, midias: 1, capa: { id: FOTO, tipo: 'FOTO' }, seriesFeitas: 5, seriesPrevistas: 21 },
  { ...base, id: id(2), sessaoUid: 'sb', sessaoNome: 'Pernas', data: '2026-10-17', resultado: 'COMPLETA', duracaoSegundos: 3900, esforco: 8,
    comentario: 'No fim a lombar travou.', comentarioComDor: true },
  { ...base, id: id(3), sessaoUid: 'sc', sessaoNome: 'Superiores', data: '2026-10-15', resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: 'O banco estava ocupado, substitui pela máquina.' },
  { ...base, id: id(4), sessaoUid: 'sb', sessaoNome: 'Pernas', data: '2026-10-13', resultado: 'COMPLETA', duracaoSegundos: 3000, comentario: null },
];

const serie = (n: number, carga: number, repeticoes: number, tipo = 'Working', concluida = true): SerieFeita =>
  ({ id: `s${n}`, serieUid: `su${n}`, tipo, trabalho: tipo === 'Working', carga, unidade: 'kg', repeticoes, concluida, observacao: null });
const dia = (data: string, sessaoUid: string, sessaoNome: string, exercicios: DiaDeTreino['sessoes'][number]['exercicios']): DiaDeTreino =>
  ({ data, sessoes: [{ sessaoUid, sessao: sessaoNome, planoVersaoId: VERSAO, exercicios }] });
const DIAS: DiaDeTreino[] = [
  dia('2026-10-17', 'sb', 'Pernas', [{ exercicioUid: 'p1', exercicioId: 'x-leg', nome: 'Leg press', grupoMuscular: 'Pernas', series: [serie(21, 120, 10)] }]),
  // Registrados fora da ordem do plano: o painel volta à ordem dele.
  dia('2026-10-18', 'sa', 'Costas', [
    { exercicioUid: 'c3', exercicioId: 'x-maq', nome: 'Elevação na máquina', grupoMuscular: 'Costas', series: [serie(5, 40, 10)] },
    { exercicioUid: 'c1', exercicioId: 'x-rem', nome: 'Remada curva', grupoMuscular: 'Costas',
      series: [serie(1, 20, 12, 'Warm up'), serie(2, 35, 12), serie(3, 35, 12), serie(4, 35, 12), serie(6, 37.5, 8)] },
    { exercicioUid: 'c4', exercicioId: 'x-ros', nome: 'Rosca direta com barra', grupoMuscular: 'Bíceps', series: [serie(7, 20, 10, 'Working', false)] },
  ]),
];

const item = (exercicioUid: string, exercicioId: string, nome: string, pedeRegistro = true) => ({ exercicioUid, exercicioId, nome, pedeRegistro });
const COMPARACAO: Record<string, ComparacaoDoTreino> = {
  [id(1)]: {
    plano: [
      item('c1', 'x-rem', 'Remada curva'), item('c2', 'x-pux', 'Puxada alta aberta'), item('c3', 'x-bar', 'Barra fixa'),
      item('c4', 'x-ros', 'Rosca direta com barra'), item('c5', 'x-mob', 'Mobilidade de ombros', false),
    ],
    anteriores: { c1: { carga: 32.5, repeticoes: 12, data: '2026-10-11' } }, recordes: ['c1'],
  },
  [id(2)]: { plano: [item('p1', 'x-leg', 'Leg press')], anteriores: {}, recordes: [] },
};
const NOTA = 'Senti a lombar na última série.';
const NOTAS: NotasDoExercicioParaTreinadorResponse = {
  notas: [{ id: 'n1', sessaoUid: 'sa', exercicioUid: 'c1', exercicioId: 'x-rem', exercicioNome: 'Remada curva', data: '2026-10-18', texto: NOTA, dor: true }], regraNotaNoTreino: false,
};

async function abrir(page: Page, o: { largura?: number; altura?: number; tema?: 'CLARO' | 'ESCURO'; lista?: SessaoConcluidaDoServidor[]; rotas?: RespostasApi } = {}) {
  await fixarHoje(page);
  await page.setViewportSize({ width: o.largura ?? 1280, height: o.altura ?? 900 });
  await page.addInitScript(([u, tema]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema, graficos: true })), [TREINADOR.id, o.tema ?? 'ESCURO'] as const);
  const lista = o.lista ?? treinos();
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR'], retornoHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ID}/agua`]: { corpo: [] },
    [`GET /alunos/${ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    [`GET /alunos/${ID}/sessoes-concluidas`]: { corpo: { totalConcluidos: lista.length, sessoes: lista } },
    [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: NOTAS },
    ...Object.fromEntries(lista.flatMap((s) => [
      [`GET /alunos/${ID}/sessoes-concluidas/${s.id}/comparacao`, { corpo: COMPARACAO[s.id!] ?? { plano: null, anteriores: {}, recordes: [] } }],
      [`GET /alunos/${ID}/sessoes-concluidas/${s.id}/midias`, { corpo: { midias: s.midias ? [{ id: FOTO, tipo: 'FOTO', ordem: 0, tamanho: 1000 }] : [] } }],
      [`PUT /alunos/${ID}/sessoes-concluidas/${s.id}/notas/visto`, { status: 204 }],
      [`PUT /alunos/${ID}/sessoes-concluidas/${s.id}/visto`, { corpo: { vistoEm: '2026-10-19T15:00:00Z' } }],
      [`DELETE /alunos/${ID}/sessoes-concluidas/${s.id}/visto`, { status: 204 }],
    ])),
    [`GET /alunos/${ID}/sessoes-concluidas/{sessaoId}/midias/{midiaId}/arquivo`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    // Como a API: treino com dor não é marcado, mesmo que alguém mande o id.
    [`POST /alunos/${ID}/sessoes-concluidas/vistos`]: (p, route) => {
      const ids = (p.corpo as { ids: string[] }).ids;
      const comDor = (i: string) => !!lista.find((s) => s.id === i)?.comentarioComDor;
      return json(route, { vistoEm: '2026-10-19T15:00:00Z', marcadas: ids.filter((i) => !comDor(i)), mantidasPorDor: ids.filter(comDor) } satisfies TreinosMarcadosVistos);
    },
    ...o.rotas,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=acompanhamento`);
  // A ficha em colunas só se arruma depois de medir: devolve com a lista parada, para medir e tocar no lugar certo.
  await expect(page.getByRole('listitem').or(page.getByRole('button', { name: 'Tentar de novo' })).first()).toBeVisible();
  await esperarAssentar(page, 'css:[data-testid="cartao"], [role="listitem"], li');
  return api;
}

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  fs.mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(pasta, `${nome}.png`) });
}
const ver = (page: Page, treino: string) => page.getByRole('button', { name: `Ver treino: ${treino}`, exact: true });
const linha = (page: Page, treino: string) => page.getByRole('listitem').filter({ has: ver(page, treino) });
const caixa = async (l: Locator) => (await caixaParada(l))!;
/** A folha abre e só então mede o que tem dentro. */
const painelAssentado = (page: Page) => esperarAssentar(page, 'css:[role="dialog"], [role="dialog"] [role="button"]');
const semRolagemHorizontal = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`cartão e painel do treino feito em parte (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    const api = await abrir(page, { largura, tema });
    const costas = linha(page, 'Costas · ontem');
    await expect(costas.getByText('“Senti dor na lombar e parei antes.”', { exact: true })).toBeVisible();
    for (const chip of ['Dor', 'Em parte · 5 de 21 séries', '30 min', '1 foto ou vídeo']) await expect(costas.getByText(chip, { exact: true })).toBeVisible();
    await expect(costas.getByRole('button', { name: 'Abrir a foto: Costas · ontem' })).toBeVisible();
    // O selo segue o servidor: nos dois com dor, e não no "substitui pela máquina".
    await expect(linha(page, 'Pernas · há 2 dias').getByText('Dor', { exact: true })).toBeVisible();
    await expect(linha(page, 'Superiores · há 4 dias').getByText('Dor', { exact: true })).toHaveCount(0);
    await expect(linha(page, 'Superiores · há 4 dias').getByText('Fiz tudo', { exact: true })).toBeVisible();
    await ver(page, 'Costas · ontem').scrollIntoViewIfNeeded();
    await capturar(page, `concluidos-lista-${largura}-${tema.toLowerCase()}`);
    await semRolagemHorizontal(page);

    // O cartão inteiro abre: o clique cai no comentário, não no botão.
    const comentario = await caixa(costas.getByText(/^“Senti dor/));
    await page.mouse.click(comentario.x + 10, comentario.y + 10);
    const painel = page.getByRole('dialog', { name: 'Costas' });
    await expect(painel.getByText('Remada curva', { exact: true })).toBeVisible();
    if (largura === 1280) expect((await caixa(painel)).width).toBeCloseTo(560, -1);
    for (const chip of ['ontem, 18/10 · 21:03', '30 min', 'Em parte · 5 de 21 séries']) await expect(painel.getByText(chip, { exact: true })).toBeVisible();
    await expect(painel.getByText(/Esforço|—/)).toHaveCount(0);
    await expect(painel.getByText('“Senti dor na lombar e parei antes.”', { exact: true })).toBeVisible();
    await capturar(page, `concluidos-painel-${largura}-${tema.toLowerCase()}`);

    // Todos os do plano, na ordem dele.
    const exercicios = painel.getByRole('listitem');
    await expect(exercicios).toHaveCount(5);
    const [remada, puxada, barra, rosca, mobilidade] = [0, 1, 2, 3, 4].map((i) => exercicios.nth(i));
    // Iguais juntas, diferentes separadas, com o antes, o recorde e a nota (com dor) junto do exercício.
    for (const t of ['Remada curva', 'Warm up · 20 kg × 12', 'Working 3× · 35 kg × 12', 'Working · 37,5 kg × 8', 'antes: 32,5 kg × 12', 'Recorde', 'Nota do aluno', `“${NOTA}”`, 'Dor']) {
      await expect(remada.getByText(t, { exact: true })).toBeVisible();
    }
    for (const naoFeito of [puxada, rosca]) await expect(naoFeito.getByText('Não fez', { exact: true })).toBeVisible();
    await expect(barra.getByText('Barra fixa', { exact: true })).toBeVisible();
    await expect(barra.getByText('Trocou por Elevação na máquina', { exact: true })).toBeVisible();
    // Exercício só de guia não tem o que marcar: não é "Não fez".
    await expect(mobilidade.getByText('Sem registro', { exact: true })).toBeVisible();
    await mobilidade.scrollIntoViewIfNeeded();
    await capturar(page, `concluidos-painel-fim-${largura}-${tema.toLowerCase()}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`marcar e desmarcar não move nada; Anterior e Próximo andam pela lista (${largura})`, async ({ page }) => {
    await abrir(page, { largura });
    const cartao = linha(page, 'Costas · ontem');
    const marcar = cartao.getByRole('button', { name: 'Marcar Costas · ontem como visto' });
    const desfazer = cartao.getByRole('button', { name: 'Costas · ontem. Visto por Treinadora Teste · hoje. Tocar desfaz.' });
    await expect(page.getByText('4 para ver', { exact: true })).toBeVisible();
    await marcar.scrollIntoViewIfNeeded();
    const [antes, verAntes, cartaoAntes] = [await caixa(marcar), await caixa(cartao.getByText('Ver treino', { exact: true })), await caixa(cartao)];
    await marcar.click();
    await expect(desfazer).toBeVisible();
    await expect(page.getByText('3 para ver', { exact: true })).toBeVisible();
    expect(await caixa(desfazer)).toEqual(antes);
    expect(await caixa(cartao.getByText('Ver treino', { exact: true }))).toEqual(verAntes);
    expect(await caixa(cartao)).toEqual(cartaoAntes);
    if (largura === 1280) {
      await page.mouse.move(0, 0);
      await desfazer.hover();
      await expect(page.getByTestId('dica-do-visto')).toHaveText('✓ Visto por Treinadora Teste · hoje');
      await capturar(page, 'concluidos-dica-do-visto-1280');
    }
    await desfazer.click();
    await expect(marcar).toBeVisible();
    await page.mouse.move(0, 0);

    await ver(page, 'Costas · ontem').click();
    const painel = page.getByRole('dialog');
    const proximo = painel.getByRole('button', { name: 'Próximo treino' });
    const anterior = painel.getByRole('button', { name: 'Treino anterior' });
    await expect(painel.getByText('1 de 4', { exact: true })).toBeVisible();
    await expect(anterior).toBeDisabled();
    await painelAssentado(page);
    const lugar = await caixa(proximo);
    // Do fim de um treino, o próximo começa do topo.
    await painel.getByText('Mobilidade de ombros', { exact: true }).scrollIntoViewIfNeeded();
    await proximo.click();
    await expect(page.getByRole('dialog', { name: 'Pernas' })).toBeVisible();
    await expect(painel.getByText('Esforço 8/10', { exact: true })).toBeInViewport();
    // Treino completo: nenhum "Não fez".
    await expect(painel.getByText('Working · 120 kg × 10', { exact: true })).toBeVisible();
    await expect(painel.getByText(/Não fez|Sem registro/)).toHaveCount(0);
    expect(await caixa(proximo)).toEqual(lugar);
    await painel.getByRole('button', { name: 'Marcar Pernas como visto' }).click();
    await expect(painel.getByRole('button', { name: /^Pernas\. Visto por Treinadora Teste · hoje/ })).toBeVisible();
    await capturar(page, `concluidos-painel-visto-${largura}`);
    expect(await caixa(proximo)).toEqual(lugar);
    await proximo.click();
    await proximo.click();
    await expect(painel.getByText('4 de 4', { exact: true })).toBeVisible();
    await expect(proximo).toBeDisabled();
    await anterior.click();
    await expect(page.getByRole('dialog', { name: 'Superiores' })).toBeVisible();
    await painel.getByRole('button', { name: 'Fechar', exact: true }).click();
    // O "Visto" dado no painel está na lista.
    await expect(linha(page, 'Pernas · há 2 dias').getByRole('button', { name: /Visto por/ })).toBeVisible();
  });
}

test('"Marcar todos como vistos" deixa os treinos com dor, avisa e desfaz', async ({ page }) => {
  const api = await abrir(page);
  await page.getByRole('button', { name: 'Marcar todos como vistos' }).click();
  await expect(page.getByText('2 treinos marcados como vistos. 2 com dor continuam para ver.')).toBeVisible();
  expect(api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/vistos'))!.corpo).toEqual({ ids: [id(3), id(4)] });
  await expect(page.getByText('2 para ver', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar Costas · ontem como visto' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar Pernas · há 2 dias como visto' })).toBeVisible();
  // Só sobraram os com dor: não há o que marcar de uma vez.
  await expect(page.getByRole('button', { name: /^Marcar todos como vistos/ })).toBeDisabled();
  await capturar(page, 'concluidos-marcados-1280');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByText('4 para ver', { exact: true })).toBeVisible();
  expect(api.pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho.split('/')[4]).sort()).toEqual([id(3), id(4)]);
});

test('o contorno do cartão segue o arredondado e só aparece pelo teclado', async ({ page }) => {
  await abrir(page);
  const botao = ver(page, 'Costas · ontem');
  const contorno = () => botao.evaluate((e) => { const c = getComputedStyle(e); return { largura: c.outlineStyle === 'none' ? '0px' : c.outlineWidth, raio: c.borderRadius }; });
  await botao.click({ position: { x: 20, y: 20 } });
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await contorno()).largura).toBe('0px');
  await linha(page, 'Costas · ontem').getByRole('button', { name: /^Abrir a foto/ }).focus();
  await page.keyboard.press('Shift+Tab');
  await expect(botao).toBeFocused();
  await expect.poll(contorno).toEqual({ largura: '2px', raio: '20px' });
  await capturar(page, 'concluidos-foco-1280');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Costas' })).toBeVisible();
});

test('a miniatura abre a foto e volta ao treino', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Abrir a foto: Costas · ontem' }).click();
  const painel = page.getByRole('dialog', { name: 'Costas' });
  await expect(painel.getByText('Foto 1 de 1', { exact: true }).or(painel.getByRole('img')).first()).toBeVisible();
  await expect(painel.getByText('Remada curva', { exact: true })).toHaveCount(0);
  await painel.getByRole('button', { name: 'Voltar ao treino' }).click();
  await expect(painel.getByText('Remada curva', { exact: true })).toBeVisible();
});

// O aluno apaga a mídia com a tela do treinador já aberta: o que for pedido depois responde 404, sem mensagem de erro.
for (const largura of [390, 1366]) {
  test(`mídia apagada depois de a lista abrir: aviso no lugar, sem erro (${largura})`, async ({ page }) => {
    const VIDEO = 'm0000000-0000-4000-8000-0000000000c2';
    const sumiu = erroApi(404, 'Mídia não encontrada.', 'NAO_ENCONTRADO');
    await abrir(page, { largura, rotas: {
      [`GET /alunos/${ID}/sessoes-concluidas/${id(1)}/midias`]: { corpo: { midias: [{ id: FOTO, tipo: 'FOTO', ordem: 0, tamanho: 1000 }, { id: VIDEO, tipo: 'VIDEO', ordem: 1, tamanho: 5000, duracaoSegundos: 12 }] } },
      [`GET /alunos/${ID}/sessoes-concluidas/{sessaoId}/midias/{midiaId}/arquivo`]: sumiu,
      [`GET /alunos/${ID}/sessoes-concluidas/{sessaoId}/midias/{midiaId}/link`]: sumiu,
    } });
    await ver(page, 'Costas · ontem').click();
    const painel = page.getByRole('dialog', { name: 'Costas' });
    await painel.getByRole('button', { name: 'Assistir vídeo' }).click();
    await expect(painel.getByText('Este vídeo não está mais disponível.')).toBeVisible();
    await expect(painel.getByText('Foto indisponível')).toBeVisible();
    await expect(painel.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    await expect(painel.getByRole('alert')).toHaveCount(0);
    await painel.getByText('Este vídeo não está mais disponível.').scrollIntoViewIfNeeded();
    await capturar(page, `concluidos-midia-apagada-${largura}`);
    await semRolagemHorizontal(page);
  });
}

test('lista aberta antes do apagamento: a miniatura diz "Sem foto" e o toque abre o treino, sem erro', async ({ page }) => {
  await abrir(page, { largura: 390, rotas: {
    [`GET /alunos/${ID}/sessoes-concluidas/${id(1)}/midias`]: { corpo: { midias: [] } },
    [`GET /alunos/${ID}/sessoes-concluidas/{sessaoId}/midias/{midiaId}/arquivo`]: erroApi(404, 'Mídia não encontrada.', 'NAO_ENCONTRADO'),
  } });
  const miniatura = page.getByRole('button', { name: 'Abrir a foto: Costas · ontem' });
  await miniatura.scrollIntoViewIfNeeded();
  await expect(miniatura.getByText('Sem foto')).toBeVisible();
  await capturar(page, 'concluidos-miniatura-apagada-390');
  await miniatura.click();
  const painel = page.getByRole('dialog', { name: 'Costas' });
  await expect(painel.getByText('Remada curva', { exact: true })).toBeVisible();
  await expect(painel.getByText('Fotos e vídeo', { exact: true })).toHaveCount(0);
  await expect(painel.getByRole('alert')).toHaveCount(0);
});

test('aberto depois de a mídia ser apagada: o painel abre normal, sem o bloco de fotos e vídeo', async ({ page }) => {
  await abrir(page, { lista: treinos().map((s) => ({ ...s, midias: 0, capa: null })) });
  await ver(page, 'Costas · ontem').click();
  const painel = page.getByRole('dialog', { name: 'Costas' });
  await expect(painel.getByText('Remada curva', { exact: true })).toBeVisible();
  await expect(painel.getByText('Fotos e vídeo', { exact: true })).toHaveCount(0);
  await expect(painel.getByRole('alert')).toHaveCount(0);
});

test('a comparação falha: o que foi registrado continua, com "Tentar de novo"; sem a rota (404), sem erro', async ({ page }) => {
  const rota = `GET /alunos/${ID}/sessoes-concluidas/${id(1)}/comparacao`;
  await abrir(page, { rotas: { [rota]: erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO') } });
  await ver(page, 'Costas · ontem').click();
  const painel = page.getByRole('dialog', { name: 'Costas' });
  await expect(painel.getByText('Não foi possível comparar com o plano: só aparece o que foi registrado.')).toBeVisible();
  await expect(painel.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await expect(painel.getByText('Remada curva', { exact: true })).toBeVisible();
  await capturar(page, 'concluidos-erro-comparacao-1280');
});

test('erro da lista pede "Tentar de novo"; sem treino, uma frase só e nenhuma ação', async ({ page }) => {
  let falhar = true;
  await abrir(page, { rotas: { [`GET /alunos/${ID}/sessoes-concluidas`]: (_p, route) => falhar
    ? json(route, erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO').corpo, 500) : json(route, { totalConcluidos: 0, sessoes: [] }) } });
  const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Treinos concluídos' }) });
  await expect(cartao.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  falhar = false;
  await cartao.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(cartao.getByText('Nenhum treino concluído nos últimos 14 dias.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Marcar todos/ })).toHaveCount(0);
});

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`sem rolagem lateral e com as ações alinhadas em ${largura} px`, async ({ page }) => {
    await abrir(page, { largura, altura: largura === 390 ? 844 : 1000 });
    const cartoes = [linha(page, 'Costas · ontem'), linha(page, 'Pernas · há 2 dias'), linha(page, 'Superiores · há 4 dias'), linha(page, 'Pernas · há 6 dias')];
    await expect(cartoes[3]).toBeVisible();
    await semRolagemHorizontal(page);
    // "Ver treino" e "Marcar como visto" começam no mesmo lugar em todos os cartões, um ao lado do outro, dentro do cartão.
    const vistos = await Promise.all(cartoes.map((c) => caixa(c.getByRole('button', { name: /^Marcar .* como visto$/ }))));
    const veres = await Promise.all(cartoes.map((c) => caixa(c.getByText('Ver treino', { exact: true }))));
    for (const v of vistos) { expect(v.x).toBeCloseTo(vistos[0].x, 0); expect(v.width).toBeCloseTo(vistos[0].width, 0); }
    for (const [i, v] of veres.entries()) {
      expect(v.x).toBeCloseTo(veres[0].x, 0);
      expect(Math.abs(v.y + v.height / 2 - (vistos[i].y + vistos[i].height / 2))).toBeLessThan(2);
      const c = await caixa(cartoes[i]);
      expect(v.x).toBeGreaterThan(c.x);
      expect(vistos[i].x + vistos[i].width).toBeLessThan(c.x + c.width);
    }
    await cartoes[0].scrollIntoViewIfNeeded();
    await capturar(page, `concluidos-guarda-${largura}`);
    // O último treino não tem comparação nem registro: o painel abre com a frase, e o rodapé cabe inteiro na tela.
    await ver(page, 'Costas · ontem').click();
    const painel = page.getByRole('dialog');
    await painelAssentado(page);
    const visto = await caixa(painel.getByRole('button', { name: 'Marcar Costas como visto' }));
    const p = await caixa(painel);
    expect(visto.x + visto.width).toBeLessThanOrEqual(p.x + p.width);
    expect(visto.y + visto.height).toBeLessThanOrEqual(p.y + p.height);
    await capturar(page, `concluidos-guarda-painel-${largura}`);
    expect(await painel.evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).overflowX === 'visible' || getComputedStyle(x).textOverflow === 'ellipsis'))).toBe(true);
    await semRolagemHorizontal(page);
  });
}

/** docs/planos/cardio-evolucao.md, C2-04: o bloco de cardio com ✓ mostra o pedido e o feito; sem registro, diz que não há tempo. */
const cardioDaSessao = (n: number, serieUid: string, extra: Partial<CardioDoTreinador> = {}): CardioDoTreinador => ({
  id: `d0000000-0000-4000-8000-00000000000${n}`, data: '2026-10-15', tipo: 'ESTEIRA', planoVersaoId: VERSAO, sessaoUid: 'sc', exercicioUid: 'k1', serieUid, duracaoSeg: 1860, distanciaM: 5000,
  removido: false, alteradoNoAparelhoEm: '2026-10-15T10:00:00Z', batimentoMedio: null, calorias: null, esforco: null, doPlano: true, exercicioNome: 'Esteira', restrito: false, pedido: { duracaoSeg: 2400 }, ...extra,
});
const serieDeCardio = (n: number): SerieFeita => ({ ...serie(n, 0, 0, 'Cardio'), papel: null, carga: null, unidade: 'nenhuma', repeticoes: null });
const COM_CARDIO: DiaDeTreino[] = [dia('2026-10-15', 'sc', 'Superiores', [
  { exercicioUid: 'c1', exercicioId: 'x-rem', nome: 'Remada curva', grupoMuscular: 'Costas', series: [serie(1, 35, 12)] },
  { exercicioUid: 'k1', exercicioId: 'x-est', nome: 'Esteira', grupoMuscular: null, series: [serieDeCardio(31), serieDeCardio(32), serieDeCardio(33)] },
])];

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`cardio no painel: pedido e feito de cada bloco, sem nota nem opinião (${largura}, ${tema.toLowerCase()})`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, rotas: {
      [`GET /alunos/${ID}/execucoes`]: { corpo: COM_CARDIO },
      // O do avulso e o de outra sessão do mesmo dia não entram no treino.
      [`GET /alunos/${ID}/cardios`]: { corpo: [
        cardioDaSessao(1, 'su31'), cardioDaSessao(2, 'su32', { pedido: null, tipo: 'BIKE', distanciaM: 12000, duracaoSeg: 1800 }), cardioDaSessao(3, 'su33', { sessaoUid: 'outra' }),
      ] },
    } });
    await ver(page, 'Superiores · há 4 dias').click();
    const painel = page.getByRole('dialog', { name: 'Superiores' });
    await expect(painel.getByText('Cardio · Pedido 40 min · Feito 31 min', { exact: true })).toBeVisible();
    await expect(painel.getByText('5 km em 31:00 · 6:12 min/km', { exact: true })).toBeVisible();
    await expect(painel.getByText('Cardio · Bike · 12 km em 30:00 · 24 km/h', { exact: true })).toBeVisible();
    await expect(painel.getByText('Cardio · Feito, sem tempo informado', { exact: true })).toBeVisible();
    await expect(painel.getByText('Cardio 3× · feito')).toHaveCount(0);
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/cardios')).map((p) => [p.busca.get('de'), p.busca.get('ate')])).toContainEqual(['2026-10-15', '2026-10-15']);
    await semRolagemHorizontal(page);
    await painelAssentado(page);
    await capturar(page, `cardio-no-treino-${largura}-${tema.toLowerCase()}`);
  });
}

test('cardio no painel: se a busca falha, a série continua "feito" e "Tentar de novo" traz o tempo', async ({ page }) => {
  let falhar = true;
  await abrir(page, { rotas: {
    [`GET /alunos/${ID}/execucoes`]: { corpo: COM_CARDIO },
    [`GET /alunos/${ID}/cardios`]: (p, route) => {
      const e = erroApi(500, 'Erro interno.');
      return falhar && p.busca.get('de') === '2026-10-15' ? json(route, e.corpo, e.status) : json(route, [cardioDaSessao(1, 'su31')]);
    },
  } });
  await ver(page, 'Superiores · há 4 dias').click();
  const painel = page.getByRole('dialog', { name: 'Superiores' });
  await expect(painel.getByText('Não foi possível carregar o tempo e a distância do cardio.')).toBeVisible();
  await expect(painel.getByText('Cardio 3× · feito', { exact: true })).toBeVisible();
  await expect(painel.getByText(/sem tempo informado/)).toHaveCount(0);
  falhar = false;
  await painel.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(painel.getByText('Cardio · Pedido 40 min · Feito 31 min', { exact: true })).toBeVisible();
});
