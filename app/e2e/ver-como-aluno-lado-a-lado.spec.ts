import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoTreino, FatoresDoAlimento, PlanoDetalhe, VersaoDetalhe } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { fixarHoje, SESSOES_COM_DIAS, sessaoDeAlunoComTreino } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * "Ver como o aluno" igual ao celular (lote 5A, 14/12, `docs/planos/ver-como-aluno-14-12.md`): o mesmo plano aberto pelo
 * aluno (rotas `/aluno/*`, com o pacote da API falsa) e pela prévia do treinador, a 390 px nos temas claro, areia e escuro (e a 1280 no claro), com capturas lado
 * a lado e os textos que as duas telas têm de ter iguais. Só dados fictícios. `VER_COMO_CAPTURAS=<pasta>` grava as capturas
 * fora do repositório.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PASTA = process.env.VER_COMO_CAPTURAS;
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000a1';
const DIETA_ID = 'p0000000-0000-4000-8000-0000000000b1';
const ORIENTACOES = 'Leia antes do primeiro treino (fictício).';
const LARGURA = 390;

const CONTEUDO_TREINO: ConteudoTreino = {
  metodologia: { id: 'metodo-ficticio', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO },
  objetivo: 'Ganhar força (fictício)',
  orientacoes: ORIENTACOES,
  sessoes: SESSOES_COM_DIAS,
};

const CONTEUDO_DIETA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [{ titulo: 'Hidratação fictícia', texto: 'Beba água ao longo do dia.' }],
  observacoes: 'Evite frituras fictícias.', suplementacao: [], ergogenicos: null, aguaLitros: 2, variacoes: [],
  refeicoes: [{
    uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
    opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [{
      uid: 'arroz', alimentoId: 'arroz', nome: 'Arroz fictício', quantidade: 150, unidade: 'g',
      kcal: 190, proteina: 4, carboidrato: 42, gordura: 0.4, manual: false, fatorCorrecao: null, fatorCoccao: null,
    }] }],
  }],
};
const FATORES: FatoresDoAlimento[] = [{ alimentoId: 'arroz', fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais e derivados' }];

const resumo = (id: string, titulo: string) => ({
  id, alunoId: ALUNO_ID, pastaId: null, titulo, inicio: '2026-10-05', fim: '2026-11-01', ativo: true,
  versaoPublicada: 1, publicadoEm: '2026-10-05T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
});
const TREINO: PlanoDetalhe<ConteudoTreino> = {
  plano: resumo(TREINO_ID, 'Treino de outubro'), rascunho: CONTEUDO_TREINO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-10-05T12:00:00Z' }],
};
const DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: resumo(DIETA_ID, 'Dieta de outubro'), rascunho: CONTEUDO_DIETA,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000b1', numero: 1, publicadoEm: '2026-10-05T12:00:00Z' }],
};
const DIETA_DO_ALUNO: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000001', planoId: DIETA_ID, numero: 1, titulo: 'Dieta de outubro',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: CONTEUDO_DIETA,
};

type Tema = 'CLARO' | 'AREIA' | 'ESCURO';
const TEMAS: Tema[] = ['CLARO', 'AREIA', 'ESCURO'];

async function tema(page: Page, id: string, t: Tema) {
  await page.addInitScript(([u, x]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: x })), [id, t] as const);
  await fixarHoje(page);
}

