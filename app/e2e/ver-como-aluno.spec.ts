import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ConteudoTreino, FatoresDoAlimento, PlanoDetalhe, PlanoResumo, Receita } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { caixaParada } from './layoutEstavel';

/**
 * "Ver como o aluno" (C34, plano `ver-como-aluno`): o botão da barra do editor abre a Folha com a prévia só de leitura,
 * montada com o que está na tela (inclusive o que não foi salvo), a faixa da D4, o ✓ desabilitado e sem efeito, e
 * nenhuma requisição além de GET depois de abrir. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const TREINO_ID = 'p0000000-0000-4000-8000-0000000000a1';
const DIETA_ID = 'p0000000-0000-4000-8000-0000000000b1';
const TEXTO_DA_PREVIA = 'Prévia: é assim que o aluno vê. Nada é registrado aqui.';

function resumo(id: string, titulo: string): PlanoResumo {
  return {
    id, alunoId: ALUNO_ID, pastaId: null, titulo, inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 3,
  };
}

const TREINO: PlanoDetalhe<ConteudoTreino> = {
  plano: resumo(TREINO_ID, 'Treino de teste'),
  rascunho: {
    objetivo: null,
    orientacoes: null,
    sessoes: [
      sessaoDeTreino('sa', [exercicio('remada', { nome: 'Remada fictícia', series: [serie('s1'), serie('s2')] })], [], { nome: 'Costas' }),
    ],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

const DIETA: PlanoDetalhe<ConteudoDieta> = {
  plano: resumo(DIETA_ID, 'Dieta de teste'),
  rascunho: {
    objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null, variacoes: [],
    refeicoes: [{
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
      opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [{
        uid: 'arroz', alimentoId: 'arroz', nome: 'Arroz fictício', quantidade: 150, unidade: 'g',
        kcal: null, proteina: null, carboidrato: null, gordura: null, manual: false, fatorCorrecao: null, fatorCoccao: null,
      }] }],
    }],
  },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000b1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};

const FATORES: FatoresDoAlimento[] = [{ alimentoId: 'arroz', fatorCorrecao: null, fatorCoccao: 2.5, grupo: 'Cereais e derivados' }];

/** Sessão do treinador com o tema escolhido e as rotas que os editores leem ao abrir. */
async function abrirApi(page: Page, tema: 'CLARO' | 'ESCURO', extra: RespostasApi) {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    // O editor em duas colunas (1280) mostra a foto do aluno; sem foto a API responde 404.
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /alimentos': { corpo: [] },
    // O ponto de Interessados no menu lateral.
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...extra,
  });
}

/**
 * A partir de agora, guarda todo pedido que não é GET (para a página inteira, não só a API). A única exceção é o `HEAD /`
 * do NetInfo, que confere a conexão na própria origem do app de tempos em tempos, com ou sem a prévia (não lê nem grava dado).
 */
