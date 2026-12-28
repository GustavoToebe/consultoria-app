import { expect, test, type Page } from '@playwright/test';

import type { Desafio } from '../src/api/comunidadeTipos';
import { sessaoDeAluno } from './aluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/** Campeonatos de constância da Comunidade com a API simulada. Só dados fictícios. */
const DESAFIO: Desafio = {
  id: 'd1', titulo: 'Desafio de constância', descricao: 'Quem treinar mais vezes no mês.', premio: 'Uma camiseta do time.',
  empate: 'Sorteio entre os empatados.', inicio: '2026-12-01', fim: '2026-12-31', sincronizaAte: '2027-01-03T03:00:00Z', podId: null,
  podNome: null, situacao: 'EM_ANDAMENTO', participantes: 3, participando: false, placar: [], premioEntregueEm: null, revisao: null,
  paraConferir: [],
  tipo: 'CONSTANCIA',
};
const PLACAR = [
  { posicao: 1, nome: 'Ana', treinos: 9, voce: false }, { posicao: 1, nome: 'Beto (Betão)', treinos: 9, voce: false },
  { posicao: 3, nome: 'Aluno', treinos: 4, voce: true },
];
const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function capturar(page: Page, nome: string) {
  for (const largura of LARGURAS) {
    await page.setViewportSize({ width: largura, height: largura < 800 ? 844 : 900 });
    await expect(page.getByText(DESAFIO.titulo)).toBeVisible();
    await semRolagemLateral(page);
    await page.screenshot({ path: test.info().outputPath(`${nome}-${largura}.png`), fullPage: true });
  }
}

test('aluno vê as regras, entra com confirmação, vê o placar e sai', async ({ page }) => {
  let atual: Desafio = DESAFIO;
  const rotas: RespostasApi = {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/comunidade/desafios': (_p, route) => json(route, [atual]),
    'PUT /aluno/comunidade/desafios/{id}/participacao': (_p, route) => {
      atual = { ...DESAFIO, participando: true, participantes: 3, placar: PLACAR };
      return json(route, '', 204);
    },
    'DELETE /aluno/comunidade/desafios/{id}/participacao': (_p, route) => {
      atual = DESAFIO;
      return json(route, '', 204);
    },
  };
  await simularApi(page, rotas);
  await page.goto('/aluno/comunidade?aba=desafios');
  await expect(page.getByText(DESAFIO.premio)).toBeVisible();
  await expect(page.getByText('Placar')).toHaveCount(0);
  await capturar(page, 'aluno-fora');

  await page.getByRole('button', { name: 'Participar' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Participar do campeonato?' });
  await expect(painel).toContainText('veem o seu nome');
  await painel.getByRole('button', { name: 'Participar' }).click();
  await expect(page.getByLabel('3º lugar, Aluno (você), 4 treinos')).toBeVisible();
  await expect(page.getByLabel('1º lugar, Ana, 9 treinos')).toBeVisible();
  await capturar(page, 'aluno-dentro');

  await page.getByRole('button', { name: `Sair do campeonato: ${DESAFIO.titulo}` }).click();
  await page.getByRole('alertdialog', { name: 'Sair do campeonato?' }).getByRole('button', { name: 'Sair do campeonato' }).click();
  await expect(page.getByRole('button', { name: 'Participar' })).toBeVisible();
});

test('treinador cria o rascunho, publica com confirmação e acompanha o placar', async ({ page }) => {
  let lista: Desafio[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'COMUNIDADE_MODERAR'] })),
    'GET /comunidade/pods': { corpo: [] },
    'GET /comunidade/desafios/tentativas': { corpo: { total: 0, itens: [] } },
    'GET /comunidade/desafios': (_p, route) => json(route, lista),
    'POST /comunidade/desafios': (p, route) => {
      lista = [{ ...DESAFIO, ...(p.corpo as Partial<Desafio>), situacao: 'RASCUNHO', participantes: 0 }];
      return json(route, lista[0]);
    },
    'POST /comunidade/desafios/{id}/publicar': (_p, route) => {
      lista = [{
        ...lista[0], situacao: 'EM_ANDAMENTO', participantes: 3, placar: PLACAR.map((l) => ({ ...l, voce: false })),
        paraConferir: [{ nome: 'Carla', data: '2026-12-10' }],
      }];
      return json(route, lista[0]);
    },
  });
  await page.goto('/treinador/comunidade?aba=desafios');
  await page.getByRole('button', { name: 'Criar o primeiro campeonato' }).click();
  const folha = page.getByRole('dialog', { name: 'Novo campeonato' });
  await folha.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(folha.getByText('Descreva o prêmio.')).toBeVisible();
  await folha.getByLabel('Nome', { exact: true }).fill(DESAFIO.titulo);
  await folha.getByLabel('Início', { exact: true }).fill('01122026');
  await folha.getByLabel('Término', { exact: true }).fill('31122026');
  await folha.getByLabel('Prêmio', { exact: true }).fill(DESAFIO.premio);
  await folha.getByLabel('No empate').fill(DESAFIO.empate);
  await page.screenshot({ path: test.info().outputPath('treinador-folha.png') });
  await folha.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect(page.getByText('Rascunho', { exact: true })).toBeVisible();
  expect(api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/comunidade/desafios')?.corpo).toMatchObject({
    inicio: '2026-12-01', fim: '2026-12-31', podId: null,
  });

  await page.getByRole('button', { name: `Publicar: ${DESAFIO.titulo}` }).click();
  await page.getByRole('alertdialog', { name: 'Publicar o campeonato?' }).getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByText('Em andamento')).toBeVisible();
  await expect(page.getByText('Ana e Beto (Betão) · 9 treinos')).toBeVisible();
  await capturar(page, 'treinador');

  // O placar inteiro, as regras e o cancelar moram no detalhe.
  await page.getByRole('button', { name: `Ver campeonato ${DESAFIO.titulo}` }).click();
  const detalhe = page.getByRole('dialog', { name: DESAFIO.titulo });
  await expect(detalhe.getByLabel('3º lugar, Aluno, 4 treinos')).toBeVisible();
  await expect(detalhe.getByRole('button', { name: 'Cancelar campeonato' })).toBeVisible();
  await expect(detalhe.getByText('Para conferir')).toBeVisible();
  await expect(detalhe.getByText('10/12/2026')).toBeVisible();
});
