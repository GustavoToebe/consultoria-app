import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoDieta, FatoresDoAlimento, Receita } from '../src/api/tipos';
import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Ver como o aluno" no modelo de uma refeição do Planejamento (pedido de 01/12, `docs/planos/editores-planejamento-01-12.md`):
 * o botão no cabeçalho (na faixa do título no PC, o olho na barra no celular) abre a Folha com a faixa da D4 e só a
 * refeição na aba Dieta do aluno (`planoDaRefeicao`): nada de Orientações, Observações nem Suplementação, mesmo que o
 * conteúdo gravado traga sobras; lista de compras e PDF desabilitados; só o GET dos fatores sai da tela. Com
 * `CAPTURAS_PASTA=<pasta>` as capturas vão para lá (`ver-como-aluno-refeicao-*`). Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const MODELO_ID = 'r0000000-0000-4000-8000-0000000001e1';
const TEXTO_DA_PREVIA = 'Prévia: é assim que o aluno vê. Nada é registrado aqui.';

const CONTEUDO: ConteudoDieta = {
  objetivo: 'Sobra fictícia', dataInicio: null, profissional: null, aguaLitros: 2, variacoes: [], ergogenicos: null,
  // Sobras de um conteúdo antigo: o aluno veria só a refeição.
  orientacoes: [{ titulo: 'Hidratação fictícia', texto: 'Beba água ao longo do dia.' }],
  observacoes: 'Evite frituras fictícias.',
  suplementacao: [{ uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: '', link: null, cupom: null }],
  refeicoes: [{
    uid: 'lanche', nome: 'Lanche fictício', horario: '16:00', observacao: null, modoDePreparo: null,
    opcoes: [{ uid: 'lanche-a', rotulo: 'A', itens: [
      { uid: 'iogurte', alimentoId: 'iogurte', nome: 'Iogurte fictício', quantidade: 170, unidade: 'g', kcal: 100, proteina: 6, carboidrato: 12, gordura: 3, manual: false },
      { uid: 'aveia', alimentoId: null, nome: 'Aveia fictícia', quantidade: 30, unidade: 'g', kcal: 110, proteina: 4, carboidrato: 18, gordura: 2, manual: true },
    ] }],
  }],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'REFEICAO', origem: 'CONSULTORIA', nome: 'Lanche da tarde fictício', descricao: null, conteudo: CONTEUDO, ordem: 0, pastaId: null, versao: 1 };
const FATORES: FatoresDoAlimento[] = [{ alimentoId: 'iogurte', fatorCorrecao: null, fatorCoccao: null, grupo: 'Leite e derivados' }];

/** Guarda, a partir de agora, todo pedido que não é GET (menos o `HEAD /` do NetInfo, que só confere a conexão). */
function gravarEscritas(page: Page) {
  const escritas: string[] = [];
  const pedidos: string[] = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    pedidos.push(`${r.method()} ${url.pathname}`);
    if (r.method() !== 'GET' && !(r.method() === 'HEAD' && url.pathname === '/')) escritas.push(`${r.method()} ${r.url()}`);
  });
  return { escritas, pedidos };
}

for (const largura of [1366, 390] as const) for (const tema of ['claro', 'escuro'] as const) {
  test(`modelo de refeição: "Ver como o aluno" mostra só a refeição e só GET (${largura}px, ${tema})`, async ({ page }, testInfo) => {
    const destino = (parte: string) => (PASTA ? path.join(PASTA, `ver-como-aluno-refeicao-${parte}-${largura}-${tema}.png`) : testInfo.outputPath(`${parte}.png`));
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })),
      [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER', 'MODELO_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': { corpo: [] },
      'GET /pastas-modelos': { corpo: [] },
      'GET /receitas': { corpo: [] },
      'GET /alimentos/fatores': { corpo: FATORES },
      [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
    });
    await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
    await expect(page.getByRole('heading', { level: 1, name: 'Lanche da tarde fictício' })).toBeVisible({ timeout: 30_000 });
    const botao = page.getByRole('button', { name: 'Ver como o aluno', exact: true });
    await expect(botao).toHaveCount(1);
    const caixa = (await caixaParada(botao))!;
    if (largura >= 1280) {
      // Na faixa do título (cabeçalho único), como no modelo de dieta.
      const titulo = (await caixaParada(page.getByRole('heading', { level: 1 })))!;
      expect(Math.abs((caixa.y + caixa.height / 2) - (titulo.y + titulo.height / 2))).toBeLessThan(40);
    }
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('cabecalho') });

    const { escritas, pedidos } = gravarEscritas(page);
    await botao.click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText(TEXTO_DA_PREVIA)).toBeVisible();
    // A explicação mora no ⓘ do título, como no cabeçalho do aluno (14/12, lote 5A), e não solta abaixo dele.
    const sobre = folha.getByRole('button', { name: 'Sobre esta tela' });
    await sobre.click();
    // O balão mora num portal fora do painel da folha (`ui/Balao`, PR #360): a busca é na página.
    await expect(page.getByRole('dialog', { name: 'Sobre esta tela' }).getByText('Esta refeição na dieta do aluno; o total do dia conta só ela.')).toBeVisible();
    await sobre.click();
    await expect(folha.getByText('Lanche fictício').first()).toBeVisible();
    await expect(folha.getByText('Iogurte fictício').first()).toBeVisible();
    await expect(folha.getByText('Aveia fictícia').first()).toBeVisible();
    // Só a refeição: nem as sobras do conteúdo nem o nome de trabalho do modelo.
    for (const texto of ['Orientações', 'Observações', 'Suplementação', 'Creatina fictícia', 'Lanche da tarde fictício']) {
      await expect(folha.getByText(texto, { exact: true })).toHaveCount(0);
    }
    await expect(folha.getByText(/Objetivo:|Água:/)).toHaveCount(0);
    // 15/12: a lista abre dentro da prévia (`ver-como-aluno-lista.spec.ts`).
    await expect(folha.getByRole('button', { name: 'Lista de compras' })).toBeEnabled();
    expect(pedidos.some((p) => p.startsWith('GET /api/alimentos/fatores'))).toBe(true);
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('aberta') });

    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    expect(escritas).toEqual([]);
    expect(pedidos.filter((p) => p.includes('/api/aluno/'))).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
