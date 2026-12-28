import fs from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { Emblema, PaginaDoExtrato, Ranking, ResumoDaGamificacao } from '../src/api/gamificacaoTipos';
import type { AlunoDetalhe, PainelAluno, RegistroSessaoConcluidaEnvio } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAluno, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, PATENTE_BRONZE, PERMISSOES_TREINADOR, RESUMO_SEM_TREINO, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Gamificação (G5 a G9): cartão do Início, tela Conquistas (emblemas, extrato, ranking), a comemoração no "Mandou bem!", o
 * cartão da ficha e as chaves nas Configurações. Só dados fictícios. Capturas com `E2E_CAPTURAS`.
 */
const BASE = process.env.E2E_CAPTURAS;
type Tema = 'CLARO' | 'AREIA' | 'ESCURO';

const RESUMO: ResumoDaGamificacao = {
  ...RESUMO_SEM_TREINO, rankingAtivo: true, xp: 465, patente: PATENTE_BRONZE,
  seguinte: { codigo: 'BRONZE', nome: 'Bronze', divisao: 1, inicio: 580, proximo: 750 },
  sequencia: { atual: 6, maior: 9, folgas: 1 }, participaDoRanking: false, podeParticipar: true,
};

const emblema = (e: Partial<Emblema> & Pick<Emblema, 'tipo' | 'titulo' | 'familia'>): Emblema =>
  ({ grau: 1, raridade: 'COMUM', descricao: 'Critério fictício.', xp: 15, conquistadoEm: null, atual: 0, alvo: 1, ...e });

const EMBLEMAS: Emblema[] = [
  emblema({ tipo: 'TREINOS_1', titulo: 'Primeira de muitas', familia: 'PRESENCA', descricao: 'Concluir o primeiro treino.', conquistadoEm: '2026-10-19T12:00:00-03:00', atual: 1 }),
  emblema({ tipo: 'TREINOS_10', titulo: 'Dez treinos', familia: 'PRESENCA', grau: 2, descricao: 'Treinar em 10 dias.', atual: 8, alvo: 10 }),
  emblema({ tipo: 'SEQUENCIA_8', titulo: 'Dois meses sem falhar', familia: 'SEQUENCIA', grau: 3, raridade: 'RARO', xp: 40, descricao: '8 semanas seguidas.', atual: 6, alvo: 8 }),
  emblema({ tipo: 'RECORDE_1', titulo: 'Peso novo', familia: 'RECORDE', descricao: 'Bater o primeiro recorde.', conquistadoEm: '2026-10-12T12:00:00-03:00', atual: 1 }),
  emblema({ tipo: 'CICLO_1', titulo: 'Missão cumprida', familia: 'CICLO', raridade: 'EPICO', xp: 80, descricao: 'Fechar um ciclo.', atual: 0 }),
  emblema({ tipo: 'SECRETO_ANO', titulo: '', familia: 'SECRETO', raridade: 'LENDARIO', descricao: '', xp: 0, alvo: 0 }),
];

const EXTRATO: PaginaDoExtrato = {
  temMais: false,
  itens: [
    { origem: 'TREINO', pontos: 10, data: '2026-10-19' },
    { origem: 'EMBLEMA', pontos: 15, data: '2026-10-19', emblema: 'Primeira de muitas' },
    { origem: 'RECORDE', pontos: 15, data: '2026-10-12' },
    { origem: 'SEMANA', pontos: 20, data: '2026-10-11' },
  ],
};

const RANKING: Ranking = {
  periodo: 'MES', mes: '2026-10', ativo: true, participa: true, podeParticipar: true,
  primeiros: [
    { posicao: 1, nome: 'Pessoa Um', xp: 210, ehVoce: false },
    { posicao: 2, nome: ALUNO.nome, xp: 165, ehVoce: true },
    { posicao: 3, nome: 'Pessoa Três', xp: 90, ehVoce: false },
  ],
  voce: { posicao: 2, nome: ALUNO.nome, xp: 165, ehVoce: true },
};

