import { expect, test, type Page } from '@playwright/test';

import type { Desafio, FilaDeValidacao, TentativaParaValidar } from '../src/api/comunidadeTipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/** Campeonatos de marca pelo treinador (criar, validar, encerrar), com a API simulada. Só dados fictícios. */
const PERMISSOES = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'BIBLIOTECA_LER', 'COMUNIDADE_MODERAR'];
const REGRAS = 'Barra encosta no peito, pausa de um segundo e braços estendidos no fim.';
const SUPINO: Desafio = {
  id: 'c1', titulo: 'Supino de dezembro', descricao: REGRAS, premio: 'Uma camiseta do time.', empate: '', inicio: '2026-12-01', fim: '2026-12-20',
  sincronizaAte: '2026-12-21T03:00:00Z', podId: null, podNome: null, situacao: 'EM_VALIDACAO', participantes: 4, participando: false, placar: [],
  premioEntregueEm: null, revisao: null, paraConferir: [], tipo: 'MARCA', paraValidar: 3, semSexo: 1,
  marca: { exercicioId: 'e1', exercicioNome: 'Supino reto com barra', criterio: 'CARGA', cargaDefinidaKg: null, tentativasMaximas: 3, placarEscondido: true, separaPorSexo: true },
};
const tentativa = (id: string, alunoNome: string, cargaKg: number, extra: Partial<TentativaParaValidar> = {}): TentativaParaValidar => ({
  id, desafioId: 'c1', titulo: SUPINO.titulo, regras: REGRAS, exercicioNome: 'Supino reto com barra', criterio: 'CARGA', cargaDefinidaKg: null, alunoId: `a-${id}`,
  alunoNome, cargaKg, repeticoes: 1, enviadaEm: '2026-12-10T18:00:00Z', anteriores: [], ...extra,
});
const FILA = [
  tentativa('t1', 'Ana Exemplo', 62.5, {
    lesaoAtiva: true,
    anteriores: [{ id: 't0', situacao: 'RECUSADA', cargaKg: 60, repeticoes: 1, cargaValidadaKg: null, repeticoesValidadas: null, motivo: 'VIDEO_CORTADO', observacao: null,
      enviadaEm: '2026-12-05T18:00:00Z', decididaEm: '2026-12-06T18:00:00Z', temVideo: true }],
  }),
  tentativa('t2', 'Beto Exemplo', 100),
  tentativa('t3', 'Caio Exemplo', 90),
];
const ALTURA = (largura: number) => (largura < 800 ? 844 : 900);

