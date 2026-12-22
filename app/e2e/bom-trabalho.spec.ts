import { readFileSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, RecordesDoPacote, RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa, fazerSerie } from './aluno';
import { CLARO, PALETA_DE_DESTAQUE } from '../src/tema/tokens';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * "Bom trabalho!" e cartão para compartilhar (frente Engajamento, passo 0.4). Exercício fictício da biblioteca ("x1")
 * com três WS; relógio em segunda, 19/10/2026, 12:00. O servidor já tem 11 treinos concluídos (um deles em 05/10) e o
 * pacote diz que o melhor de antes é 60 kg × 10.
 */
const VERSAO = 't0000000-0000-4000-8000-000000000002';
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const CONCLUIDO = '/aluno/sessao/sx/concluido?data=2026-10-19';
const RECORDES: RecordesDoPacote = {
  ate: '2026-10-19',
  exercicios: { x1: { maiorCarga: 60, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }] } },
};

async function abrir(page: Page, ligada = true) {
  await fixarHoje(page);
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste' };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const api = await simularApi(page, {
    ...base,
    ...(ligada ? await sessao(page, ALUNO, { retornoHabilitado: true }) : {}),
    'GET /aluno/painel': { corpo: { ...painel, marca: { ...painel.marca, corPrimaria: '#C62828' }, ...(ligada ? { recordes: RECORDES } : {}) } },
    // "Última vez" das notas dos exercícios (D5): nenhuma nos testes que não conferem isso.
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...(ligada
      ? {
          'GET /aluno/sessoes-concluidas': {
            corpo: {
              totalConcluidos: 11,
              sessoes: [{ planoVersaoId: VERSAO, sessaoUid: 'sa', data: '2026-10-05', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3000, comentario: null }],
            } satisfies SessoesConcluidasResponse,
          },
          'POST /aluno/sessoes-concluidas': (p, route) => {
            const lote = (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros;
            conclusoes.push(...lote);
            return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
          },
        }
      : {}),
    // A Comunidade, para onde o "Publicar na comunidade" leva (C11): chave ligada, mural vazio.
    'GET /aluno/comunidade/configuracao': { corpo: { alunosPublicam: true, podeAnexarFoto: false } },
    // Sem foto liberada, o envio do cartão (item 7, 01/12) dá o 403 do servidor e a folha abre só com o texto.
    'POST /aluno/comunidade/mural/fotos': erroApi(403, 'Sem permissão para anexar fotos.', 'FOTO_NAO_PERMITIDA'),
    'GET /aluno/comunidade/mural': { corpo: { content: [], totalElements: 0 } },
    'GET /aluno/comunidade/aulas': { corpo: [] },
    'GET /aluno/comunidade/conquistas': { corpo: [] },
    'GET /aluno/comunidade/ranking': { corpo: { posicao: 1, treinosConcluidos: 12, pontuacao: 0, participantes: 1, nivel: 2, xp: 120, xpNoNivel: 20, faltam: 80 } },
  });
  return { ...api, conclusoes };
}

const peso = (page: Page, n: number) => page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true });
const reps = (page: Page, n: number) => page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
const marcar = (page: Page, n: number) => fazerSerie(page, n);
/** F3 (30/11): o "Concluir treino" abre a tela cheia "Salvar treino"; o botão de salvar fica no topo dela. */
const salvarTreino = (page: Page) => page.getByRole('button', { name: 'Salvar treino', exact: true });
const cartao = (page: Page) => page.getByRole('img', { name: /^Cartão do treino/ });

/**
 * Abre a tela do exercício já assentada. Na web larga ela troca para duas colunas depois de medir a própria largura e os
 * campos são montados de novo: o que o teste digitasse antes disso caía no campo descartado (a carga sumia e o ✓ usava a
 * sugestão).
 */
async function abrirExercicio(page: Page) {
  await page.goto(EXERCICIO);
  if (page.viewportSize()!.width >= 1280) await expect(page.getByRole('complementary', { name: 'Sobre o exercício' })).toBeVisible();
}