async function preparar(page: Page, usuarioId: string, largura: number, tema: Tema) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* sem armazenamento */ }
  }, [usuarioId, tema] as const);
}

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  fs.mkdirSync(BASE, { recursive: true });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(BASE, `gamificacao-${nome}.png`), fullPage: true });
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function rotasDoAluno(page: Page, resumo: ResumoDaGamificacao = RESUMO): Promise<RespostasApi> {
  let participa = false;
  return {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/gamificacao': { corpo: resumo },
    'GET /aluno/gamificacao/emblemas': { corpo: EMBLEMAS },
    'GET /aluno/gamificacao/extrato': { corpo: EXTRATO },
    'GET /aluno/gamificacao/ranking': (_p, route) => json(route, participa ? RANKING : { ...RANKING, participa: false, primeiros: [], voce: null }),
    'PUT /aluno/gamificacao/ranking/participacao': (p, route) => {
      participa = (p.corpo as { participa: boolean }).participa;
      return json(route, {}, 204);
    },
  };
}

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'AREIA'], [1280, 'ESCURO']] as const) {
  test(`do Início à tela Conquistas: patente, emblemas, extrato e ranking (${largura} px, ${tema})`, async ({ page }) => {
    await fixarHoje(page);
    await preparar(page, ALUNO.id, largura, tema);
    const api = await simularApi(page, await rotasDoAluno(page));
    await page.goto('/aluno');
    await expect(page.getByRole('heading', { name: 'Sua patente', exact: true })).toBeVisible();
    await capturar(page, `inicio-${largura}-${tema.toLowerCase()}`);
    await page.getByRole('button', { name: 'Ver conquistas' }).click();

    await expect(page).toHaveURL(/\/aluno\/conquistas$/);
    await expect(page.getByText('Bronze II').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Falta pouco', exact: true })).toBeVisible();
    await expect(page.getByText('Dez treinos').first()).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `emblemas-${largura}-${tema.toLowerCase()}`);

    await page.getByRole('tab', { name: 'Extrato' }).click();
    await expect(page.getByRole('heading', { name: 'Extrato de XP', exact: true })).toBeVisible();
    await capturar(page, `extrato-${largura}-${tema.toLowerCase()}`);

    await page.getByRole('tab', { name: 'Ranking' }).click();
    await page.getByRole('button', { name: 'Participar do ranking' }).click();
    await expect(page.getByText('Pessoa Um')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sair do ranking' })).toBeVisible();
    await semRolagemLateral(page);
    await capturar(page, `ranking-${largura}-${tema.toLowerCase()}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('gamificação desligada na consultoria: sem cartão no Início e a tela avisa', async ({ page }) => {
  await fixarHoje(page);
  await preparar(page, ALUNO.id, 390, 'CLARO');
  await simularApi(page, await rotasDoAluno(page, { ...RESUMO, ativa: false, rankingAtivo: false }));
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { name: /^Olá/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dias de treino' })).toBeVisible();
  await expect(page.getByText('Sua patente')).toHaveCount(0);
  await page.goto('/aluno/conquistas');
  await expect(page.getByText('Sua consultoria não está usando as conquistas.')).toBeVisible();
});

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`"Mandou bem!" mostra o XP e o emblema novo (${largura} px, ${tema})`, async ({ page }) => {
    await fixarHoje(page);
    await preparar(page, ALUNO.id, largura, tema);
    const treinos = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
    const base = await sessaoDeAlunoComTreino(page, treinos);
    const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
    let vistas = 0;
    const api = await simularApi(page, {
      ...base,
      ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
      'GET /aluno/painel': { corpo: painel },
      'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
      'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
      'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
      'POST /aluno/execucoes/lote': (p, route) => json(route, { resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
      'POST /aluno/sessoes-concluidas': (p, route) => json(route, { resultados: (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) }),
      'GET /aluno/gamificacao': { corpo: RESUMO },
      'GET /aluno/gamificacao/novidades': { corpo: { emblemas: [EMBLEMAS[0]], xpDeHoje: EXTRATO.itens.slice(0, 2), conquistasAtualizadas: false } },
      'POST /aluno/gamificacao/novidades/vistas': (_p, route) => { vistas += 1; return json(route, {}, 204); },
    });
    await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
    if (largura >= 1280) await expect(page.getByRole('complementary', { name: 'Sobre o exercício' })).toBeVisible();
    for (const n of [1, 2, 3]) {
      await page.getByRole('textbox', { name: `Carga da série ${n}, em quilos`, exact: true }).fill('40');
      await page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true }).fill('8');
      await fazerSerie(page, n);
    }
    await page.getByRole('button', { name: 'Revisar e concluir treino', exact: true }).last().click();
    await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Conquistas', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Primeira de muitas').first()).toBeVisible();
    await expect.poll(() => vistas).toBeGreaterThan(0);
    await semRolagemLateral(page);
    await capturar(page, `mandou-bem-${largura}-${tema.toLowerCase()}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

const FICHA: AlunoDetalhe = {
  id: ALUNO.id, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`ficha do aluno e Configurações do treinador (${largura} px, ${tema})`, async ({ page }) => {
    await preparar(page, TREINADOR.id, largura, tema);
    let gravado: unknown = null;
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'COMUNIDADE_MODERAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO.id}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO.id}/pastas`]: { corpo: [] },
      [`GET /alunos/${ALUNO.id}/gamificacao`]: { corpo: { resumo: RESUMO, emblemas: EMBLEMAS } },
      'PUT /consultoria/gamificacao': (p, route) => { gravado = p.corpo; return json(route, p.corpo); },
    });
    await page.goto(`/treinador/alunos/${ALUNO.id}`);
    const titulo = page.getByRole('heading', { name: 'Conquistas', exact: true });
    await titulo.scrollIntoViewIfNeeded();
    await expect(page.getByText('Bronze II').first()).toBeVisible();
    await semRolagemLateral(page);
    await titulo.scrollIntoViewIfNeeded();
    await capturar(page, `ficha-${largura}-${tema.toLowerCase()}`);

    await page.goto('/treinador/configuracoes/gamificacao');
    await page.getByRole('checkbox', { name: /ranking/i }).click();
    await expect.poll(() => gravado).toEqual({ gamificacaoAtiva: true, rankingAtivo: false });
    await capturar(page, `configuracoes-${largura}-${tema.toLowerCase()}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}