/** A API de campeonatos com estado: decidir tira da fila, encerrar congela. */
async function montar(page: Page, extra: RespostasApi = {}, inicial: { lista?: Desafio[]; fila?: TentativaParaValidar[] } = {}) {
  const e = { lista: inicial.lista ?? [SUPINO], fila: inicial.fila ?? FILA };
  const fila = (): FilaDeValidacao => ({ total: e.fila.length, itens: e.fila });
  const decidir = (id: string) => {
    e.fila = e.fila.filter((t) => t.id !== id);
    e.lista = e.lista.map((d) => ({ ...d, paraValidar: e.fila.length }));
  };
  const idDe = (caminho: string) => caminho.split('/')[4];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES, 'ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'] })),
    'GET /comunidade/pods': { corpo: [] },
    'GET /comunidade/desafios': (_p, route) => json(route, e.lista),
    'GET /comunidade/desafios/tentativas': (_p, route) => json(route, fila()),
    'POST /comunidade/desafios/tentativas/{id}/validar': (p, route) => { decidir(idDe(p.caminho)); return json(route, fila()); },
    'POST /comunidade/desafios/tentativas/{id}/recusar': (p, route) => { decidir(idDe(p.caminho)); return json(route, fila()); },
    'GET /comunidade/desafios/tentativas/{id}/link': { corpo: { url: 'https://bucket.exemplo.invalid/video.mp4' } },
    'POST /comunidade/desafios/{id}/encerrar': (_p, route) => {
      e.lista = [{ ...e.lista[0], situacao: 'ENCERRADO', placar: [
        { posicao: 1, nome: 'Beto Exemplo', treinos: 0, voce: false, cargaKg: 100, repeticoes: 1, categoria: 'MASCULINO', posicaoCategoria: 1 },
        { posicao: 2, nome: 'Ana Exemplo', treinos: 0, voce: false, cargaKg: 60, repeticoes: 1, categoria: 'FEMININO', posicaoCategoria: 1 },
      ] }];
      return json(route, e.lista[0]);
    },
    ...extra,
  });
  return { api, e };
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test('cria um campeonato de marca: o tipo troca os campos, o exercício vem da Biblioteca e o que falta é dito', async ({ page }) => {
  const { api } = await montar(page, {
    'GET /exercicios': { corpo: [{ id: 'e1', nome: 'Supino reto com barra', grupoMuscular: 'Peito', modalidade: 'MUSCULACAO', videoUrl: null }] },
    'POST /comunidade/desafios': (p, route) => json(route, { ...SUPINO, ...(p.corpo as Partial<Desafio>), situacao: 'RASCUNHO' }),
  }, { lista: [], fila: [] });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/treinador/comunidade?aba=desafios');
  await page.getByRole('button', { name: 'Criar o primeiro campeonato' }).click();
  const folha = page.getByRole('dialog', { name: 'Novo campeonato' });
  await expect(folha.getByRole('radio', { name: 'Constância' })).toBeChecked();
  await expect(folha.getByText('Exercício', { exact: true })).toHaveCount(0);
  await folha.getByRole('radio', { name: 'Marca' }).click();
  await folha.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(folha.getByText('Escolha o exercício.')).toBeVisible();
  await expect(folha.getByText('Escreva as regras: é por elas que o vídeo é validado.')).toBeVisible();
  await expect(folha.getByLabel('Nome', { exact: true })).toBeFocused();

  await folha.getByLabel('Nome', { exact: true }).fill('Supino de dezembro');
  await folha.getByRole('button', { name: 'Escolher exercício' }).click();
  const biblioteca = page.getByRole('dialog', { name: 'Escolher exercício' });
  await biblioteca.getByLabel('Buscar na biblioteca').fill('inexistente');
  await expect(biblioteca.getByText('Nenhum exercício com “inexistente” na biblioteca.')).toBeVisible();
  await expect(biblioteca.getByText('como exercício manual')).toHaveCount(0);
  await biblioteca.getByLabel('Buscar na biblioteca').fill('supino');
  await biblioteca.getByRole('option', { name: /Supino reto com barra/ }).click();
  await expect(folha.getByText('Supino reto com barra')).toBeVisible();

  await folha.getByRole('radio', { name: 'Mais repetições' }).click();
  await folha.getByLabel(/^Carga definida/).fill('60');
  await folha.getByLabel('Regras de execução').fill(REGRAS);
  await folha.getByLabel('Início', { exact: true }).fill('01122026');
  await folha.getByLabel('Término', { exact: true }).fill('20122026');
  await folha.getByLabel('Separar masculino e feminino').click();
  await folha.getByLabel('Prêmio', { exact: true }).fill('Uma camiseta do time.');
  await semRolagemLateral(page);
  for (const largura of [390, 1280]) {
    await page.setViewportSize({ width: largura, height: ALTURA(largura) });
    await page.screenshot({ path: test.info().outputPath(`criacao-${largura}.png`) });
  }
  await folha.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(folha).toHaveCount(0);
  expect(api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/comunidade/desafios')?.corpo).toEqual({
    titulo: 'Supino de dezembro', descricao: REGRAS, premio: 'Uma camiseta do time.', empate: '', inicio: '2026-12-01', fim: '2026-12-20', podId: null,
    tipo: 'MARCA', exercicioId: 'e1', criterio: 'REPETICOES', cargaDefinidaKg: 60, tentativasMaximas: 3, placarEscondido: false, separaPorSexo: true,
  });
});