function gravarEscritas(page: Page) {
  const escritas: string[] = [];
  const pedidos: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    pedidos.push(`${r.method()} ${url.pathname}`);
    const conferenciaDeConexao = r.method() === 'HEAD' && url.pathname === '/';
    if (r.method() !== 'GET' && !conferenciaDeConexao) escritas.push(`${r.method()} ${r.url()}`);
  });
  return { escritas, pedidos };
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [390, 1280]) {
    test(`treino: prévia com a sessão renomeada sem salvar, ✓ sem efeito e só GET (${largura}px, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { naoTratadas, errosDaPagina } = await abrirApi(page, tema, { [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO } });
      await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
      await page.getByRole('button', { name: /^Editar sessão/ }).click();
      const nome = page.getByRole('textbox', { name: 'Nome da sessão' });
      await expect(nome).toHaveValue('Costas');
      await nome.fill('Costas no rascunho');
      await page.screenshot({ path: testInfo.outputPath(`treino-barra-${largura}-${tema}.png`) });

      const { escritas, pedidos } = gravarEscritas(page);
      await tocarNaBarra(page, 'Ver como o aluno');
      const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(folha).toBeVisible();
      await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
      await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`treino-divisoes-${largura}-${tema}.png`) });

      // O nome editado e não salvo é o que o aluno veria; o dia abre a lista de exercícios, e o exercício, as séries.
      await folha.getByRole('button', { name: /Costas no rascunho/ }).click();
      await expect(folha.getByText('1 exercício programado')).toBeVisible();
      await folha.getByRole('link', { name: /Remada fictícia/ }).click();
      await expect(folha.getByText(/Exercício 1 de 1/)).toBeVisible();

      // Sanfona (15/12): só a série 1 aberta tem o ✓; a 2 é a linha fechada.
      const marcas = folha.getByRole('checkbox');
      await expect(marcas).toHaveCount(1);
      await expect(folha.getByRole('button', { name: /^Série 2, .*abrir para registrar$/ })).toBeVisible();
      const primeira = marcas.first();
      await expect(primeira).toBeDisabled();
      await primeira.click({ force: true });
      await expect(primeira).toHaveAttribute('aria-checked', 'false');
      await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
      // Os controles da carga parecem ativos, mas na prévia não gravam nada (o "só GET" no fim cobre também eles).
      await folha.getByRole('button', { name: /^Aumentar/ }).first().click();
      await page.screenshot({ path: testInfo.outputPath(`treino-exercicio-${largura}-${tema}.png`) });
      if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/previa-exercicio-${largura}-${tema}.png` });

      // Voltar (a seta do topo, como no celular do aluno) percorre o mesmo caminho, sem sair da folha.
      await folha.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(folha.getByText('1 exercício programado')).toBeVisible();
      await folha.getByRole('button', { name: 'Voltar', exact: true }).click();
      await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();

      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(folha).toHaveCount(0);
      // O editor continua com o rascunho: nada foi salvo nem registrado.
      await expect(nome).toHaveValue('Costas no rascunho');
      expect(escritas).toEqual([]);
      expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`dieta: prévia sem o título do plano (mesmo mudado sem salvar), fatores da biblioteca e só GET (${largura}px, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const { naoTratadas, errosDaPagina } = await abrirApi(page, tema, {
        [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA },
        'GET /alimentos/fatores': { corpo: FATORES },
      });
      await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
      await page.getByRole('button', { name: /Configuração do plano/ }).click();
      const nome = page.getByRole('textbox', { name: 'Título' });
      await expect(nome).toHaveValue('Dieta de teste');
      await nome.fill('Dieta no rascunho');

      const { escritas, pedidos } = gravarEscritas(page);
      await tocarNaBarra(page, 'Ver como o aluno');
      const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(folha).toBeVisible();
      await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
      await expect(folha.getByText(/Almoço/).first()).toBeVisible();
      // O título é nome de trabalho do treinador: o aluno não o vê (25/11), nem o salvo nem o do rascunho.
      await expect(folha.getByText(/Dieta no rascunho|Dieta de teste/)).toHaveCount(0);
      await expect(folha.getByText('Arroz fictício').first()).toBeVisible();
      // Só a água (18/12) e o PDF: a Lista de compras abre dentro da prévia (15/12, pedido do Gustavo; `ver-como-aluno-lista.spec.ts`).
      await expect(folha.getByText('Só o aluno abre isto no app dele.')).toHaveCount(2);
      // D7: os fatores vêm da biblioteca na hora (prova também que o ouvinte de pedidos está ligado).
      expect(pedidos.some((p) => p.startsWith('GET /api/alimentos/fatores'))).toBe(true);

      // O PDF fica desabilitado e sem efeito; a Lista de compras fica habilitada (15/12) e abre dentro da prévia.
      const url = page.url();
      const pdf = folha.getByRole('button', { name: 'Baixar PDF da dieta' });
      await expect(pdf).toBeDisabled();
      await pdf.click({ force: true });
      await expect(folha.getByRole('button', { name: 'Lista de compras' })).toBeEnabled();
      expect(page.url()).toBe(url);
      await expect(folha.getByRole('dialog', { name: 'PDF da dieta' })).toHaveCount(0);
      await page.screenshot({ path: testInfo.outputPath(`dieta-${largura}-${tema}.png`) });

      await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(nome).toHaveValue('Dieta no rascunho');
      expect(escritas).toEqual([]);
      expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('dieta: fatores que não carregam mostram o erro e "Tentar de novo" busca outra vez', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  let vezes = 0;
  const { errosDaPagina } = await abrirApi(page, 'CLARO', {
    [`GET /planos-dieta/${DIETA_ID}`]: { corpo: DIETA },
    'GET /alimentos/fatores': (_pedido, route) => {
      vezes += 1;
      const r = vezes === 1 ? erroApi(500, 'Erro.') : { status: 200, corpo: FATORES };
      return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.corpo) });
    },
  });
  await page.goto(`/treinador/dietas/${DIETA_ID}/editar`);
  await expect(page.getByRole('button', { name: 'Ver como o aluno' })).toBeVisible();
  const { escritas } = gravarEscritas(page);
  await tocarNaBarra(page, 'Ver como o aluno');
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(folha.getByText('Arroz fictício').first()).toBeVisible();
  expect(vezes).toBe(2);
  expect(escritas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

/**
 * Modelos do Planejamento (D7 de 01/12): o mesmo botão no cabeçalho (na faixa do título no PC, na barra no celular) da
 * Semana de treino (a semana inteira), do Dia de treino (abre na sessão) e da Receita de séries (abre nas séries, num
 * exercício de exemplo sem nome nem carga) e, desde 22/12, do modelo de mobilidade (as seções). Só GET sai da tela.
 */
const SEMANA_ID = 'r0000000-0000-4000-8000-0000000000c1';
const DIA_ID = 'r0000000-0000-4000-8000-0000000000c2';
const RECEITA_ID = 'r0000000-0000-4000-8000-0000000000c3';
const MOBILIDADE_ID = 'r0000000-0000-4000-8000-0000000000c4';
const modeloDe = (id: string, tipo: Receita['tipo'], nome: string, conteudo: unknown): Receita =>
  ({ id, tipo, origem: 'CONSULTORIA', nome, descricao: null, conteudo, ordem: 0, pastaId: null, versao: 1 });
const MODELOS = {
  semana: modeloDe(SEMANA_ID, 'PLANO_TREINO', 'Semana fictícia', TREINO.rascunho),
  dia: modeloDe(DIA_ID, 'SESSAO_TREINO', 'Dia fictício', TREINO.rascunho),
  receita: modeloDe(RECEITA_ID, 'SERIES', 'Receita fictícia', { series: TREINO.rascunho.sessoes[0].exercicios[0].series.map(({ uid: _uid, ...s }) => s) }),
  mobilidade: modeloDe(MOBILIDADE_ID, 'MOBILIDADE', 'Mobilidade fictícia', { orientacoes: null, secoes: [{ uid: 's1', titulo: 'Aquecimento', itens: [{ uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null }] }] }),
};

async function abrirModelo(page: Page, modelo: Receita, extra: RespostasApi = {}) {
  const api = await abrirApi(page, 'CLARO', {
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${modelo.id}`]: { corpo: modelo },
    ...extra,
  });
  await page.goto(`/treinador/planejamento/modelo/${modelo.id}/editar`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  return api;
}

