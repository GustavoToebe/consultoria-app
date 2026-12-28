import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoQuestionario } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, simularApi, type RespostasApi } from './api-falsa';

/**
 * Hotfix de 28/12: o aluno preenchia a atualização, o envio falhava, o aviso sumia em 4 s e ele achava que tinha mandado.
 * Agora o alerta fica no alto do formulário até o envio dar certo, o Início diz que as respostas não foram enviadas e a
 * tela de sucesso avisa quando há outra atualização em aberto. Só dados fictícios.
 */
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000e1';
const VERSAO_ID = 'q0000000-0000-4000-8000-0000000000e1';
const PRIMEIRA = 'a0000000-0000-4000-8000-0000000000e1';
const SEGUNDA = 'a0000000-0000-4000-8000-0000000000e2';
const NAO_FOI = 'Sua atualização ainda não foi enviada';
const SEM_CONFIRMAR = 'Não deu para confirmar o envio';
const FALTA_ENVIAR = /Suas respostas estão neste aparelho, mas ainda não foram enviadas\./;

const MODELO: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Atualização', perguntas: [
  { id: 'sono', tipo: 'TEXTO', rotulo: 'Como foi o seu sono?', obrigatoria: true },
] }] };
const aberta = (id: string, dataAtualizacao: string): Atualizacao => ({
  id, pastaId: PASTA_ID, alunoId: ALUNO.id, nomeAluno: null, dataAtualizacao, fase: 'ABERTA', diasParaData: 0, diasDeAtraso: 0,
  atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: VERSAO_ID, questionarioNome: null, modelo: MODELO,
  respostas: null, enviadaEm: null, feedback: null, versao: 1, resumo: { diasComTreino: 0, mediaDiasPorSemana: 0, pesoAnterior: null },
});
const enviada = (a: Atualizacao): Atualizacao => ({ ...a, fase: 'ENVIADA', enviadaEm: '2026-10-19T15:00:00Z', versao: 2, respostas: { sono: 'Bom.' } });

async function abrir(page: Page, largura: number, extra: RespostasApi) {
  await page.setViewportSize({ width: largura, height: 844 });
  await fixarHoje(page);
  const api = await simularApi(page, { ...(await sessaoDeAluno(page)), 'GET /aluno/atualizacao': { corpo: aberta(PRIMEIRA, '2026-10-19') }, ...extra });
  await page.goto('/aluno/atualizacao');
  return api;
}
const sono = (page: Page) => page.getByLabel('Como foi o seu sono? *');
const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar atualização', exact: true });
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

for (const largura of [390, 1280]) {
  test(`envio sem resposta: o alerta fica, reabrir e o Início dizem, e tentar de novo envia (${largura}px)`, async ({ page }) => {
    let falhar = true;
    let envios = 0;
    let atual = aberta(PRIMEIRA, '2026-10-19');
    const api = await abrir(page, largura, {
      'GET /aluno/atualizacao': (_p, route) => json(route, atual),
      'POST /aluno/atualizacao/enviar': (_p, route) => {
        envios += 1;
        if (falhar) return route.abort('connectionreset');
        atual = enviada(atual);
        return json(route, atual);
      },
    });
    await sono(page).fill('Bom.');
    await expect(page.getByText(NAO_FOI)).toHaveCount(0);
    await enviar(page).click();
    await expect(page.getByText(SEM_CONFIRMAR, { exact: true })).toBeVisible();
    await capturar(page, `falhou-${largura}`);
    // O aviso antigo sumia em 4 s.
    await page.waitForTimeout(5_000);
    await expect(page.getByText(SEM_CONFIRMAR, { exact: true })).toBeVisible();

    await page.goto('/aluno');
    await expect(page.getByText(FALTA_ENVIAR)).toBeVisible();
    await capturar(page, `inicio-${largura}`);
    await page.goto('/aluno/atualizacao');
    await expect(page.getByText(NAO_FOI, { exact: true })).toBeVisible();
    await expect(sono(page)).toHaveValue('Bom.');
    await capturar(page, `reaberta-${largura}`);

    await enviar(page).click();
    await expect(page.getByText(SEM_CONFIRMAR, { exact: true })).toBeVisible();
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText('Atualização enviada', { exact: true })).toBeVisible();
    await expect(page.getByText(/ainda tem a atualização/)).toHaveCount(0);
    expect(envios).toBe(3);
    await page.getByRole('button', { name: 'Voltar ao início' }).click();
    await expect(page.getByText('Enviada. Aguardando o treinador.')).toBeVisible();
    await expect(page.getByText(FALTA_ENVIAR)).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`duas em aberto: depois de enviar, a tela diz qual falta e abre ela (${largura}px)`, async ({ page }) => {
    let atual = aberta(PRIMEIRA, '2026-10-12');
    await abrir(page, largura, {
      'GET /aluno/atualizacao': (_p, route) => json(route, atual),
      'POST /aluno/atualizacao/enviar': (_p, route) => {
        const resposta = enviada(atual);
        atual = aberta(SEGUNDA, '2026-10-19');
        return json(route, resposta);
      },
    });
    await sono(page).fill('Bom.');
    await enviar(page).click();
    await expect(page.getByText('Você ainda tem a atualização de 19/10 para enviar.')).toBeVisible();
    await capturar(page, `outra-${largura}`);
    await page.getByRole('button', { name: 'Responder a de 19/10' }).click();
    await expect(page.getByText('Atualização · 19/10/2026')).toBeVisible();
    await expect(sono(page)).toHaveValue('');
    await expect(page.getByText(NAO_FOI)).toHaveCount(0);
  });

  test(`campo obrigatório vazio: o alerta diz que não foi e nada sai (${largura}px)`, async ({ page }) => {
    let envios = 0;
    await abrir(page, largura, { 'POST /aluno/atualizacao/enviar': (_p, route) => { envios += 1; return json(route, {}); } });
    await enviar(page).click();
    await expect(page.getByText(NAO_FOI, { exact: true })).toBeVisible();
    await expect(page.getByText('Confira os campos indicados e toque em Enviar atualização.')).toBeVisible();
    expect(envios).toBe(0);
  });
}

test('sem internet: diz que não foi e guarda as respostas', async ({ page, context }) => {
  await abrir(page, 390, {});
  await sono(page).fill('Bom.');
  await context.setOffline(true);
  await enviar(page).click();
  await expect(page.getByText(NAO_FOI, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
});