/** `retorno`: o "Concluir treino" ligado (`retornoHabilitado` do `/eu`), como no `concluir-treino.spec.ts`. */
async function comoAluno(page: Page, t: Tema, retorno = false) {
  await page.setViewportSize({ width: LARGURA, height: 1400 });
  await tema(page, ALUNO.id, t);
  const base = await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS);
  const painel = (base['GET /aluno/painel'] as { corpo: { treino: { conteudo: ConteudoTreino } } }).corpo;
  return simularApi(page, {
    ...base,
    ...(retorno ? {
      ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
      'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
      'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
      'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    } : {}),
    'GET /aluno/painel': { corpo: { ...painel, treino: { ...painel.treino, conteudo: CONTEUDO_TREINO } } },
    'GET /aluno/dieta': { corpo: { dieta: DIETA_DO_ALUNO } },
    'GET /aluno/pesos': { corpo: [] },
  });
}

async function comoTreinador(page: Page, extra: RespostasApi, largura: number, t: Tema, { altura, retorno = false }: { altura?: number; retorno?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: altura ?? (largura > LARGURA ? 900 : 1400) });
  await tema(page, TREINADOR.id, t);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'],
      ...(retorno ? { retornoHabilitado: true } : {}),
    })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}

async function capturar(page: Page, nome: string) {
  if (PASTA) await page.screenshot({ path: `${PASTA}/${nome}.png` });
}

/** Um título (`heading`) ou um texto exato (string) ou parcial (RegExp). */
type Peca = string | RegExp | { titulo: string };

/**
 * As peças que o aluno vê, na ordem da tela (de cima para baixo). A mesma lista vale para as duas telas: é o que torna a
 * prévia "igual ao celular". O que é só da prévia (a faixa da D4, o motivo dos desabilitados) não entra.
 */
const TELAS: Record<'treino' | 'dia' | 'exercicio' | 'dieta', Peca[]> = {
  treino: [{ titulo: 'Treino' }, 'Divisões da semana', 'Peito e tríceps', 'Costas e bíceps', 'Pernas', 'Orientações do treinador', 'Baixar PDF do treino'],
  dia: [{ titulo: 'Segunda · Peito e tríceps' }, '5 exercícios programados', 'Hoje · 19/10/2026', '0 de 15 séries · 0 de 5 exercícios', 'Começar treino', 'Outras datas',
    'Registrar em outro dia', /Exercício sae1/, /Exercício sae5/, /^O que você preenche é salvo sozinho/],
  exercicio: ['Segunda - Peito e tríceps', 'Exercício 1 de 5', { titulo: 'Exercício sae1' }, 'Guia', /^Descanso/, 'Carga de trabalho de hoje', /^Séries/,
    'Lista do dia', /^O que você preenche é salvo sozinho/],
  dieta: [{ titulo: 'Dieta' }, 'Água de hoje', 'Orientações', 'Observações', 'Lista de compras', 'Total do dia', 'Almoço', 'Arroz fictício', 'Baixar PDF da dieta'],
};

/** A caixa de uma peça visível. A tela pode redesenhar o nó entre o `toBeVisible` e a medida: mede de novo. */
async function caixaDe(l: Locator) {
  let caixa: Awaited<ReturnType<Locator['boundingBox']>> = null;
  await expect(async () => {
    caixa = await l.boundingBox();
    expect(caixa).not.toBeNull();
  }).toPass();
  return caixa!;
}

async function emOrdem(raiz: Page | Locator, pecas: Peca[]) {
  let antes = -Infinity;
  for (const p of pecas) {
    const l = (typeof p === 'object' && 'titulo' in p ? raiz.getByRole('heading', { name: p.titulo, exact: true }) : raiz.getByText(p, { exact: typeof p === 'string' })).first();
    await expect(l, `${String(typeof p === 'object' && 'titulo' in p ? p.titulo : p)} na tela`).toBeVisible();
    const { y } = await caixaDe(l);
    // Folga de 4 px: peças na mesma linha (o selo "Hoje" e a contagem) alinham pelo centro, não pelo topo.
    expect(y, `${String(typeof p === 'object' && 'titulo' in p ? p.titulo : p)} depois da peça anterior`).toBeGreaterThanOrEqual(antes - 4);
    antes = y;
  }
}

