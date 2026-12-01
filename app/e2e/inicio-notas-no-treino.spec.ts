import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AvisoDeNotaNoTreino, AvisosDeNotaNoTreino } from '../src/api/avisosDeNota';
import type { AlunoDetalhe, PainelTreinador, TrocasPendentes } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type Resposta } from './api-falsa';

/**
 * Cartão "Notas no treino" do Início do treinador (D7, regra `NOTA_NO_TREINO`; `treinador/painel/CartaoNotasNoTreino`):
 * com a chave das regras de atenção ligada e avisos, fica abaixo do Próximo passo, agrupado por aluno ("Ana · 2 notas") ou
 * com a frase da nota única, nunca com o texto da nota; a linha abre a ficha na aba Acompanhamento. Sem avisos some, erro
 * mostra "Tentar de novo" e a chave desligada nem consulta. Dados fictícios; relógio em segunda, 19/10/2026.
 * `E2E_CAPTURAS` grava as capturas com o prefixo `inicio-notas-`.
 */
const ANA_ID = 'a0000000-0000-4000-8000-000000000002';
const BRUNO_ID = 'a0000000-0000-4000-8000-000000000003';
/** Texto de nota que a API nunca manda; vai no corpo falso só para provar que o cartão não o mostra. */
const TEXTO_SECRETO = 'Senti uma fisgada no joelho esquerdo';

const aviso = (id: string, alunoId: string, alunoNome: string, exercicioNome: string | null, data: string, criadoEm: string) =>
  ({ id, alunoId, alunoNome, exercicioNome, data, criadoEm, vistoEm: null, texto: TEXTO_SECRETO }) as AvisoDeNotaNoTreino;

const AVISOS: AvisosDeNotaNoTreino = {
  avisos: [
    aviso('n1', ANA_ID, 'Ana', 'Agachamento livre', '2026-10-18', '2026-10-18T20:00:00Z'),
    aviso('n2', ANA_ID, 'Ana', 'Supino reto', '2026-10-16', '2026-10-16T20:00:00Z'),
    aviso('n3', BRUNO_ID, 'Bruno', 'Remada curva', '2026-10-15', '2026-10-15T20:00:00Z'),
  ],
};

const PAINEL: PainelTreinador = {
  atualizacoesParaRevisar: 0, atualizacoesAtrasadas: 0, atualizacoesAvisaramAtraso: 0, atualizacoesProximas: 0, alunosAtivos: 2,
  alunosSemRegistro: [], ultimasExecucoes: [], planosTerminando: [],
  pastasARenovar: 0, pastasParaRenovar: [], alunosSemPastaComPeriodo: 0, alunosSemRegistroTotal: 0, alunosSemAcesso: 0, alunosInativos: 0,
  sessoesConcluidas7Dias: 3,
};

// Uma troca pendente dá o Próximo passo, para conferir que o cartão fica abaixo dele.
const TROCAS: TrocasPendentes = {
  de: '2026-10-13', ate: '2026-10-19', total: 1,
  trocas: [{
    alunoId: ANA_ID, alunoNome: 'Ana', troca: {
      data: '2026-10-18', planoVersaoId: 'v0000000-0000-4000-8000-000000000001', sessaoUid: 'sa', sessao: 'Treino A', exercicioUid: 'ex-supino',
      principal: { exercicioId: 'e0000000-0000-4000-8000-000000000001', nome: 'Supino reto' },
      alternativa: { exercicioId: 'e0000000-0000-4000-8000-000000000002', nome: 'Supino com halteres' }, series: 3, vistoEm: null,
    },
  }],
};

const FICHA: AlunoDetalhe = {
  id: ANA_ID, nome: 'Ana', email: ALUNO.email, telefone: null, objetivo: null, cpf: null,
  endereco: null, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null,
  anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false, sexo: null,
};

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(pasta, `inicio-notas-${nome}.png`), fullPage: true });
}

