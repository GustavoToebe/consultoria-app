import { expect, test, type Page } from '@playwright/test';

import type { ConversaDoAgente, ResumoDaConversa } from '../src/api/tipos';
import { abrir, ALTERACAO, APLICADA, botao, campo, capturar, enviar, mensagem, painel, PERMISSOES, RESPOSTA } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';
import { ALUNO_ID } from './editor-inspetor.dados';

/** As conversas guardadas do assistente (`docs/planos/assistente-autonomia.md`). API simulada, só dados fictícios. Capturas em `E2E_CAPTURAS`. */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FICHA = `/treinador/alunos/${ALUNO_ID}`;
const CONVERSA = 'b0000000-0000-4000-8000-0000000000aa';
const TODAS = [...PERMISSOES, 'DIETA_ALTERAR'];

const RESUMOS: ResumoDaConversa[] = [
  { id: CONVERSA, titulo: 'Troque o supino e publique o treino', alunoContextoId: ALUNO_ID, criadoEm: '2026-12-21T12:00:00Z', atualizadoEm: '2026-12-21T12:01:00Z' },
  { id: 'b0000000-0000-4000-8000-0000000000bb', titulo: 'Quais exercícios da biblioteca têm no nome remada e servem para quem treina em casa…', alunoContextoId: null, criadoEm: '2026-12-02T12:00:00Z', atualizadoEm: '2026-12-02T12:00:00Z' },
];
const guardada = (mensagens: ConversaDoAgente['mensagens']): ConversaDoAgente => ({ id: CONVERSA, alunoContextoId: ALUNO_ID, mensagens });
const JA_DECIDIDA = guardada([
  mensagem('m1', 'USUARIO', 'Troque o supino e publique o treino'),
  mensagem('m2', 'ASSISTENTE', 'Troquei e deixei pronto.', { alteracoes: [{ ...ALTERACAO, aPublicar: false }] }),
  mensagem('m3', 'USUARIO', 'E o treino B?'),
  mensagem('m4', 'ASSISTENTE', 'Preparei a troca.', { proposta: APLICADA }),
]);
const conversas = (detalhe: ConversaDoAgente): RespostasApi => ({ 'GET /agente/conversas': { corpo: RESUMOS }, [`GET /agente/conversas/${CONVERSA}`]: { corpo: detalhe } });
async function abrirConversas(page: Page) {
  await page.getByRole('button', { name: 'Mais opções do assistente' }).click();
  await page.getByRole('button', { name: /^Conversas/ }).click();
  return page.getByRole('dialog', { name: 'Conversas' });
}

