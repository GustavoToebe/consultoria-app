import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, VersaoDetalhe } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { ALUNO, simularApi } from './api-falsa';

/**
 * Capturas da dose na Suplementação e na "Medicação e ergogênicos" da dieta do aluno (rodada 2 do APK, 01/12): doses
 * curtas e longas (com o detalhe entre parênteses e uma frase sem parênteses) e nomes longos, em 360 e 390 px, escuro e
 * claro. Só roda com `CAPTURAS_PASTA=<pasta>`; grava `dose-<cartao>-<largura>-<tema>.png`. Só dados fictícios. Os
 * seletores não dependem do rótulo da dose, para a mesma spec servir ao antes e ao depois.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [],
  refeicoes: [{ uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, opcoes: [{ uid: 'a', rotulo: 'A', itens: [] }] }],
  ergogenicos: [
    { uid: 'e1', nome: 'Medicação fictícia A', principioAtivo: '', concentracao: '', dose: '1 comprimido em jejum, meia hora antes do café da manhã', horario: 'Ao acordar', observacao: 'Com água', prescricao: '' },
    { uid: 'e2', nome: 'Cloreto de magnésio quelato fictício de liberação prolongada', principioAtivo: '', concentracao: '', dose: '300mg', horario: 'Ao acordar', observacao: '', prescricao: '' },
    { uid: 'e3', nome: 'Item fictício B', principioAtivo: '', concentracao: '', dose: '', horario: '', observacao: '', prescricao: '' },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Vitamina D3 fictícia', dose: '10.000 ui (2 caps de 5.000 ui)', horario: '08:00', observacao: '', link: 'https://exemplo.com/d3', cupom: 'CUPOM10' },
    { uid: 's2', nome: 'Cloreto de magnésio', dose: '1 g (2 caps de 500 mg)', horario: '08:00', observacao: 'Depois do café', link: null },
    { uid: 's3', nome: 'Creatina fictícia', dose: '5 g', horario: '08:00', observacao: '', link: null },
    { uid: 's4', nome: 'Ômega 3 concentrado de óleo de peixe de alta pureza fictício', dose: '1 cap', horario: '22:00', observacao: '', link: null },
  ],
};

const versao: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-0000000003a1', planoId: 'p0000000-0000-4000-8000-0000000003a2', numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-11-01', fim: '2026-11-30', publicadoEm: '2026-11-01T12:00:00Z', conteudo: CONTEUDO,
};

const cartao = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });

for (const tema of ['ESCURO', 'CLARO'] as const) for (const largura of [360, 390]) {
  test(`dose dos complementos, ${largura} ${tema.toLowerCase()}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
    await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': { corpo: { dieta: versao } },
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    for (const [titulo, nome] of [['Suplementação', 'suplementacao'], ['Medicação e ergogênicos', 'medicacao']] as const) {
      const c = cartao(page, titulo);
      await expect(c).toBeVisible();
      await c.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await c.screenshot({ path: `${PASTA}/dose-${nome}-${largura}-${tema.toLowerCase()}.png` });
    }
  });
}
