import { expect, test, type Page } from '@playwright/test';

import type { SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';

/**
 * Capturas do botão principal da divisão (rodada 2 do APK, 01/12): sem começar ("Começar treino"), em andamento
 * ("Continuar: …") e concluída hoje ("Ver resumo" principal e "Treinar de novo" secundário), na tela do dia em 360 e 390 e
 * no treino da divisão da web larga (1366), escuro e claro. Só roda com `CAPTURAS_PASTA=<pasta>`; grava
 * `divisao-<estado>-<largura>-<tema>.png`. Dados fictícios; relógio fixo em 19/10/2026 (segunda).
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const VERSAO = 't0000000-0000-4000-8000-000000000002';
const HOJE = '2026-10-19';
const TEMAS = ['ESCURO', 'CLARO'] as const;
const TAMANHOS = [{ largura: 360, altura: 780 }, { largura: 390, altura: 844 }, { largura: 1366, altura: 768 }] as const;
const ESTADOS = ['sem-comecar', 'andamento', 'concluida'] as const;

const concluida: SessaoConcluidaDoServidor = {
  id: 'c0000000-0000-4000-8000-0000000000sx', planoVersaoId: VERSAO, sessaoUid: 'sx', data: HOJE, concluida: true, resultado: 'PARCIAL',
  duracaoSegundos: 45 * 60, comentario: null,
};

async function abrir(page: Page, tema: typeof TEMAS[number], largura: number, altura: number, concluidas: SessaoConcluidaDoServidor[]) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.clock.setFixedTime(new Date(`${HOJE}T12:00:00-03:00`));
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, { tema, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA', tamanhoTexto: 'PADRAO' }] as const);
  const aceitar = (p: { corpo: unknown }, route: Parameters<typeof json>[0]) => {
    const lote = (p.corpo as { registros: { id: string }[] }).registros;
    return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  };
  return simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Segunda - Costas', 1, 3), sessaoFalsa('sy', 'Quarta - Pernas', 3, 3)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': aceitar,
    'POST /aluno/sessoes-concluidas': aceitar,
    'POST /aluno/notas-de-exercicio': aceitar,
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: concluidas.length, sessoes: concluidas } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/atualizacoes': { corpo: [] },
  });
}

for (const tema of TEMAS) for (const { largura, altura } of TAMANHOS) for (const estado of ESTADOS) {
  test(`divisão ${estado}, ${largura} ${tema.toLowerCase()}`, async ({ page }) => {
    await abrir(page, tema, largura, altura, estado === 'concluida' ? [concluida] : []);
    // Celular: a tela do dia; web larga: o treino da divisão na aba Treino.
    const endereco = largura < 1000 ? `/aluno/sessao/sx?data=${HOJE}` : '/aluno/treino?divisao=sx';
    await page.goto(endereco);
    if (estado === 'andamento') {
      await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
      await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1/);
      await fazerSerie(page, 1, '40', '8');
      await page.goto(endereco);
      await expect(page.getByRole('button', { name: /^Continuar: / }).first()).toBeVisible();
    } else if (estado === 'concluida') {
      await expect(page.getByRole('button', { name: 'Treinar de novo', exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('button', { name: 'Começar treino', exact: true })).toBeVisible();
    }
    await page.waitForTimeout(400); // entrada dos cartões e do selo termina antes da foto
    await page.screenshot({ path: `${PASTA}/divisao-${estado}-${largura}-${tema === 'ESCURO' ? 'escuro' : 'claro'}.png` });
  });
}
