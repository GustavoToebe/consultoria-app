import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoTreino, Receita } from '../src/api/tipos';
import { carga, exercicio, rir, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * Prancha do fluxo novo do editor (R1128-C03 e C08, 01/12; `docs/planos/serie-que-some-01-12.md`): no Dia de treino do
 * Planejamento, o selo "Alterações não salvas" com o "Desfazer: <rótulo>" ao lado (o bloco trocado não junta com o vizinho)
 * e a pergunta da saída com as três opções, em 1366 e 390, claro e escuro. Só roda com `CAPTURAS_PASTA=<pasta>`: grava
 * `fluxo-<estado>-<largura>-<tema>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });
test.skip(!PASTA, 'Só roda com CAPTURAS_PASTA.');

const MODELO_ID = 'd0000000-0000-4000-8000-0000000c0302';
const LARGURAS = [1366, 390] as const;
const TEMAS = ['claro', 'escuro'] as const;

function dia(): ConteudoTreino {
  return {
    metodologia: { id: 'r0000000-0000-4000-8000-0000000c0302', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO },
    objetivo: null, orientacoes: null,
    sessoes: [sessaoDeTreino('dia', [exercicio('ex-supino', {
      nome: 'Supino de teste', modalidade: 'LIVRE', series: [
        serie('s-aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40), descansoSegundos: 60 }),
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
  if (largura < 800) await page.getByText('Supino de teste', { exact: true }).first().click();
  await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
}

for (const largura of LARGURAS) for (const tema of TEMAS) {
  test(`captura fluxo-${largura}-${tema}`, async ({ page }) => {
    await abrir(page, largura, tema);
    const destino = (estado: string) => path.join(PASTA ?? '', `fluxo-${estado}-${largura}-${tema}.png`);
    const linha = linhaDaSerie(page, /^Série 2( ·|,)/);
    if ((await linha.getAttribute('aria-expanded')) !== 'true') await linha.click();
    await page.getByRole('button', { name: /^Tipo da série: .*\. Escolher\.$/ }).click();
    await page.getByRole('option', { name: 'WS', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Desfazer: Tipo da série trocado', exact: true })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: destino('nao-salvo') });
    await page.goBack();
    await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeVisible();
    await page.screenshot({ path: destino('dialogo') });
  });
}
