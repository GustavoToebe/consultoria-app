import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoTreino, Receita } from '../src/api/tipos';
import { carga, exercicio, rir, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { linhaDaSerie } from './linhaDaSerie';
import { caixaParada } from './layoutEstavel';

/**
 * Hotfix (01/12): o painel "Sair sem salvar?" tem três ações (Continuar editando · Sair sem salvar · Salvar e sair) e, com o
 * painel em 480 px, o rodapé quebrava e deixava "Salvar e sair" sozinho na linha de baixo. Com a 3ª ação o painel vai a 600 px:
 * do PC (768 px em diante) os três botões ficam na mesma linha; no celular empilham. Com `CAPTURAS_PASTA=<pasta>` também grava
 * `sair-sem-salvar-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const MODELO_ID = 'd0000000-0000-4000-8000-0000000c0302';

function dia(): ConteudoTreino {
  return {
    metodologia: { id: 'r0000000-0000-4000-8000-0000000c0302', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO },
    objetivo: null, orientacoes: null,
    sessoes: [sessaoDeTreino('dia', [exercicio('ex-supino', {
      nome: 'Supino de teste', modalidade: 'LIVRE', series: [
        serie('s-aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40) }),
        serie('s-fs', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
        serie('s-ws1', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
        serie('s-ws2', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
      ],
    })], [], { nome: 'Dia de teste' })],
  };
}

async function abrir(page: Page, largura: number, tema: string) {
  await page.setViewportSize({ width: largura, height: largura > 800 ? 900 : 844 });
  await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
  const modelo: Receita = { id: MODELO_ID, tipo: 'SESSAO_TREINO', origem: 'CONSULTORIA', nome: 'Dia fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: dia() };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER', 'TREINO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /exercicios': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  // A Biblioteca antes no histórico: o voltar do navegador cai na pergunta da guarda em qualquer largura.
  await page.goto('/treinador/biblioteca');
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  // No celular o exercício começa fechado (um aberto por vez): toca nele para as séries aparecerem.
  // Em 1024 px o exercício também começa fechado: abre se as séries ainda não apareceram.
  if (await linhaDaSerie(page, /^Série 1/).count() === 0) await page.getByText('Supino de teste', { exact: true }).first().click();
  await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
}

const LARGURAS = [1920, 1366, 1024, 768, 390] as const;
const TEMAS = ['claro', 'escuro'] as const;

for (const largura of LARGURAS) for (const tema of TEMAS) {
  test(`painel Sair sem salvar em ${largura} px, ${tema}`, async ({ page }) => {
    await abrir(page, largura, tema);
    const linha = linhaDaSerie(page, /^Série 2( ·|,)/);
    if ((await linha.getAttribute('aria-expanded')) !== 'true') await linha.click();
    await page.getByRole('button', { name: /^Tipo da série: .*\. Escolher\.$/ }).click();
    await page.getByRole('option', { name: 'WS', exact: true }).click();
    await page.goBack();
    const painel = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
    await expect(painel).toBeVisible();
    const caixas = await Promise.all(['Continuar editando', 'Sair sem salvar', 'Salvar e sair'].map(async (nome) => {
      const botao = painel.getByRole('button', { name: nome, exact: true });
      await expect(botao).toBeVisible();
      return (await caixaParada(botao))!;
    }));
    const [a, b, c] = caixas;
    if (largura >= 768) {
      // Mesma linha (topos iguais, com folga de 2 px). Ordem da janela única (pedido de 11/12): Sair sem salvar à esquerda,
      // separado; Continuar editando · Salvar e sair à direita.
      expect(Math.abs(a.y - b.y)).toBeLessThan(2);
      expect(Math.abs(b.y - c.y)).toBeLessThan(2);
      expect(b.x).toBeLessThan(a.x);
      expect(a.x).toBeLessThan(c.x);
    } else {
      // Celular: empilhados, a ação principal em cima, Continuar editando no meio e Sair sem salvar embaixo (pedido de 11/12).
      expect(c.y).toBeLessThan(a.y);
      expect(a.y).toBeLessThan(b.y);
    }
    const limite = (await caixaParada(painel))!;
    for (const x of caixas) { expect(x.x).toBeGreaterThanOrEqual(limite.x - 1); expect(x.x + x.width).toBeLessThanOrEqual(limite.x + limite.width + 1); }
    if (PASTA) await page.screenshot({ path: path.join(PASTA, `sair-sem-salvar-${largura}-${tema}.png`) });
  });
}