for (const t of TEMAS) test(`aluno de verdade a 390 px (${t}): treino, dia, exercício e dieta`, async ({ page }) => {
  const sufixo = `aluno-${t.toLowerCase()}`;
  const { errosDaPagina } = await comoAluno(page, t);
  await page.goto('/aluno/treino');
  await emOrdem(page, TELAS.treino);
  await capturar(page, `1-treino-${sufixo}`);
  await page.goto('/aluno/sessao/sa?data=2026-10-19');
  await emOrdem(page, TELAS.dia);
  await capturar(page, `2-dia-${sufixo}`);
  await page.goto('/aluno/sessao/sa/sae1?data=2026-10-19');
  await emOrdem(page, TELAS.exercicio);
  await expect(page.getByRole('button', { name: 'Próximo: Exercício sae2' })).toBeVisible();
  await capturar(page, `3-exercicio-${sufixo}`);
  await page.goto('/aluno/dieta');
  await emOrdem(page, TELAS.dieta);
  await capturar(page, `4-dieta-${sufixo}`);
  expect(errosDaPagina).toEqual([]);
});

// 390 px nos três temas; 1280 px no claro (a moldura do celular no PC).
for (const [largura, t] of [...TEMAS.map((x) => [LARGURA, x] as const), [1280, 'CLARO'] as const]) {
  test(`"Ver como o aluno" a ${largura} px (${t}): as mesmas peças, na mesma ordem, e só GET`, async ({ page }) => {
    const sufixo = `previa-${largura}-${t.toLowerCase()}`;
    const { errosDaPagina, naoTratadas } = await comoTreinador(page, {
      [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO },
      [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA },
      'GET /alimentos/fatores': { corpo: FATORES },
    }, largura, t);
    await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
    const escritas: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && !(r.method() === 'HEAD' && new URL(r.url()).pathname === '/')) escritas.push(`${r.method()} ${r.url()}`); });
    await expect(page.getByRole('toolbar', { name: 'Ações do editor' })).toBeVisible();
    // Abrir a página renova a sessão (POST do refresh): isso é do editor, não da prévia; conta só daqui em diante.
    escritas.length = 0;
    await tocarNaBarra(page, 'Ver como o aluno');
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await emOrdem(folha, TELAS.treino);
    // O título do plano é nome de trabalho do treinador: o aluno não o vê (25/11).
    await expect(folha.getByText(/Treino de outubro/)).toHaveCount(0);
    await capturar(page, `1-treino-${sufixo}`);
    await folha.getByRole('button', { name: /Peito e tríceps/ }).click();
    await emOrdem(folha, TELAS.dia);
    await capturar(page, `2-dia-${sufixo}`);
    // "Começar treino" só anda dentro da prévia: abre o primeiro exercício, sem gravar o início.
    await folha.getByRole('button', { name: 'Começar treino' }).click();
    await emOrdem(folha, TELAS.exercicio);
    // "Próximo" é a barra fixa de baixo (rodapé da folha): fica fora da ordem, que é a da rolagem.
    await expect(folha.getByRole('button', { name: /^Descanso/ })).toBeDisabled();
    await capturar(page, `3-exercicio-${sufixo}`);
    await folha.getByRole('button', { name: 'Próximo: Exercício sae2' }).click();
    await expect(folha.getByRole('heading', { name: 'Exercício sae2', exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    expect(escritas).toEqual([]);
    // Fechar a folha volta uma entrada do histórico; navegar antes de ela chegar aborta o `goto`.
    await expect(async () => { await page.goto(`/treinador/dietas/${DIETA_ID}/editar`); }).toPass();
    await expect(page.getByRole('toolbar', { name: 'Ações do editor' })).toBeVisible();
    escritas.length = 0;
    await tocarNaBarra(page, 'Ver como o aluno');
    const daDieta = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await emOrdem(daDieta, TELAS.dieta);
    await expect(daDieta.getByRole('button', { name: /^Somar Copo, 250 ml/ })).toBeDisabled();
    await capturar(page, `4-dieta-${sufixo}`);
    expect(escritas).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

const PLANOS: RespostasApi = {
  [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO },
  [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA },
  'GET /alimentos/fatores': { corpo: FATORES },
};

async function abrirPrevia(page: Page, plano: 'treinos' | 'dietas') {
  // Quem acabou de fechar outra prévia ainda espera a volta do histórico, que aborta o `goto`: tenta de novo.
  await expect(async () => { await page.goto(`/treinador/${plano}/${plano === 'treinos' ? TREINO_ID : DIETA_ID}/editar`); }).toPass();
  await tocarNaBarra(page, 'Ver como o aluno');
  return page.getByRole('dialog', { name: 'Ver como o aluno' });
}

/**
 * A prévia é uma folha só que troca de "tela": a cada troca a rolagem DELA volta ao início (lote 5A, achado A1: pedir a
 * rolagem fora da folha rolava o editor, por baixo). Altura baixa para a tela nunca caber inteira: rolar ao fim tira o
 * título da vista, e o toque tem de trazê-lo de volta.
 */
for (const largura of [LARGURA, 1280]) test(`"Ver como o aluno" a ${largura} px: trocar de tela volta ao início da folha`, async ({ page }) => {
  const { errosDaPagina } = await comoTreinador(page, PLANOS, largura, 'CLARO', { altura: 640 });
  const folha = await abrirPrevia(page, 'treinos');
  const titulo = (nome: string) => folha.getByRole('heading', { name: nome, exact: true });
  /** Rola até a nota do fim da tela e confere que o título saiu da vista (senão o teste não provaria nada). */
  const aoFim = async (nome: string, nota: string | RegExp) => {
    await folha.getByText(nota).last().scrollIntoViewIfNeeded();
    await expect(titulo(nome)).not.toBeInViewport();
  };
  await folha.getByRole('button', { name: /Peito e tríceps/ }).click();
  await expect(titulo('Segunda · Peito e tríceps')).toBeInViewport();
  // O último exercício da lista do dia, tocado lá embaixo.
  await aoFim('Segunda · Peito e tríceps', /^O que você preenche é salvo sozinho/);
  await folha.getByRole('link', { name: /Exercício sae5/ }).click();
  await expect(titulo('Exercício sae5')).toBeInViewport();
  await aoFim('Exercício sae5', /^O que você preenche é salvo sozinho/);
  await folha.getByRole('button', { name: 'Anterior: Exercício sae4' }).click();
  await expect(titulo('Exercício sae4')).toBeInViewport();
  await aoFim('Exercício sae4', /^O que você preenche é salvo sozinho/);
  await folha.getByRole('button', { name: 'Próximo: Exercício sae5' }).click();
  await expect(titulo('Exercício sae5')).toBeInViewport();
  expect(errosDaPagina).toEqual([]);
});

/**
 * Com o balão do ⓘ aberto, o ponto onde ele cobre o bloco seguinte é do balão (achado A2: na web toda `View` empilha à
 * parte, e o bloco de depois pintava por cima). `alvo`: caixas do bloco coberto, unidas.
 */
async function balaoPorCima(page: Page, folha: Locator, alvo: Locator[], captura: string) {
  await folha.getByRole('button', { name: 'Sobre esta tela' }).click();
  const balao = page.getByRole('dialog', { name: 'Sobre esta tela' });
  await expect(balao).toBeVisible();
  // O balão nasce transparente no canto, se mede e só então vai para o lugar (`ui/Balao`): a caixa só vale depois.
  await expect(balao).toHaveCSS('opacity', '1');
  const b = (await caixaParada(balao))!;
  const caixas = await Promise.all(alvo.map(async (l) => (await caixaParada(l))!));
  const a = {
    x: Math.min(...caixas.map((c) => c.x)), y: Math.min(...caixas.map((c) => c.y)),
    fimX: Math.max(...caixas.map((c) => c.x + c.width)), fimY: Math.max(...caixas.map((c) => c.y + c.height)),
  };
  const x0 = Math.max(b.x, a.x), x1 = Math.min(b.x + b.width, a.fimX), y0 = Math.max(b.y, a.y), y1 = Math.min(b.y + b.height, a.fimY);
  expect(x1 - x0, 'o balão cobre o bloco na horizontal').toBeGreaterThan(8);
  expect(y1 - y0, 'o balão cobre o bloco na vertical').toBeGreaterThan(8);
  const noBalao = await balao.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)), [(x0 + x1) / 2, (y0 + y1) / 2]);
  await capturar(page, captura);
  expect(noBalao, 'o ponto em comum é do balão, não do bloco de baixo').toBe(true);
  // Fecha pelo próprio ⓘ (o Esc tem caso próprio, logo abaixo).
  await folha.getByRole('button', { name: 'Sobre esta tela' }).click();
  await expect(balao).toHaveCount(0);
}