async function preparar(page: Page, o: { largura?: number; escuro?: boolean; chave?: boolean; avisos?: Resposta } = {}) {
  const largura = o.largura ?? 1280;
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  await fixarHoje(page);
  if (o.escuro) await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  const buscas: string[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER'], regrasAtencaoHabilitada: o.chave ?? true })),
    'GET /painel': { corpo: PAINEL },
    'GET /recordes/semana': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
    'GET /trocas-de-exercicio/pendentes': { corpo: TROCAS },
    'GET /notas-de-exercicio/avisos': (p, route) => {
      buscas.push(p.busca.toString());
      const r = o.avisos ?? { corpo: AVISOS };
      return typeof r === 'function' ? r(p, route) : json(route, r.corpo, r.status ?? 200);
    },
    [`GET /alunos/${ANA_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ANA_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ANA_ID}/pesos`]: { corpo: [] },
    [`GET /alunos/${ANA_ID}/execucoes`]: { corpo: [] },
    [`GET /alunos/${ANA_ID}/agua`]: { corpo: [] },
    [`GET /alunos/${ANA_ID}/sessoes-concluidas`]: { corpo: { totalConcluidos: 0, sessoes: [] } },
    [`GET /alunos/${ANA_ID}/recordes/semana`]: { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, series: [] } },
  });
  return { ...api, buscas };
}

const tituloDoCartao = (page: Page) => page.getByText('Notas no treino', { exact: true });
const linhaDaAna = (page: Page) => page.getByRole('link', { name: /^Ana · 2 notas, Agachamento livre, Supino reto, última ontem\. Abrir a ficha$/ });

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`com avisos: agrupado por aluno, sem o texto da nota, abaixo do Próximo passo (${largura}px, ${tema})`, async ({ page }) => {
      const api = await preparar(page, { largura, escuro });
      await page.goto('/treinador');

      await expect(tituloDoCartao(page)).toBeVisible();
      await expect(page.getByText('3 notas de 2 alunos nos últimos 14 dias. · Só os meus alunos', { exact: true })).toBeVisible();
      await expect(linhaDaAna(page)).toBeVisible();
      await expect(page.getByText('Ana · 2 notas', { exact: true })).toBeVisible();
      await expect(page.getByText('Agachamento livre, Supino reto', { exact: true })).toBeVisible();
      await expect(page.getByText('Bruno escreveu uma nota em Remada curva', { exact: true })).toBeVisible();
      await expect(page.getByText(TEXTO_SECRETO)).toHaveCount(0);
      // Treinador sem acesso total: só os alunos dele.
      expect(api.buscas).toEqual(['meus=true']);

      // Logo abaixo do Próximo passo, antes dos blocos.
      const passo = page.getByText('1 troca de exercício para ver nos últimos 7 dias.');
      await expect(passo).toBeVisible();
      const yPasso = (await passo.boundingBox())!.y;
      const yCartao = (await tituloDoCartao(page).boundingBox())!.y;
      expect(yCartao).toBeGreaterThan(yPasso);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await tituloDoCartao(page).scrollIntoViewIfNeeded();
      await capturar(page, `${largura}-${tema}`);

      await expect(linhaDaAna(page)).toHaveAttribute('href', `/treinador/alunos/${ANA_ID}?aba=acompanhamento`);
      await linhaDaAna(page).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/alunos/${ANA_ID}\\?aba=acompanhamento$`));
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('sem avisos o cartão não aparece', async ({ page }) => {
  const api = await preparar(page, { avisos: { corpo: { avisos: [] } } });
  await page.goto('/treinador');
  await expect(page.getByText('1 troca de exercício para ver nos últimos 7 dias.')).toBeVisible();
  await expect.poll(() => api.buscas.length).toBeGreaterThan(0);
  await expect(tituloDoCartao(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

test('erro da rota: mensagem com "Tentar de novo", que busca outra vez', async ({ page }) => {
  let vezes = 0;
  const api = await preparar(page, {
    largura: 390,
    avisos: (_p, route) => (++vezes === 1
      ? json(route, erroApi(500, 'Erro interno.', 'ERRO_INTERNO').corpo, 500)
      : json(route, AVISOS)),
  });
  await page.goto('/treinador');
  await expect(tituloDoCartao(page)).toBeVisible();
  await expect(page.getByText('As notas no treino não carregaram.', { exact: true })).toBeVisible();
  await expect(page.getByText(/notas de 2 alunos/)).toHaveCount(0);
  await tituloDoCartao(page).scrollIntoViewIfNeeded();
  await capturar(page, 'erro-390-claro');
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(linhaDaAna(page)).toBeVisible();
  await expect(page.getByText('As notas no treino não carregaram.', { exact: true })).toHaveCount(0);
  expect(vezes).toBe(2);
  expect(api.errosDaPagina).toEqual([]);
});

test('chave das regras de atenção desligada: sem cartão e sem consulta', async ({ page }) => {
  const api = await preparar(page, { chave: false });
  await page.goto('/treinador');
  await expect(page.getByText('1 troca de exercício para ver nos últimos 7 dias.')).toBeVisible();
  await expect(tituloDoCartao(page)).toHaveCount(0);
  expect(api.buscas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});