for (const largura of [390, 1280]) {
  test(`concluir abre o "Bom trabalho!" com número, resumo, recorde e o cartão para baixar (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO' })), ALUNO.id);
    const api = await abrir(page);
    await abrirExercicio(page);

    await peso(page, 1).fill('62,5');
    await reps(page, 1).fill('10');
    await marcar(page, 1);
    await page.getByRole('button', { name: 'Fechar aviso de recorde' }).click();
    await peso(page, 2).fill('50');
    await reps(page, 2).fill('8');
    await marcar(page, 2);
    // Sem "Começar treino" a duração é a estimada entre a primeira e a última série marcada (18/12).
    await page.clock.setFixedTime(new Date('2026-10-19T12:45:00-03:00'));
    await peso(page, 3).fill('50');
    await reps(page, 3).fill('8');
    await marcar(page, 3);
    await page.getByRole('button', { name: 'Revisar e concluir treino', exact: true }).last().click();
    await salvarTreino(page).click();

    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/concluido\?data=2026-10-19$/);
    // A comemoração ("Mandou bem!") foi refeita em 30/11 (D10); o detalhe dela está em `aluno-comemoracao-e-cartao.spec.ts`.
    await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
    await expect(page.getByText('Esse é o seu 12º treino', { exact: true })).toBeVisible();
    // Um selo só (21/12): as três séries feitas = "Treino completo", sem o "Fiz tudo" ao lado.
    await expect(page.getByText('Treino completo', { exact: true })).toBeVisible();
    await expect(page.getByText('Fiz tudo', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Duração: 45 min', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Volume: 1.425 kg', { exact: true })).toBeVisible();
    await expect(page.getByText('1 recorde: Supino de teste 62,5 kg × 10', { exact: true })).toBeVisible();
    // Recorde em violeta (medalha); conclusão segue verde (`cores-de-destaque.md`, D6).
    const medalha = page.getByText('1 recorde: Supino de teste 62,5 kg × 10', { exact: true }).locator('xpath=..').locator('svg');
    expect((await medalha.getAttribute('stroke'))?.toLowerCase()).toBe(PALETA_DE_DESTAQUE.claro.violeta.toLowerCase());
    const verde = `rgb(${[1, 3, 5].map((i) => parseInt(CLARO.sucesso.slice(i, i + 2), 16)).join(', ')})`;
    // Asserção que espera (o selo pode ser redesenhado logo depois de aparecer; o `evaluate` lia o nó velho, cor "").
    await expect(page.getByText('Treino completo', { exact: true }).first()).toHaveCSS('color', verde);

    // Cartão: número, treino, duração, volume (sempre, D10) e séries.
    await expect(cartao(page)).toHaveAttribute('aria-label',
      'Cartão do treino, layout Clássico, fundo Cor da marca, Stories 9:16: 12º treino, Segunda · Treino curto · 19/10. Duração 45 minutos, volume 1.425 kg, 3 séries. Equipe Teste.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const baixando = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar imagem' }).click();
    const arquivo = await baixando;
    expect(arquivo.suggestedFilename()).toBe('treino-2026-10-19-stories.png');
    const bytes = readFileSync((await arquivo.path())!);
    // PNG de verdade (assinatura) e 1080 × 1920 (cabeçalho IHDR).
    expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(bytes.readUInt32BE(16)).toBe(1080);
    expect(bytes.readUInt32BE(20)).toBe(1920);

    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.naoTratadas).toEqual([]);

    // C11: a comunidade precisa de internet; sem rede o botão fica desabilitado com o motivo; com rede abre a publicação
    // RESULTADO com o texto pronto (nome do treino e resultado, nunca carga), editável, e tira os parâmetros do endereço.
    const publicar = page.getByRole('button', { name: 'Publicar na comunidade' });
    await page.context().setOffline(true);
    await expect(publicar).toBeDisabled();
    await expect(page.getByText('Sem conexão: a comunidade precisa de internet.')).toBeVisible();
    await page.context().setOffline(false);
    await page.evaluate(() => (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change')));
    await expect(publicar).toBeEnabled();
    await publicar.click();
    const nova = page.getByRole('dialog', { name: 'Nova publicação' });
    await expect(nova.getByRole('radio', { name: 'Resultado', exact: true })).toBeChecked();
    const texto = nova.getByRole('textbox', { name: 'Texto', exact: true });
    await expect(texto).toHaveValue(/^Treino concluído: Treino curto/);
    expect(await texto.inputValue()).not.toMatch(/kg|lb/);
    await expect(page).toHaveURL(/\/aluno\/comunidade/);
    await expect(page).not.toHaveURL(/publicar=/);
    // Nunca publica sozinho.
    expect(api.pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/aluno/comunidade/mural')).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('"Ver resumo" no treino concluído leva de volta ao "Bom trabalho!"', async ({ page }) => {
  const api = await abrir(page);
  // D1 (21/12): concluir pede pelo menos uma série marcada; antes este teste concluía pela lista sem marcar nenhuma.
  await abrirExercicio(page);
  await peso(page, 1).fill('62,5');
  await reps(page, 1).fill('10');
  await marcar(page, 1);
  await page.getByRole('button', { name: 'Fechar aviso de recorde' }).click();
  // A série marca o início (12:00): uma hora depois, os 40 min cabem antes de "agora".
  await page.clock.setFixedTime(new Date('2026-10-19T13:00:00-03:00'));
  await page.goto(LISTA);
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).first().click();
  await page.getByRole('textbox', { name: 'Duração', exact: true }).fill('40');
  await salvarTreino(page).click();
  await expect(page).toHaveURL(/\/concluido\?data=2026-10-19$/);
  // Uma de três séries: o selo único diz quantas, sem o "Treino concluído" ao lado.
  await expect(page.getByText('Fiz em parte · 1 de 3 séries', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Volume: 625 kg', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
  await page.getByRole('button', { name: 'Ver o resumo do treino' }).first().click();
  await expect(page).toHaveURL(/\/concluido\?data=2026-10-19$/);
  await expect(page.getByText('Fiz em parte · 1 de 3 séries', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Duração: 40 min', { exact: true })).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('sem treino concluído (ou com a chave desligada) a tela só manda de volta', async ({ page }) => {
  await abrir(page, false);
  await page.goto(CONCLUIDO);
  await expect(page.getByText('Este treino não está concluído. Volte à lista do dia para concluir.')).toBeVisible();
  await expect(cartao(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Voltar à lista do dia' }).click();
  await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
});