for (const largura of [390, 1280]) {
  test.describe(`Assistente com autonomia em ${largura} px`, () => {
    test('recarrega, reabre a conversa anterior em Conversas e continua nela, sem oferecer publicar nem aplicar de novo', async ({ page }) => {
      const api = await abrir(page, { largura, caminho: FICHA, permissoes: TODAS, rotas: conversas(JA_DECIDIDA) });
      await botao(page).click();
      await expect(page.getByText('O que fazer com Aluna Fictícia?')).toBeVisible();
      const folha = await abrirConversas(page);
      await expect(folha.getByRole('listitem')).toHaveCount(2);
      await expect(folha.getByText('21/12/2026, 09:01').or(folha.getByText(/^(Hoje|Ontem), 09:01$/))).toBeVisible();
      await capturar(page, `conversas-${largura}`);
      await folha.getByRole('button', { name: /^Troque o supino/ }).click();
      await expect(folha).toHaveCount(0);
      const p = painel(page, largura);
      await expect(p.getByText('Troquei e deixei pronto.')).toBeVisible();
      await expect(p.getByText('Contexto: Aluna Fictícia')).toBeVisible();
      await expect(p.getByText('Nada a publicar')).toHaveCount(1);
      await expect(p.getByTestId('proposta-do-agente').getByText('Aplicada')).toBeVisible();
      await expect(p.getByRole('button', { name: 'Aplicar no rascunho' })).toHaveCount(0);
      await expect(p.getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
      // Só a proposta aplicada continua com Desfazer.
      await expect(p.getByRole('button', { name: 'Desfazer' })).toHaveCount(1);
      await capturar(page, `conversa-reaberta-${largura}`);

      await campo(page).fill('E a dieta?');
      await enviar(page).click();
      await expect(p.getByText(RESPOSTA.resposta)).toBeVisible();
      await expect(p.getByText('Troquei e deixei pronto.')).toBeVisible();
      const posts = api.pedidos.filter((x) => x.metodo === 'POST' && x.caminho.startsWith('/agente'));
      expect(posts.map((x) => x.caminho)).toEqual([`/agente/conversas/${CONVERSA}/mensagens`]);
      // Nova conversa continua ali, e diz onde a de agora fica.
      await page.getByRole('button', { name: 'Nova conversa' }).click();
      await expect(page.getByRole('alertdialog').getByText(/Esta fica guardada em Conversas/)).toBeVisible();
      await page.getByRole('button', { name: 'Começar outra' }).click();
      await expect(p.getByText('O que fazer com Aluna Fictícia?')).toBeVisible();
      expect(api.errosDaPagina).toEqual([]);
    });

    test('reaberta com a resposta ainda a caminho: diz, e atualizar traz a resposta', async ({ page }) => {
      let texto = '';
      await abrir(page, {
        largura, caminho: FICHA, permissoes: TODAS,
        rotas: {
          'GET /agente/conversas': { corpo: RESUMOS },
          [`GET /agente/conversas/${CONVERSA}`]: (_p, r) => json(r, guardada([mensagem('m1', 'USUARIO', 'Troque o supino'), mensagem('m2', 'ASSISTENTE', texto, { criadoEm: new Date().toISOString() })])),
        },
      });
      await botao(page).click();
      await (await abrirConversas(page)).getByRole('button', { name: /^Troque o supino/ }).click();
      await expect(page.getByText('O pedido ainda está sendo atendido. Espere um pouco e atualize de novo.')).toBeVisible();
      await expect(page.getByText('O assistente não chegou a responder este pedido.')).toHaveCount(0);
      texto = 'Troquei agora.';
      await page.getByRole('button', { name: 'Atualizar conversa' }).click();
      await expect(page.getByText('Troquei agora.')).toBeVisible();
      await expect(page.getByText(/^O pedido ainda está sendo atendido/)).toHaveCount(0);
    });

    test('Conversas: carregando, vazio, erro ao listar e erro ao abrir', async ({ page }) => {
      let estado: 'erro' | 'vazio' | 'cheio' = 'erro';
      let soltar: () => void = () => undefined;
      const espera = new Promise<void>((ok) => { soltar = ok; });
      await abrir(page, {
        largura, caminho: FICHA, permissoes: TODAS,
        rotas: {
          'GET /agente/conversas': async (_p, r) => {
            if (estado === 'erro') return json(r, erroApi(500, 'Erro interno.').corpo, 500);
            if (estado === 'vazio') { await espera; return json(r, []); }
            return json(r, RESUMOS);
          },
          'GET /agente/conversas/{id}': erroApi(404, 'Conversa não encontrada.', 'NAO_ENCONTRADO'),
        },
      });
      await botao(page).click();
      let folha = await abrirConversas(page);
      await expect(folha.getByText(/^Não deu para carregar as conversas/)).toBeVisible();
      await capturar(page, `conversas-erro-${largura}`);
      estado = 'vazio';
      await folha.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(folha.getByRole('progressbar', { name: 'Carregando conversas' })).toBeVisible();
      soltar();
      await expect(folha.getByText('Nenhuma conversa ainda')).toBeVisible();
      await capturar(page, `conversas-vazio-${largura}`);
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      estado = 'cheio';
      folha = await abrirConversas(page);
      await folha.getByRole('button', { name: /^Troque o supino/ }).click();
      await expect(folha.getByText(/^Não deu para abrir a conversa/)).toBeVisible();
      await expect(folha.getByRole('button', { name: /^Troque o supino/ })).toBeEnabled();
      await capturar(page, `conversas-erro-ao-abrir-${largura}`);
    });
  });
}