for (const largura of [390, 1280]) {
  test(`valida, corrige e recusa em sequência e encerra com o pódio (${largura} px)`, async ({ page }) => {
    const { api } = await montar(page);
    await page.setViewportSize({ width: largura, height: ALTURA(largura) });
    await page.goto('/treinador/comunidade?aba=desafios');
    await expect(page.getByText('3 vídeos', { exact: true })).toBeVisible();

    // Com fila pendente, encerrar diz o que falta.
    await page.getByRole('button', { name: `Ver campeonato ${SUPINO.titulo}` }).click();
    const detalhe = page.getByRole('dialog', { name: SUPINO.titulo });
    await expect(detalhe.getByRole('button', { name: 'Encerrar campeonato' })).toBeDisabled();
    await expect(detalhe.getByText('Faltam 3 vídeos para validar.')).toBeVisible();
    await expect(detalhe.getByText(/1 participante sem sexo no cadastro aparece só no geral\./)).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`detalhe-${largura}.png`) });
    await detalhe.getByRole('button', { name: 'Validar vídeos' }).click();

    const folha = page.getByRole('dialog', { name: /^Para validar/ });
    await expect(folha.getByText('Ana Exemplo · 1 de 3')).toBeVisible();
    await expect(folha.getByText('62,5 kg · 1 repetição')).toBeVisible();
    await expect(folha.getByText('Este aluno tem lesão ou dor ativa nos Cuidados de saúde.')).toBeVisible();
    await expect(folha.getByText('Vídeo cortado')).toBeVisible();
    await expect(folha.getByText(REGRAS)).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: test.info().outputPath(`fila-${largura}.png`) });
    // O endereço do vídeo só é pedido no toque.
    expect(api.pedidos.some((p) => p.caminho.endsWith('/link'))).toBe(false);
    await folha.getByRole('button', { name: 'Assistir vídeo' }).click();
    await expect.poll(() => api.pedidos.some((p) => p.caminho === '/comunidade/desafios/tentativas/t1/link')).toBe(true);

    await folha.getByRole('button', { name: 'Corrigir e validar' }).click();
    await expect(folha.getByRole('button', { name: 'Validar com a correção' })).toBeDisabled();
    await folha.getByLabel(/^Carga certa/).fill('0');
    await folha.getByRole('button', { name: 'Validar com a correção' }).click();
    await expect(folha.getByText('Informe a carga.')).toBeVisible();
    await folha.getByLabel(/^Carga certa/).fill('60');
    // O valor enviado continua à vista enquanto se corrige.
    await expect(folha.getByText('62,5 kg · 1 repetição')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`corrigir-${largura}.png`) });
    await folha.getByRole('button', { name: 'Validar com a correção' }).click();

    await expect(folha.getByText('Beto Exemplo · 1 de 2')).toBeVisible();
    await folha.getByRole('button', { name: 'Validar', exact: true }).click();

    await expect(folha.getByText('Caio Exemplo · 1 de 1')).toBeVisible();
    await folha.getByRole('button', { name: 'Recusar' }).click();
    await expect(folha.getByRole('radio', { name: 'Amplitude incompleta' })).toBeFocused();
    await expect(folha.getByRole('button', { name: 'Recusar vídeo' })).toBeDisabled();
    await folha.getByRole('radio', { name: 'Teve ajuda' }).click();
    await folha.getByLabel('Recado para o aluno (opcional)').fill('Mande outro sem ajuda.');
    await page.screenshot({ path: test.info().outputPath(`recusar-${largura}.png`) });
    await folha.getByRole('button', { name: 'Recusar vídeo' }).click();
    await expect(folha).toHaveCount(0);
    const corpo = (fim: string) => api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith(fim))?.corpo;
    expect(corpo('/t1/validar')).toEqual({ cargaKg: 60 });
    expect(corpo('/t2/validar')).toEqual({});
    expect(corpo('/t3/recusar')).toEqual({ motivo: 'TEVE_AJUDA', observacao: 'Mande outro sem ajuda.' });

    await expect(page.getByRole('button', { name: 'Validar vídeos' })).toHaveCount(0);
    await page.getByRole('button', { name: `Encerrar: ${SUPINO.titulo}` }).click();
    await page.getByRole('alertdialog', { name: 'Encerrar o campeonato?' }).getByRole('button', { name: 'Encerrar campeonato' }).click();
    await page.getByRole('button', { name: `Ver campeonato ${SUPINO.titulo}` }).click();
    await expect(detalhe.getByText('Resultado', { exact: true })).toBeVisible();
    await expect(detalhe.getByLabel('2º lugar, Ana Exemplo, 60 kg · 1 repetição')).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`resultado-${largura}.png`) });
    await detalhe.getByRole('radio', { name: 'Feminino' }).click();
    await expect(detalhe.getByLabel('1º lugar, Ana Exemplo, 60 kg · 1 repetição')).toBeVisible();
    await expect(detalhe.getByLabel(/Beto Exemplo/)).toHaveCount(0);
  });
}