for (const largura of [390, 1280]) {
  test(`semana de treino: a semana inteira, com o nome da sessão ainda não salvo, e só GET (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, MODELOS.semana);
    await page.getByRole('button', { name: /^Editar sessão/ }).click();
    await page.getByRole('textbox', { name: 'Nome da sessão' }).fill('Costas no modelo');
    const { escritas, pedidos } = gravarEscritas(page);
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
    await expect(folha.getByText('Divisões da semana', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`modelo-semana-${largura}.png`) });
    await folha.getByRole('button', { name: /Costas no modelo/ }).click();
    await folha.getByRole('link', { name: /Remada fictícia/ }).click();
    await expect(folha.getByText(/Exercício 1 de 1/)).toBeVisible();
    await expect(folha.getByRole('checkbox').first()).toBeDisabled();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    expect(escritas).toEqual([]);
    expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`dia de treino: abre na sessão, sem voltar às divisões (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, MODELOS.dia);
    const { escritas } = gravarEscritas(page);
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText('1 exercício programado')).toBeVisible();
    await expect(folha.getByText('Divisões da semana', { exact: true })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Voltar', exact: true })).toHaveCount(0);
    await folha.getByRole('link', { name: /Remada fictícia/ }).click();
    await folha.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(folha.getByText('1 exercício programado')).toBeVisible();
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    expect(escritas).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`receita de séries: as séries num exercício de exemplo, ✓ desabilitado, sem carga inventada (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, MODELOS.receita);
    const { escritas } = gravarEscritas(page);
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    // A explicação mora no ⓘ do título (14/12, lote 5A), como nas outras telas da prévia.
    const sobre = folha.getByRole('button', { name: 'Sobre esta tela' });
    await sobre.click();
    // O balão é um portal dentro da folha, fora do painel dela (15/12, `ui/Balao`): procura na página.
    await expect(page.getByRole('dialog', { name: 'Sobre esta tela' }).getByText('As séries desta receita num exercício, como o aluno as vê.')).toBeVisible();
    await sobre.click();
    await expect(folha.getByRole('button', { name: 'Voltar', exact: true })).toHaveCount(0);
    // Sanfona (15/12): só a série 1 aberta tem o ✓; a 2 é a linha fechada.
    const marcas = folha.getByRole('checkbox');
    await expect(marcas).toHaveCount(1);
    await expect(folha.getByRole('button', { name: /^Série 2, .*abrir para registrar$/ })).toBeVisible();
    await expect(marcas.first()).toBeDisabled();
    // Nada de carga que ninguém escreveu: o campo da carga começa vazio.
    await expect(folha.getByText(/\d+(,\d+)? kg/)).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`modelo-receita-${largura}.png`) });
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    expect(escritas).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`modelo de mobilidade: "Ver como o aluno" mostra as seções (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirModelo(page, MODELOS.mobilidade);
    await expect(page.getByRole('button', { name: 'Salvar modelo' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Ver como o aluno' }).getByText('Gato-vaca')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

// Decisão 17 (Gustavo, 04/11): mesmo com o treinador em libras, a prévia mostra kg (a unidade do aluno fica no aparelho dele).
test('treino: prévia em kg mesmo com o treinador em libras', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ unidadeDeCarga: 'lb' })), TREINADOR.id);
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR'], unidadeDeCargaHabilitada: true })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${TREINO_ID}`]: { corpo: TREINO },
  });
  await page.goto(`/treinador/treinos/${TREINO_ID}/editar`);
  await tocarNaBarra(page, 'Ver como o aluno');
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await folha.getByRole('button', { name: /Costas/ }).click();
  await folha.getByRole('link', { name: /Remada fictícia/ }).click();
  await expect(folha.getByRole('button', { name: /^Aumentar .* kg em / }).first()).toBeVisible();
  await expect(folha.getByRole('button', { name: /^Aumentar .* lb em / })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

/**
 * Dieta (D7 de 01/12): o modelo de dieta ganha o "Ver como o aluno" no cabeçalho (na faixa do título no PC, na barra no
 * celular), com a dieta inteira (refeições, Orientações e Observações), e só GET sai da tela; no editor da dieta do aluno
 * (que já tinha o botão na barra) não há mais "Prévia" por alimento, Orientações ou Observações.
 */
const MODELO_DIETA_ID = 'r0000000-0000-4000-8000-0000000000c5';
const CONTEUDO_DO_MODELO_DE_DIETA: ConteudoDieta = {
  ...DIETA.rascunho,
  orientacoes: [{ titulo: 'Hidratação fictícia', texto: 'Beba água ao longo do dia.' }],
  observacoes: 'Evite frituras fictícias.',
  refeicoes: [
    ...DIETA.rascunho.refeicoes,
    { uid: 'jantar', nome: 'Jantar', horario: '19:30', observacao: null, opcoes: [{ uid: 'jantar-a', rotulo: 'A', itens: [{
      uid: 'batata', alimentoId: null, nome: 'Batata fictícia', quantidade: 200, unidade: 'g',
      kcal: null, proteina: null, carboidrato: null, gordura: null, manual: true, fatorCorrecao: null, fatorCoccao: null,
    }] }] },
  ],
};
const MODELO_DE_DIETA = modeloDe(MODELO_DIETA_ID, 'PLANO_DIETA', 'Dieta fictícia de manutenção', CONTEUDO_DO_MODELO_DE_DIETA);
/** A prévia por item que existia até 01/12: nem o botão, nem a caixa do alimento, nem a do complemento. */
async function semPreviaPorItem(page: Page) {
  await expect(page.getByRole('button', { name: /^(Mostrar prévia para o aluno|Minimizar prévia)$/ })).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Prévia para o aluno' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Como o aluno vê' })).toHaveCount(0);
}