/**
 * Esc com o balão do ⓘ aberto fecha só o balão: a prévia (um `Modal`) continua aberta e o foco volta ao ⓘ; o segundo Esc
 * fecha a prévia. Antes, o `keyup` do Esc chegava ao `Modal` e fechava a folha inteira junto.
 */
for (const largura of [LARGURA, 1280]) test(`"Ver como o aluno" a ${largura} px: Esc fecha o balão do ⓘ, não a prévia`, async ({ page }) => {
  const { errosDaPagina } = await comoTreinador(page, PLANOS, largura, 'CLARO');
  const folha = await abrirPrevia(page, 'treinos');
  const faixa = folha.getByText('Prévia: é assim que o aluno vê. Nada é registrado aqui.', { exact: true });
  await expect(faixa).toBeVisible();
  const sobre = folha.getByRole('button', { name: 'Sobre esta tela' });
  await sobre.click();
  const balao = page.getByRole('dialog', { name: 'Sobre esta tela' });
  await expect(balao).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(balao).toHaveCount(0);
  await expect(folha).toBeVisible();
  await expect(faixa).toBeVisible();
  await expect(folha.getByRole('heading', { name: 'Treino', exact: true })).toBeVisible();
  await expect(sobre).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [LARGURA, 1280]) test(`"Ver como o aluno" a ${largura} px: o balão do ⓘ fica por cima do que vem depois`, async ({ page }) => {
  const { errosDaPagina } = await comoTreinador(page, PLANOS, largura, 'CLARO');
  let folha = await abrirPrevia(page, 'treinos');
  const divisoes = folha.getByRole('heading', { name: 'Divisões da semana', exact: true });
  await expect(divisoes).toBeVisible();
  await balaoPorCima(page, folha, [divisoes, folha.getByRole('button', { name: /Peito e tríceps/ })], `5-treino-sobre-${largura}`);
  await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
  folha = await abrirPrevia(page, 'dietas');
  await expect(folha.getByText('Água de hoje')).toBeVisible();
  // O bloco logo abaixo do título é o seletor de dia (30/12); antes era o "Marcado hoje", que desceu.
  await balaoPorCima(page, folha, [folha.getByRole('radiogroup', { name: 'Dia da dieta' })], `5-dieta-sobre-${largura}`);
  expect(errosDaPagina).toEqual([]);
});

/**
 * "Concluir treino" ligado (`retornoHabilitado`): o resumo ao vivo do dia, o "Concluir treino" e a "Nota" do exercício
 * aparecem no aluno; a prévia tem de mostrar os mesmos, na mesma ordem, desabilitados, e continuar só com GET.
 */
const COM_RETORNO: Record<'dia' | 'ultimo', Peca[]> = {
  // Desde 15/12 (`docs/planos/chips-e-cartao-do-dia-15-12.md`, D3 e D4) o cartão do dia traz a contagem na barra, o "Começar treino"
  // dentro dele e o "Concluir treino" embaixo; o segundo "Concluir treino" fica depois da lista (contado à parte).
  dia: [{ titulo: 'Segunda · Peito e tríceps' }, '5 exercícios programados', 'Duração', 'Volume', 'Hoje · 19/10/2026', '0 de 15 séries · 0 de 5 exercícios',
    'Começar treino', 'Concluir treino',
    'Outras datas', /Exercício sae5/, /^O que você preenche é salvo sozinho/],
  // A faixa do resumo (Duração, Volume, Séries) fica no topo do exercício, antes do nome.
  ultimo: ['Exercício 5 de 5', 'Duração', { titulo: 'Exercício sae5' }, 'Guia', /^Descanso/, 'Nota', /0 de 15 séries feitas neste treino/, 'Concluir treino',
    'Anterior', 'Lista do dia', /^O que você preenche é salvo sozinho/],
};

/** "Como fazer", "Descanso" e "Nota" numa linha só, como no celular do aluno (o motivo da prévia não empurra a "Nota"). */
async function acoesNumaLinha(raiz: Page | Locator) {
  const ys = await Promise.all([/^Como fazer/, /^Descanso/, /nota de Exercício sae5/].map(async (n) => (await caixaDe(raiz.getByRole('button', { name: n }))).y));
  expect(Math.max(...ys) - Math.min(...ys), 'as três ações na mesma linha').toBeLessThanOrEqual(2);
}

test('com "Concluir treino" ligado, a 390 px: o aluno de verdade', async ({ page }) => {
  const { errosDaPagina } = await comoAluno(page, 'CLARO', true);
  await page.goto('/aluno/sessao/sa?data=2026-10-19');
  await emOrdem(page, COM_RETORNO.dia);
  await expect(page.getByRole('button', { name: 'Concluir treino', exact: true })).toHaveCount(2);
  await capturar(page, '6-dia-retorno-aluno');
  await page.goto('/aluno/sessao/sa/sae5?data=2026-10-19');
  // No aparelho o "Concluir treino" é o rodapé fixo da tela (abaixo de tudo); na prévia ele vem na própria lista.
  await emOrdem(page, COM_RETORNO.ultimo.filter((p) => p !== 'Concluir treino'));
  await expect(page.getByRole('button', { name: 'Concluir treino', exact: true })).toBeVisible();
  await acoesNumaLinha(page);
  await capturar(page, '7-ultimo-retorno-aluno');
  expect(errosDaPagina).toEqual([]);
});

test('com "Concluir treino" ligado, a 390 px: a prévia mostra o mesmo, desabilitado, e só GET', async ({ page }) => {
  const { errosDaPagina, naoTratadas } = await comoTreinador(page, PLANOS, LARGURA, 'CLARO', { retorno: true });
  await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
  await expect(page.getByRole('toolbar', { name: 'Ações do editor' })).toBeVisible();
  const escritas: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET' && !(r.method() === 'HEAD' && new URL(r.url()).pathname === '/')) escritas.push(`${r.method()} ${r.url()}`); });
  await tocarNaBarra(page, 'Ver como o aluno');
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await folha.getByRole('button', { name: /Peito e tríceps/ }).click();
  await emOrdem(folha, COM_RETORNO.dia);
  const concluir = folha.getByRole('button', { name: 'Concluir treino', exact: true });
  await expect(concluir).toHaveCount(2);
  for (const b of await concluir.all()) await expect(b).toBeDisabled();
  await capturar(page, '6-dia-retorno-previa');
  await folha.getByRole('link', { name: /Exercício sae5/ }).click();
  await emOrdem(folha, COM_RETORNO.ultimo);
  await acoesNumaLinha(folha);
  await expect(folha.getByRole('button', { name: 'Concluir treino', exact: true })).toBeDisabled();
  await expect(folha.getByRole('button', { name: /nota de Exercício sae5/ })).toBeDisabled();
  await capturar(page, '7-ultimo-retorno-previa');
  expect(escritas).toEqual([]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