test('outra pessoa decidiu antes: aviso, a decisão fica e a fila segue; falha comum não tira o vídeo da frente', async ({ page }) => {
  let vez = 0;
  let fila = FILA;
  await montar(page, {
    'GET /comunidade/desafios/tentativas': (_p, route) => json(route, { total: fila.length, itens: fila }),
    'POST /comunidade/desafios/tentativas/{id}/validar': (_p, route) => {
      vez += 1;
      if (vez === 1) return json(route, { codigo: 'ERRO_INTERNO', message: 'Não foi possível concluir agora.' }, 500);
      fila = FILA.slice(1);
      return json(route, { codigo: 'TENTATIVA_JA_DECIDIDA', message: 'Esta tentativa já foi decidida.' }, 409);
    },
  });
  await page.goto('/treinador/comunidade?aba=desafios&validar=1');
  const folha = page.getByRole('dialog', { name: /^Para validar/ });
  await folha.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(folha.getByRole('alert')).toBeVisible();
  await expect(folha.getByText('Ana Exemplo · 1 de 3')).toBeVisible();
  await folha.getByRole('button', { name: 'Validar', exact: true }).click();
  await expect(page.getByText(/Outra pessoa da equipe já decidiu este vídeo/)).toBeVisible();
  await expect(folha.getByText('Beto Exemplo · 1 de 2')).toBeVisible();
  // Fechada, a fila não reabre sozinha pelo endereço.
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
});

test('o Início leva direto à fila; sem a permissão, nada aparece nem é pedido', async ({ page, context }) => {
  const painel = { 'GET /painel': { corpo: { atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, alunosAtivos: 3, alunosInativos: 0 } } };
  await montar(page, painel);
  await page.goto('/treinador');
  await expect(page.getByText('3 vídeos de campeonato esperam validação.')).toBeVisible();
  await expect(page.getByLabel('Vídeos de campeonato para validar: 3')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('inicio-1280.png') });
  await page.getByRole('button', { name: 'Validar vídeos' }).click();
  await expect(page.getByRole('dialog', { name: /^Para validar/ })).toBeVisible();

  const outra = await context.newPage();
  const api = await simularApi(outra, { ...(await sessao(outra, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER'] })), ...painel,
    'GET /comunidade/pods': { corpo: [] }, 'GET /comunidade/desafios': { corpo: [SUPINO] } });
  await outra.goto('/treinador/comunidade?aba=desafios');
  await outra.getByRole('button', { name: `Ver campeonato ${SUPINO.titulo}` }).click();
  await expect(outra.getByRole('dialog', { name: SUPINO.titulo }).getByRole('button', { name: /Encerrar|Cancelar campeonato|Validar/ })).toHaveCount(0);
  expect(api.pedidos.some((p) => p.caminho.endsWith('/tentativas'))).toBe(false);
});

test('a lista e a fila cabem de 360 a 3440 px, no claro e no escuro', async ({ page }) => {
  await montar(page, {}, { lista: [SUPINO, { ...SUPINO, id: 'c2', titulo: 'Constância de verão com um nome comprido para testar a quebra', tipo: 'CONSTANCIA', marca: undefined, situacao: 'EM_ANDAMENTO',
    paraValidar: undefined, semSexo: undefined, placar: [{ posicao: 1, nome: 'Ana Exemplo', treinos: 9, voce: false }] }] });
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    await page.goto('/treinador/comunidade?aba=desafios');
    await page.evaluate(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
    await page.reload();
    await expect(page.getByText(SUPINO.titulo)).toBeVisible();
    for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
      await page.setViewportSize({ width: largura, height: ALTURA(largura) });
      await semRolagemLateral(page);
      if ([390, 1280, 3440].includes(largura)) await page.screenshot({ path: test.info().outputPath(`lista-${tema}-${largura}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByRole('button', { name: 'Validar vídeos' }).first().click();
    await expect(page.getByRole('dialog', { name: /^Para validar/ })).toBeVisible();
    for (const largura of [360, 430, 1280, 2560]) {
      await page.setViewportSize({ width: largura, height: ALTURA(largura) });
      await semRolagemLateral(page);
    }
    await page.screenshot({ path: test.info().outputPath(`fila-${tema}-2560.png`) });
  }
});

test('erro ao carregar a lista oferece tentar de novo', async ({ page }) => {
  let falha = true;
  await montar(page, { 'GET /comunidade/desafios': (_p, route) => (falha ? json(route, { message: 'Falhou.' }, 500) : json(route, [SUPINO])) });
  await page.goto('/treinador/comunidade?aba=desafios');
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  falha = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText(SUPINO.titulo)).toBeVisible();
});
