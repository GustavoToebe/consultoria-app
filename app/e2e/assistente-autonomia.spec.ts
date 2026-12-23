import { expect, test, type Page } from '@playwright/test';

import type { ConversaDoAgente, PublicacaoDoAgente, ResumoDaConversa } from '../src/api/tipos';
import { abrir, ALTERACAO, botao, campo, capturar, enviar, mensagem, painel, PERMISSOES, RESPOSTA } from './agente-treinador.dados';
import { erroApi, json, type RespostasApi } from './api-falsa';
import { ALUNO_ID, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Assistente com mais autonomia (`docs/planos/assistente-autonomia.md`): o cartão que publica só com o clique, com a versão que
 * ele conferiu, e as conversas guardadas. API simulada, só dados fictícios. Capturas em `E2E_CAPTURAS`.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FICHA = `/treinador/alunos/${ALUNO_ID}`;
const DIETA_ID = 'd1000000-0000-4000-8000-000000000001';
const CONVERSA = 'b0000000-0000-4000-8000-0000000000aa';
const TREINO: PublicacaoDoAgente = { tipo: 'TREINO', planoId: PLANO_ID, alunoId: ALUNO_ID, titulo: 'Treino de força', versao: 7, aPublicar: true };
const DIETA: PublicacaoDoAgente = { tipo: 'DIETA', planoId: DIETA_ID, alunoId: ALUNO_ID, titulo: 'Dieta de manutenção para a fase de transição', versao: 4, aPublicar: true };
const PREPARADA = { ...RESPOSTA, resposta: 'Deixei os dois planos prontos. Nada foi publicado.', etapas: [], alteracoes: [], publicacoes: [TREINO, DIETA] };
const TODAS = [...PERMISSOES, 'DIETA_ALTERAR', 'DIETA_PUBLICAR'];
const PUBLICAR = `POST /planos-treino/${PLANO_ID}/publicar`;
const doTreino = (page: Page) => page.getByRole('button', { name: 'Publicar treino: Treino de força' });
const daDieta = (page: Page) => page.getByRole('button', { name: /^Publicar dieta: / });

async function pedirPublicacao(page: Page) {
  await botao(page).click();
  await campo(page).fill('Publique as coisas da Aluna Fictícia');
  await enviar(page).click();
  await expect(page.getByText('Deixei os dois planos prontos. Nada foi publicado.')).toBeVisible();
}

const RESUMOS: ResumoDaConversa[] = [
  { id: CONVERSA, titulo: 'Troque o supino e publique o treino', alunoContextoId: ALUNO_ID, criadoEm: '2026-12-21T12:00:00Z', atualizadoEm: '2026-12-21T12:01:00Z' },
  { id: 'b0000000-0000-4000-8000-0000000000bb', titulo: 'Quais exercícios da biblioteca têm no nome remada e servem para quem treina em casa…', alunoContextoId: null, criadoEm: '2026-12-02T12:00:00Z', atualizadoEm: '2026-12-02T12:00:00Z' },
];
const guardada = (mensagens: ConversaDoAgente['mensagens']): ConversaDoAgente => ({ id: CONVERSA, alunoContextoId: ALUNO_ID, mensagens });
const JA_PUBLICADA = guardada([
  mensagem('m1', 'USUARIO', 'Troque o supino e publique o treino'),
  mensagem('m2', 'ASSISTENTE', 'Troquei e deixei pronto.', { alteracoes: [{ ...ALTERACAO, aPublicar: false }], publicacoes: [{ ...TREINO, aPublicar: false }] }),
]);
const conversas = (detalhe: ConversaDoAgente): RespostasApi => ({ 'GET /agente/conversas': { corpo: RESUMOS }, [`GET /agente/conversas/${CONVERSA}`]: { corpo: detalhe } });
async function abrirConversas(page: Page) {
  await page.getByRole('button', { name: 'Mais opções do assistente' }).click();
  await page.getByRole('button', { name: /^Conversas/ }).click();
  return page.getByRole('dialog', { name: 'Conversas' });
}

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`um cartão por plano, e só o clique publica, com a versão do cartão, em ${largura} px`, async ({ page }) => {
    let cabecalho: string | undefined;
    const api = await abrir(page, {
      largura, caminho: FICHA, permissoes: TODAS,
      rotas: {
        'POST /agente/conversas/{id}/mensagens': { corpo: PREPARADA },
        [PUBLICAR]: (_p, r) => { cabecalho = r.request().headers()['x-treinos-agente-mensagem']; return json(r, planoDetalhe(false)); },
      },
    });
    await pedirPublicacao(page);
    const p = painel(page, largura);
    await expect(p.getByText('Treino de Aluna Fictícia')).toBeVisible();
    await expect(p.getByText('Dieta de Aluna Fictícia')).toBeVisible();
    await expect(daDieta(page)).toBeVisible();
    expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await capturar(page, `publicacao-${largura}`);

    await doTreino(page).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Publicar treino?' });
    await expect(pergunta.getByText('Aluna Fictícia passa a ver o rascunho inteiro de “Treino de força”.')).toBeVisible();
    await capturar(page, `publicacao-pergunta-${largura}`);
    // Cartão e pergunta não publicam nada.
    expect(api.pedidos.filter((x) => x.caminho.endsWith('/publicar'))).toEqual([]);
    await pergunta.getByRole('button', { name: 'Publicar treino' }).click();
    await expect(p.getByText('Publicado', { exact: true })).toBeVisible();
    await expect(doTreino(page)).toHaveCount(0);
    await expect(daDieta(page)).toBeVisible();
    // A versão é a do cartão (7), não a que o app tem do plano.
    const publicados = api.pedidos.filter((x) => x.caminho.endsWith('/publicar'));
    expect(publicados.map((x) => x.corpo)).toEqual([{ versao: 7, confirmarAvisos: false }]);
    expect(cabecalho).toBe(RESPOSTA.mensagemId);
    await capturar(page, `publicacao-feita-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test.describe(`Assistente com autonomia em ${largura} px`, () => {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`o plano mudou depois do cartão: nada é publicado e o cartão diz (${tema.toLowerCase()})`, async ({ page }) => {
        const api = await abrir(page, {
          largura, tema, caminho: FICHA, permissoes: TODAS,
          rotas: { 'POST /agente/conversas/{id}/mensagens': { corpo: PREPARADA }, [PUBLICAR]: erroApi(409, 'O plano mudou.', 'CONFLITO_EDICAO') },
        });
        await pedirPublicacao(page);
        await doTreino(page).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Publicar treino' }).click();
        await expect(page.getByText('Nada foi publicado: o plano mudou depois deste cartão. Confira o rascunho ou peça de novo ao assistente.')).toBeVisible();
        await expect(doTreino(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Abrir rascunho: Treino de força' })).toBeVisible();
        await expect(page.getByText('Publicado', { exact: true })).toHaveCount(0);
        expect(api.pedidos.filter((x) => x.caminho.endsWith('/publicar'))).toHaveLength(1);
        await capturar(page, `publicacao-conflito-${largura}-${tema}`);
      });
    }

    test('com avisos, pergunta de novo e só então confirma', async ({ page }) => {
      const api = await abrir(page, {
        largura, caminho: FICHA, permissoes: TODAS,
        rotas: {
          'POST /agente/conversas/{id}/mensagens': { corpo: PREPARADA },
          [PUBLICAR]: (p, r) => ((p.corpo as { confirmarAvisos: boolean }).confirmarAvisos ? json(r, planoDetalhe(false))
            : json(r, erroApi(422, 'Confira os avisos.', 'CONFIRMAR_AVISOS', [{ field: 'sessoes', message: 'A sessão B está sem exercício.' }]).corpo, 422)),
        },
      });
      await pedirPublicacao(page);
      await doTreino(page).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Publicar treino' }).click();
      await expect(page.getByText('• A sessão B está sem exercício.')).toBeVisible();
      await page.getByRole('button', { name: 'Publicar mesmo assim' }).click();
      await expect(page.getByText('Publicado', { exact: true })).toBeVisible();
      expect(api.pedidos.filter((x) => x.caminho.endsWith('/publicar')).map((x) => x.corpo)).toEqual([{ versao: 7, confirmarAvisos: false }, { versao: 7, confirmarAvisos: true }]);
    });

    test('sem a permissão de publicar, o cartão não oferece o botão', async ({ page }) => {
      await abrir(page, { largura, caminho: FICHA, permissoes: TODAS.filter((c) => c !== 'TREINO_PUBLICAR'), rotas: { 'POST /agente/conversas/{id}/mensagens': { corpo: PREPARADA } } });
      await pedirPublicacao(page);
      await expect(daDieta(page)).toBeVisible();
      await expect(doTreino(page)).toHaveCount(0);
    });

    test('recarrega, reabre a conversa anterior em Conversas e continua nela, sem oferecer publicar de novo', async ({ page }) => {
      const api = await abrir(page, { largura, caminho: FICHA, permissoes: TODAS, rotas: conversas(JA_PUBLICADA) });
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
      await expect(p.getByText('Nada a publicar')).toHaveCount(2);
      await expect(p.getByRole('button', { name: /^Publicar/ })).toHaveCount(0);
      await expect(p.getByRole('button', { name: 'Desfazer' })).toHaveCount(0);
      await capturar(page, `conversa-reaberta-${largura}`);

      await campo(page).fill('E a dieta?');
      await enviar(page).click();
      await expect(p.getByText('Pronto. Troquei o supino e mantive as séries.')).toBeVisible();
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
