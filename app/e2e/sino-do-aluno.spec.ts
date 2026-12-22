import { expect, test, type Page } from '@playwright/test';

import { simularApi, type RespostasApi } from './api-falsa';
import { SESSOES_COM_DIAS, sessaoDeAlunoComTreino } from './aluno';
import { aviso, comunicado, haMinutos, painel, servidorDoSino } from './sino-apoio';

/**
 * Sino do aluno (N5 de `docs/planos/central-de-notificacoes-21-12.md`): no cabeçalho do Início, nas duas larguras; o painel
 * só com os avisos (sem abas), "Só não lidas" e "Ver histórico", que abre `/aluno/notificacoes` (sem item de menu) com "Carregar mais antigas" pelo
 * cursor `antes` + `antesId`. Sem novidades (são só do treinador). Erro da API e lista vazia no histórico.
 */
async function abrir(page: Page, largura: number, api: RespostasApi, caminho = '/aluno') {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
  const simulada = await simularApi(page, { ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)), ...api });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return simulada;
}

const sino = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('caminho feliz: sino no Início, painel, histórico paginado e aviso que abre o treino', async ({ page }) => {
      // 34 avisos: a primeira página traz 30 e "Carregar mais antigas" traz o resto pelo cursor.
      const muitos = Array.from({ length: 32 }, (_, i) => aviso(`v${String(i).padStart(2, '0')}`, { titulo: `Aviso antigo ${i + 1}`, criadaEm: haMinutos(60 * 24 * 3 + i), lida: true }));
      const servidor = servidorDoSino([
        aviso('a1', { titulo: 'Plano liberado', texto: 'Seu treinador publicou um plano novo.', destino: '/aluno/treino', criadaEm: haMinutos(3) }),
        comunicado('c1', { titulo: 'Comunicado fictício aos alunos' }),
        ...muitos,
      ]);
      const { errosDaPagina, pedidos } = await abrir(page, largura, servidor.api);
      await expect(sino(page, '2 notificações não lidas')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-inicio-${largura}.png`) });
      await sino(page, '2 notificações não lidas').click();
      await expect(painel(page).getByRole('button', { name: /^Plano liberado\..*não lida$/ })).toBeVisible();
      await expect(painel(page).getByRole('tab')).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-painel-${largura}.png`) });
      await painel(page).getByRole('button', { name: 'Ver histórico' }).click();

      await expect(page).toHaveURL(/\/aluno\/notificacoes$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Notificações' })).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-historico-topo-${largura}.png`) });
      await expect(page.getByRole('button', { name: /^Aviso antigo 28\./ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Aviso antigo 32\./ })).toHaveCount(0);
      await page.getByRole('button', { name: 'Carregar mais antigas' }).click();
      await expect(page.getByRole('button', { name: /^Aviso antigo 32\./ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Carregar mais antigas' })).toHaveCount(0);
      const pagina2 = pedidos.find((x) => x.caminho === '/notificacoes' && x.busca.get('antes'));
      expect(pagina2?.busca.get('antesId')).toBe('v27');
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-historico-${largura}.png`), fullPage: true });

      await page.getByRole('button', { name: /^Plano liberado\./ }).click();
      await expect(page).toHaveURL(/\/aluno\/treino/);
      await expect.poll(() => servidor.marcadas).toEqual(['a1']);
      expect(errosDaPagina).toEqual([]);
    });

    test('histórico: erro da API com "Tentar de novo" e, sem nada, o vazio', async ({ page }) => {
      const comErro = servidorDoSino([], { lista: true });
      const { errosDaPagina } = await abrir(page, largura, comErro.api, '/aluno/notificacoes');
      await expect(page.getByText('Não deu para carregar os avisos agora. Confira a conexão e tente de novo.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-erro-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });

    test('histórico vazio: "Nenhuma notificação" com o porquê', async ({ page }) => {
      const vazio = servidorDoSino([]);
      const { errosDaPagina } = await abrir(page, largura, vazio.api, '/aluno/notificacoes');
      await expect(page.getByText('Nenhuma notificação', { exact: true })).toBeVisible();
      await expect(page.getByText('Avisos do seu plano, dos compromissos e comunicados aparecem aqui.')).toBeVisible();
      await page.screenshot({ path: test.info().outputPath(`sino-aluno-vazio-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  });
}