for (const largura of [390, 1280]) {
  test(`modelo de dieta: "Ver como o aluno" no cabeçalho abre a dieta inteira, sem prévia por item, e só GET (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, MODELO_DE_DIETA, { 'GET /alimentos/fatores': { corpo: FATORES } });
    await expect(page.getByRole('heading', { level: 1, name: 'Dieta fictícia de manutenção' })).toBeVisible();
    const botao = page.getByRole('button', { name: 'Ver como o aluno', exact: true });
    await expect(botao).toHaveCount(1);
    // No PC, na faixa do título (cabeçalho único); no celular, o olho na barra do modelo, que não passa da tela.
    const caixa = (await caixaParada(botao))!;
    if (largura >= 1280) {
      const titulo = (await caixaParada(page.getByRole('heading', { level: 1 })))!;
      expect(Math.abs((caixa.y + caixa.height / 2) - (titulo.y + titulo.height / 2))).toBeLessThan(40);
    }
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    await semPreviaPorItem(page);
    await page.screenshot({ path: testInfo.outputPath(`modelo-dieta-cabecalho-${largura}.png`) });

    const { escritas, pedidos } = gravarEscritas(page);
    await botao.click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
    // A dieta inteira: as duas refeições, as Orientações e as Observações, sem o nome de trabalho do modelo.
    for (const texto of [/Almoço/, /Jantar/, /Orientações/, /Observações/]) await expect(folha.getByText(texto).first()).toBeVisible();
    await expect(folha.getByText('Arroz fictício').first()).toBeVisible();
    await expect(folha.getByText('Dieta fictícia de manutenção')).toHaveCount(0);
    expect(pedidos.some((p) => p.startsWith('GET /api/alimentos/fatores'))).toBe(true);
    // 15/12: a lista abre dentro da prévia (`ver-como-aluno-lista.spec.ts`).
    await expect(folha.getByRole('button', { name: 'Lista de compras' })).toBeEnabled();
    await page.screenshot({ path: testInfo.outputPath(`modelo-dieta-previa-${largura}.png`) });
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    expect(escritas).toEqual([]);
    expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`dieta do aluno: o alimento aberto e os complementos sem "Prévia" própria; o botão segue na barra (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await abrirApi(page, 'CLARO', {
      [`GET /planos-dieta/${DIETA_ID}`]: { corpo: { ...DIETA, rascunho: CONTEUDO_DO_MODELO_DE_DIETA } },
    });
    // Fechar a folha volta uma entrada do histórico; navegar antes de ela chegar aborta o `goto`.
    await expect(async () => { await page.goto(`/treinador/dietas/${DIETA_ID}/editar`); }).toPass();
    await expect(page.getByRole('toolbar', { name: 'Ações do editor' }).getByRole('button', { name: largura < 768 ? 'Mais ações' : 'Ver como o aluno', exact: true })).toBeVisible();
    const fechada = page.getByRole('button', { name: /Almoço, fechado$/ });
    if (await fechada.count()) await fechada.click();
    const arroz = page.getByRole('button', { name: /^Arroz fictício, (sem kcal e macros, não entra no total, )?quantidade/ });
    if ((await arroz.getAttribute('aria-expanded')) !== 'true') await arroz.click();
    await expect(page.getByRole('region', { name: 'Editando Arroz fictício' })).toBeVisible();
    await semPreviaPorItem(page);
    // Orientações e Observações: no índice (PC) ou nas abas do cartão Complementos (celular).
    for (const nome of ['Orientações', 'Observações']) {
      if (largura >= 1280) await page.getByRole('group', { name: 'Complementos do plano' }).getByRole('button', { name: new RegExp(`^${nome},`) }).click();
      else await page.getByRole('tab', { name: new RegExp(`^${nome}`) }).click();
      await semPreviaPorItem(page);
    }
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
