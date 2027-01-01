import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type {
  AlunoDetalhe, ConsultoriaResponse, DiaDeTreino, MidiasDaSessaoResponse, NotasDoExercicioParaTreinadorResponse, SalvarRegrasDeAtencao,
  SessoesConcluidasResponse,
} from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { resposta as regrasFalsas } from './regras-de-atencao-falsas';

/**
 * O lado do treinador da frente "Execução e fim do treino" (`docs/planos/execucao-e-fim-do-treino-30-11.md`, F5): na ficha,
 * os treinos concluídos com o selo "Com nota", o esforço e a folha do treino (nota embaixo do exercício, comentário, início,
 * fotos e vídeo); o marcador de nota no Progresso por exercício; o esforço e a duração na Evolução; a regra "Nota no treino"
 * (desligada por padrão) e o "via Overtraining" da Marca. API simulada, só dados fictícios; relógio em 19/10/2026.
 * Capturas só com `E2E_CAPTURAS=<pasta>` (fora do git).
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ID = 'a0000000-0000-4000-8000-0000000000f5';
const VERSAO = 't0000000-0000-4000-8000-0000000000f5';
const SESSAO = 'c0000000-0000-4000-8000-0000000000f5';
const FOTO_1 = 'm0000000-0000-4000-8000-000000000001';
const FOTO_2 = 'm0000000-0000-4000-8000-000000000002';
const VIDEO = 'm0000000-0000-4000-8000-000000000003';
const BUCKET = 'https://bucket.exemplo.invalid';
/** PNG de 1 × 1 px. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const NOTA = 'Pegada mais fechada hoje; o ombro reclamou na última série.';
const COMENTARIO = 'Treino bom, faltou fôlego no fim.';

const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 30, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const sessoes = (sensivel: boolean): SessoesConcluidasResponse => ({
  totalConcluidos: 9,
  sessoes: [
    // Sem ALUNO_SENSIVEL_LER a API manda a linha `restrito`, sem comentário, esforço e mídias (decisão de 30/11).
    { id: SESSAO, planoVersaoId: VERSAO, sessaoUid: 'sa', sessaoNome: 'Treino A', data: '2026-10-18', concluida: true, resultado: 'COMPLETA',
      duracaoSegundos: 3120, comentario: sensivel ? COMENTARIO : null, nome: 'Peito pesado', inicioEm: '2026-10-18T10:32:00Z', esforco: sensivel ? 7 : null,
      comNota: true, midias: sensivel ? 3 : 0, vistoEm: null, restrito: !sensivel },
    { id: 'c0000000-0000-4000-8000-0000000000f6', planoVersaoId: VERSAO, sessaoUid: 'sb', sessaoNome: 'Treino B', data: '2026-10-15', concluida: true,
      resultado: 'PARCIAL', duracaoSegundos: 2400, comentario: null, nome: null, inicioEm: null, esforco: null, comNota: false, midias: 0, vistoEm: null },
    { id: 'c0000000-0000-4000-8000-0000000000f7', planoVersaoId: VERSAO, sessaoUid: 'sa', sessaoNome: 'Treino A', data: '2026-10-11', concluida: true,
      resultado: 'COMPLETA', duracaoSegundos: 3600, comentario: null, nome: null, inicioEm: null, esforco: 5, comNota: false, midias: 0, vistoEm: null },
  ],
});

const serie = (n: number, carga: number) => ({ id: `s${n}`, serieUid: `su${n}`, tipo: 'WS', trabalho: true, carga, unidade: 'kg', repeticoes: 10, concluida: true, observacao: null });
const DIAS: DiaDeTreino[] = ['2026-10-04', '2026-10-11', '2026-10-18'].map((data, i) => ({
  data,
  sessoes: [{
    sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: VERSAO,
    exercicios: [
      { exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito', series: [serie(1, 60 + i * 2)] },
      { exercicioUid: 'e2', exercicioId: 'ex2', nome: 'Crucifixo', grupoMuscular: 'Peito', series: [serie(2, 14)] },
    ],
  }],
}));

const notas = (sensivel: boolean): NotasDoExercicioParaTreinadorResponse => ({
  notas: [{ id: 'n1', sessaoUid: 'sa', exercicioUid: 'e1', exercicioId: 'ex1', exercicioNome: 'Supino reto', data: '2026-10-18', texto: sensivel ? NOTA : null }],
  regraNotaNoTreino: true,
});

const MIDIAS: MidiasDaSessaoResponse = {
  midias: [
    { id: FOTO_1, tipo: 'FOTO', ordem: 0, tamanho: 1000 },
    { id: FOTO_2, tipo: 'FOTO', ordem: 1, tamanho: 1000 },
    { id: VIDEO, tipo: 'VIDEO', ordem: 2, tamanho: 900000, duracaoSegundos: 12 },
  ],
};

const midiasDe = `/alunos/${ID}/sessoes-concluidas/${SESSAO}/midias`;
const notasVistas = `/alunos/${ID}/sessoes-concluidas/${SESSAO}/notas/visto`;

async function abrirFicha(page: Page, o: { largura: number; tema: 'CLARO' | 'ESCURO'; sensivel?: boolean; aba: string; rotas?: RespostasApi }) {
  const sensivel = o.sensivel ?? true;
  await fixarHoje(page);
  await page.setViewportSize({ width: o.largura, height: 900 });
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, graficos: true })), [TREINADOR.id, o.tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR.filter((p) => sensivel || p !== 'ALUNO_SENSIVEL_LER'), 'REGISTRO_LER', 'REGISTRO_REAGIR'], retornoHabilitado: true,
    })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ID}/execucoes`]: { corpo: DIAS },
    [`GET /alunos/${ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    [`GET /alunos/${ID}/sessoes-concluidas`]: { corpo: sessoes(sensivel) },
    [`GET /alunos/${ID}/notas-de-exercicio`]: { corpo: notas(sensivel) },
    [`GET /alunos/${ID}/progresso`]: { corpo: [{ data: '2026-10-04', maiorCargaTrabalho: 60, repeticoes: 10 }, { data: '2026-10-11', maiorCargaTrabalho: 62, repeticoes: 10 }, { data: '2026-10-18', maiorCargaTrabalho: 64, repeticoes: 10 }] },
    [`GET /alunos/${ID}/avaliacoes-fisicas`]: { corpo: [] },
    [`GET /alunos/${ID}/fotos`]: { corpo: [] },
    [`GET ${midiasDe}`]: { corpo: MIDIAS },
    [`GET ${midiasDe}/{midiaId}/arquivo`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    [`GET ${midiasDe}/${VIDEO}/link`]: { corpo: { url: `${BUCKET}/video.mp4?assinatura=ficticia`, expiraEm: '2026-10-19T15:10:00Z' } },
    [`PUT ${notasVistas}`]: { status: 204 },
    ...o.rotas,
  });
  // O bucket nunca recebe o token nem o cookie da API: guarda os cabeçalhos de quem chegar lá.
  const noBucket: Record<string, string>[] = [];
  await page.route(`${BUCKET}/**`, (route) => {
    noBucket.push(route.request().headers());
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto(`/treinador/alunos/${ID}?aba=${o.aba}`);
  return { ...api, noBucket };
}

async function capturar(page: Page, nome: string) {
  const base = process.env.E2E_CAPTURAS;
  if (!base) return;
  fs.mkdirSync(base, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(base, `${nome}.png`), fullPage: true });
}

const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`treino concluído: selo, esforço, nota embaixo do exercício, comentário, fotos e vídeo (${sufixo})`, async ({ page }) => {
      const api = await abrirFicha(page, { largura, tema, aba: 'acompanhamento' });
      await expect(page.getByRole('heading', { name: 'Treinos concluídos' })).toBeVisible();
      await expect(page.getByText('Peito pesado · ontem')).toBeVisible();
      const linha = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }) });
      for (const chip of ['Fiz tudo', '52 min', 'Esforço 7/10', '3 fotos e vídeos']) await expect(linha.getByText(chip, { exact: true })).toBeVisible();
      await expect(page.getByText('Com nota', { exact: true })).toHaveCount(1);
      await capturar(page, `treino-concluido-lista-${sufixo}`);

      await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
      const folha = page.getByRole('dialog', { name: 'Peito pesado' });
      await expect(folha).toBeVisible();
      await expect(folha.getByText('ontem, 18/10 · 07:32', { exact: true })).toBeVisible();
      await expect(folha.getByText('Esforço 7/10', { exact: true })).toBeVisible();
      await expect(folha.getByText('Treino do plano: Treino A', { exact: true })).toBeVisible();
      await expect(folha.getByText('Como foi o seu treino?')).toBeVisible();
      await expect(folha.getByText(COMENTARIO)).toBeVisible();
      await expect(folha.getByText('Supino reto', { exact: true })).toBeVisible();
      await expect(folha.getByText('Nota do aluno', { exact: true })).toBeVisible();
      await expect(folha.getByText(NOTA)).toBeVisible();
      // Abrir com a nota na tela marca o "Visto" (o aluno vê) por um PUT próprio e idempotente; a regra "Nota no treino" aparece.
      await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === notasVistas).length).toBeGreaterThanOrEqual(1);
      await expect(folha.getByText('Regra de atenção "Nota no treino" ligada', { exact: false })).toBeVisible();
      await expect(folha.getByRole('heading', { name: 'Fotos e vídeo' })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Abrir foto 1 de 2' })).toBeVisible();
      await expect(folha.getByText('Vídeo · 0:12')).toBeVisible();
      await capturar(page, `treino-concluido-folha-${sufixo}`);

      await folha.getByRole('button', { name: 'Abrir foto 2 de 2' }).click();
      await expect(folha.getByText('Foto 2 de 2', { exact: true })).toBeVisible();
      await folha.getByRole('button', { name: 'Foto anterior' }).click();
      await expect(folha.getByText('Foto 1 de 2', { exact: true })).toBeVisible();
      await capturar(page, `treino-concluido-foto-${sufixo}`);
      await folha.getByRole('button', { name: 'Voltar ao treino' }).click();

      // Nada é pedido do vídeo antes do toque; depois, o link curto, e o bucket nunca recebe o token.
      expect(api.pedidos.filter((p) => p.caminho.endsWith('/link'))).toHaveLength(0);
      await folha.getByRole('button', { name: 'Assistir vídeo' }).click();
      await expect.poll(() => api.pedidos.filter((p) => p.caminho === `${midiasDe}/${VIDEO}/link`).length).toBe(1);
      await expect.poll(() => api.noBucket.length).toBeGreaterThan(0);
      for (const h of api.noBucket) {
        expect(h.authorization).toBeUndefined();
        expect(h.cookie).toBeUndefined();
      }
      await semRolagemHorizontal(page);
      expect(api.errosDaPagina).toEqual([]);
    });

    test(`progresso com marcador de nota e esforço e duração na Evolução (${sufixo})`, async ({ page }) => {
      const api = await abrirFicha(page, { largura, tema, aba: 'evolucao' });
      await page.getByRole('button', { name: /^Progresso por exercício, recolhido/ }).click();
      await page.getByRole('button', { name: /^Supino reto, / }).click();
      await expect(page.getByText('Com nota', { exact: true })).toBeVisible();
      await expect(page.getByText(NOTA)).toBeVisible();
      // O ponto da data com nota diz a nota no balão (foco do teclado ou toque).
      await page.getByRole('button', { name: /^18\/10: 64 kg/ }).focus();
      await expect(page.getByText(`Nota do aluno: ${NOTA.slice(0, 50)}`, { exact: false }).first()).toBeVisible();
      await capturar(page, `progresso-nota-${sufixo}`);

      await page.getByRole('button', { name: /^Esforço e duração por treino, recolhido/ }).click();
      const cartao = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Esforço e duração por treino' }) });
      await expect(cartao.getByRole('cell', { name: 'Peito pesado' })).toBeVisible();
      await expect(cartao.getByText('7/10', { exact: true })).toBeVisible();
      // Poucas respostas de esforço: uma frase, sem gráfico próprio; na tabela o que falta é "—" (nunca zero).
      await expect(cartao.getByText(/^O aluno informou o esforço em 2 de 3 treinos\.$/)).toBeVisible();
      await expect(cartao.getByText('Esforço (0 a 10)')).toHaveCount(0);
      await capturar(page, `evolucao-esforco-${sufixo}`);
      await semRolagemHorizontal(page);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`sem dado sensível: nome, data, duração e séries; nota, comentário, esforço, fotos e vídeo restritos (${largura})`, async ({ page }) => {
    const api = await abrirFicha(page, { largura, tema: 'CLARO', aba: 'acompanhamento', sensivel: false });
    await expect(page.getByText('52 min', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
    const folha = page.getByRole('dialog', { name: 'Peito pesado' });
    await expect(folha.getByText('Conteúdo restrito à sua permissão')).toBeVisible();
    await expect(folha.getByText('Supino reto', { exact: true })).toBeVisible();
    await expect(folha.getByText('Nota do aluno', { exact: true })).toHaveCount(0);
    await expect(folha.getByText('Como foi o seu treino?')).toHaveCount(0);
    await expect(folha.getByText(/^Esforço/)).toHaveCount(0);
    await expect(folha.getByRole('heading', { name: 'Fotos e vídeo' })).toHaveCount(0);
    await capturar(page, `treino-concluido-sem-sensivel-${largura}`);
    // Modo restrito: as mídias (que dariam 403) não são pedidas e o "Visto" não é marcado.
    expect(api.pedidos.filter((p) => p.caminho.startsWith(midiasDe))).toHaveLength(0);
    expect(api.pedidos.filter((p) => p.caminho === notasVistas)).toHaveLength(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`mídia desligada some sem erro; falha mostra "Tentar de novo" (${largura})`, async ({ page }) => {
    const desligada = await abrirFicha(page, { largura, tema: 'CLARO', aba: 'acompanhamento', rotas: { [`GET ${midiasDe}`]: erroApi(503, 'Fotos desligadas.', 'FOTOS_INDISPONIVEIS') } });
    await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
    const folha = page.getByRole('dialog', { name: 'Peito pesado' });
    await expect(folha.getByText(NOTA)).toBeVisible();
    await expect.poll(() => desligada.pedidos.filter((p) => p.caminho === midiasDe).length).toBe(1);
    await expect(folha.getByRole('heading', { name: 'Fotos e vídeo' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
  });

  test(`erro nas notas não segura os exercícios (${largura})`, async ({ page }) => {
    await abrirFicha(page, { largura, tema: 'CLARO', aba: 'acompanhamento', rotas: { [`GET /alunos/${ID}/notas-de-exercicio`]: erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO') } });
    await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
    const folha = page.getByRole('dialog', { name: 'Peito pesado' });
    await expect(folha.getByText('Não foi possível carregar as notas do aluno.')).toBeVisible();
    await expect(folha.getByText('Supino reto', { exact: true })).toBeVisible();
    await expect(folha.getByRole('progressbar', { name: 'Carregando os exercícios' })).toHaveCount(0);
  });

  test(`erro nas mídias pede "Tentar de novo" (${largura})`, async ({ page }) => {
    await abrirFicha(page, { largura, tema: 'ESCURO', aba: 'acompanhamento', rotas: { [`GET ${midiasDe}`]: erroApi(500, 'Falha fictícia.', 'ERRO_INTERNO') } });
    await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
    const folha = page.getByRole('dialog', { name: 'Peito pesado' });
    await expect(folha.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await capturar(page, `treino-concluido-erro-midia-${largura}`);
  });

  test(`regras: "Nota no treino" nasce desligada e liga no lote (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGRA_ATENCAO_ALTERAR'], regrasAtencaoHabilitada: true })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /regras-de-atencao': { corpo: regrasFalsas() },
      'PUT /regras-de-atencao': (p, r) => json(r, regrasFalsas({ versao: (p.corpo as SalvarRegrasDeAtencao).versao + 1 })),
    });
    await page.goto('/treinador/regras-de-atencao');
    const cartao = page.getByTestId('regra-NOTA_NO_TREINO');
    await expect(cartao.getByText('Nota no treino', { exact: true })).toBeVisible();
    await expect(cartao.getByText('O aluno escreveu uma nota num exercício.')).toBeVisible();
    // 07/12 (0ee48923, Regras em grupos): o texto longo da Nota no treino fica atrás do "Saiba mais" do cartão.
    await expect(cartao.getByText(/O texto da nota só aparece na ficha do aluno/)).toHaveCount(0);
    await cartao.getByRole('button', { name: 'Saiba mais sobre Nota no treino' }).click();
    await expect(cartao.getByText(/O texto da nota só aparece na ficha do aluno/)).toBeVisible();
    const interruptor = cartao.getByRole('switch', { name: 'Nota no treino' });
    await expect(interruptor).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByText('1 de 9 ligada')).toBeVisible();
    await capturar(page, `regras-nota-no-treino-${largura}`);
    await interruptor.click();
    await expect(page.getByText('2 de 9 ligadas')).toBeVisible();
    await page.getByRole('button', { name: 'Salvar regras' }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/regras-de-atencao').length).toBe(1);
    const corpo = api.pedidos.find((p) => p.metodo === 'PUT')!.corpo as SalvarRegrasDeAtencao;
    expect(corpo.regras).toContainEqual({ tipo: 'NOTA_NO_TREINO', perguntaId: null, limite: null, ativa: true });
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`marca: "via Overtraining" ligado por padrão, desligar vai no PUT (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    // Sem o campo na resposta (API antiga): vale o padrão ligado.
    const consultoria: ConsultoriaResponse = { marca: MARCA, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /consultoria': { corpo: consultoria },
      'PUT /consultoria/marca': (p, route) => json(route, { ...consultoria, marca: { ...MARCA, mostrarViaOvertraining: (p.corpo as { mostrarViaOvertraining: boolean }).mostrarViaOvertraining }, versao: 4 }),
    });
    await page.goto('/treinador/marca');
    const via = page.getByRole('switch', { name: 'Mostrar “via Overtraining” no cartão de compartilhar' });
    await expect(via).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('button', { name: 'Salvar marca', exact: true })).toHaveCount(0);
    await via.scrollIntoViewIfNeeded();
    await capturar(page, `marca-via-overtraining-${largura}`);
    // A prévia mostra o cartão de verdade: pela escolha da segunda tela e, daí em diante, ao mexer no interruptor.
    const cartao = page.getByTestId('previa-do-cartao');
    await expect(cartao).toHaveCount(0);
    const escolhaDaTela = page.getByRole('radiogroup', { name: 'Segunda tela da prévia' });
    await escolhaDaTela.getByRole('radio', { name: 'Cartão de compartilhar' }).click();
    const caixa = (await escolhaDaTela.boundingBox())!;
    expect(caixa.x).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    await expect(cartao).toContainText('Costas');
    await expect(cartao).toContainText('Overtraining');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await cartao.scrollIntoViewIfNeeded();
    await capturar(page, `marca-previa-do-cartao-${largura}`);
    await page.getByRole('radiogroup', { name: 'Ver a prévia em' }).getByRole('radio', { name: 'Escuro' }).click();
    await capturar(page, `marca-previa-do-cartao-escuro-${largura}`);
    await page.getByRole('radiogroup', { name: 'Segunda tela da prévia' }).getByRole('radio', { name: 'Tela de entrar' }).click();
    await expect(cartao).toHaveCount(0);
    await via.click();
    await expect(cartao).toBeVisible();
    await expect(cartao).not.toContainText('Overtraining');
    await expect(via).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: 'Salvar marca', exact: true }).click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca').length).toBe(1);
    expect((api.pedidos.find((p) => p.metodo === 'PUT')!.corpo as { mostrarViaOvertraining: boolean }).mostrarViaOvertraining).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('"Ver treino": o peso de cada ponto com o nome gravado no treino (390)', async ({ page }) => {
  const lado = [{ nome: 'Alavanca 1', anilhas: [{ kg: 20, quantidade: 1 }] }, { nome: 'Alavanca 2', anilhas: [{ kg: 10, quantidade: 1 }] }];
  const montagem = { aparelhoId: 'padrao-ex1', apelido: 'Máquina 1', ajustes: [], esquerdo: lado, direito: lado };
  const dias: DiaDeTreino[] = [{ data: '2026-10-18', sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: VERSAO,
    exercicios: [{ exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino reto', grupoMuscular: 'Peito', series: [{ ...serie(1, 60), montagem }] }] }] }];
  await abrirFicha(page, { largura: 390, tema: 'CLARO', aba: 'acompanhamento', rotas: { [`GET /alunos/${ID}/execucoes`]: { corpo: dias } } });
  await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
  await expect(page.getByRole('dialog', { name: 'Peito pesado' }).getByText(/^Aparelho: Máquina 1 · Cada lado: 20.kg alavanca 1 · 10.kg alavanca 2 • 60.kg de anilhas$/)).toBeVisible();
});

const PEDIDO_70_30 = [{ nome: 'Em cima', percentual: 70 }, { nome: 'Embaixo', percentual: 30 }];
const SEIS_PONTOS = [50, 10, 10, 10, 10, 10].map((percentual, i) => ({ nome: `Alavanca comprida n${i + 1}`, percentual }));
const doisLados = (...pesos: [string, number][]) => {
  const lado = pesos.map(([nome, kg]) => ({ nome, anilhas: [{ kg, quantidade: 1 }] }));
  return { aparelhoId: 'padrao-ex1', apelido: 'Máquina 1', ajustes: [{ nome: 'Banco', posicao: 4, limite: null }], esquerdo: lado, direito: lado };
};
const PEDIDO_X_FEITO: DiaDeTreino[] = [{ data: '2026-10-18', sessoes: [{ sessaoUid: 'sa', sessao: 'Treino A', planoVersaoId: VERSAO, exercicios: [
  { exercicioUid: 'e1', exercicioId: 'ex1', nome: 'Supino na máquina', grupoMuscular: 'Peito', series: [
    { ...serie(1, 80), montagem: doisLados(['Em cima', 27.5], ['Embaixo', 12.5]), divisaoPedida: PEDIDO_70_30 },
    { ...serie(2, 60), montagem: { ...doisLados(), semDivisao: true }, divisaoPedida: PEDIDO_70_30 },
  ] },
  { exercicioUid: 'e2', exercicioId: 'ex2', nome: 'Remada na máquina', grupoMuscular: 'Costas', series: [
    { ...serie(3, 200), montagem: doisLados(...SEIS_PONTOS.map((p, i): [string, number] => [p.nome, i ? 12.5 : 37.5])), divisaoPedida: SEIS_PONTOS },
  ] },
  { exercicioUid: 'e3', exercicioId: 'ex3', nome: 'Crucifixo', grupoMuscular: 'Peito', series: [serie(4, 14)] },
] }] }];

for (const largura of [360, 390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const marca = `${largura}-${tema.toLowerCase()}`;
    test(`"Ver treino": o peso por ponto pedido ao lado do feito, e "Máquina sem esse ajuste" (${marca})`, async ({ page }) => {
      const api = await abrirFicha(page, { largura, tema, aba: 'acompanhamento', rotas: { [`GET /alunos/${ID}/execucoes`]: { corpo: PEDIDO_X_FEITO } } });
      await page.getByRole('button', { name: 'Ver treino: Peito pesado · ontem' }).click();
      const folha = page.getByRole('dialog', { name: 'Peito pesado' });
      const quadros = folha.getByRole('table', { name: /^Peso por ponto de cada lado, pedido e feito: / });
      await expect(quadros).toHaveCount(3);
      await expect(quadros.nth(0).getByRole('row', { name: /^Em cima 70% · 28.kg 27,5.kg$/ })).toBeVisible();
      await expect(quadros.nth(0).getByRole('row', { name: /^Embaixo 30% · 12.kg 12,5.kg$/ })).toBeVisible();
      const semAjuste = quadros.nth(1).getByRole('row').nth(1);
      await expect(semAjuste.getByRole('cell').nth(0)).toContainText('70% em cima');
      await expect(semAjuste.getByRole('cell').nth(1)).toHaveText('Máquina sem esse ajuste');
      // Lado a lado, na mesma altura.
      const [pedido, feito] = await Promise.all([0, 1].map((i) => semAjuste.getByRole('cell').nth(i).boundingBox()));
      expect(Math.round(pedido!.y)).toBe(Math.round(feito!.y));
      expect(feito!.x).toBeGreaterThan(pedido!.x + pedido!.width - 1);
      // A linha do aparelho fica com a máquina e o ajuste, sem repetir os pesos.
      await expect(folha.getByText('Aparelho: Máquina 1 · Banco 4', { exact: true })).toHaveCount(2);
      for (const p of SEIS_PONTOS) await expect(quadros.nth(2).getByRole('cell', { name: p.nome, exact: true })).toBeVisible();
      const cortados = await folha.evaluate((n) => [...n.querySelectorAll('[role="cell"] *')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(cortados).toEqual([]);
      await semRolagemHorizontal(page);
      await quadros.nth(0).scrollIntoViewIfNeeded();
      await capturar(page, `treinador-pedido-e-feito-${marca}`);
      await quadros.nth(2).scrollIntoViewIfNeeded();
      await capturar(page, `treinador-6-pontos-${marca}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}
