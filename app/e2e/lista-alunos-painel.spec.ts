import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoResumo } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Painel "Filtros de alunos" redesenhado (07/12, `docs/planos/filtros-de-alunos-painel.md`): seções recolhíveis com a
 * contagem no título (Aluno aberta; as outras só com filtro ligado), estado escolhido igual em chips e segmentos, várias
 * opções no mesmo grupo, chips do rascunho no topo com ✕ e "Limpar tudo", rodapé numa linha ("Limpar" e "Mostrar N
 * alunos", sem Cancelar; o X descarta), o endereço que sobrevive ao recarregar e o "Ordenar por" na lista. A regra de
 * cada filtro, o pedido e o endereço não mudaram. Só dados fictícios, API simulada.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const aluno = (n: number, nome: string): AlunoResumo => ({
  id: `a0000000-0000-4000-8000-00000000000${n}`, nome, ativo: true, temAcesso: true, planoAtivo: null, ultimoRegistro: null,
  responsavelId: TREINADOR.id, atualizacao: null,
});
const ALUNOS = [aluno(1, 'Ana Fictícia'), aluno(2, 'Bruno Exemplo')];
const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'TREINO_LER', 'REGISTRO_LER', 'FINANCEIRO_LER'];

/** O total que a API simulada devolve: 162 sem filtro; cada filtro tira uma parte (só para o "Mostrar N" mudar). */
function totalDo(busca: URLSearchParams) {
  if (busca.getAll('atualizacao').length) return 7;
  if (busca.getAll('acesso').length === 2) return 40;
  if (busca.getAll('acesso').length === 1) return 12;
  if (busca.get('emAtraso') === 'true') return 3;
  return 162;
}

async function abrir(page: Page, permissoes = TODAS) {
  return simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, pagamentosHabilitados: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /alunos': (p, route) => json(route, { itens: ALUNOS, total: totalDo(p.busca) }),
  });
}

const busca = (page: Page) => new URL(page.url()).searchParams;
const botaoFiltros = (page: Page) => page.getByRole('button', { name: /^Filtros, / });
const painelDeFiltros = (page: Page) => page.getByRole('dialog', { name: 'Filtros de alunos' });
const secao = (painel: Locator, titulo: string) => painel.getByRole('button', { name: new RegExp(`^${titulo}(,|$)`) });
const chip = (painel: Locator, grupo: string, rotulo: string) => painel.getByRole('group', { name: grupo }).getByRole('button', { name: rotulo, exact: true });
const rascunho = (painel: Locator) => painel.getByRole('group', { name: 'Filtros escolhidos' });
const mostrar = (painel: Locator) => painel.getByRole('button', { name: /^Mostrar / });

for (const [largura, altura] of [[390, 844], [1280, 900]] as const) {
  test.describe(`${largura} px`, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('seções com contagem, várias opções no mesmo grupo, chips do rascunho, Limpar tudo e o Mostrar N', async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page);
      await page.goto('/treinador/alunos');
      await expect(page.getByRole('link', { name: /^Abrir Ana Fictícia/ })).toBeVisible();
      await botaoFiltros(page).click();
      const painel = painelDeFiltros(page);
      await expect(painel).toBeVisible();

      // Ao abrir sem filtro: só Aluno aberta; as outras recolhidas, sem contagem; nada no topo.
      await expect(secao(painel, 'Aluno')).toHaveAttribute('aria-expanded', 'true');
      for (const t of ['Acompanhamento', 'Plano e pasta', 'Financeiro']) await expect(secao(painel, t)).toHaveAttribute('aria-expanded', 'false');
      await expect(painel.getByRole('group', { name: 'Atualização' })).toHaveCount(0);
      await expect(rascunho(painel)).toHaveCount(0);
      await expect(mostrar(painel)).toHaveText('Mostrar 162 alunos');

      // Rodapé numa linha: "Limpar" à esquerda e o "Mostrar N" à direita, sem Cancelar.
      await expect(painel.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
      const limpar = painel.getByRole('button', { name: 'Limpar filtros', exact: true });
      await expect(limpar).toHaveText('Limpar');
      const [caixaLimpar, caixaMostrar] = [await caixaParada(limpar), await caixaParada(mostrar(painel))];
      expect(caixaLimpar!.x).toBeLessThan(caixaMostrar!.x);
      expect(Math.abs(caixaLimpar!.y + caixaLimpar!.height / 2 - (caixaMostrar!.y + caixaMostrar!.height / 2))).toBeLessThan(4);
      expect(caixaMostrar!.width).toBeGreaterThan(caixaLimpar!.width);

      // Ligar e desligar; dois no mesmo grupo; a contagem da seção e o topo acompanham o rascunho.
      const semAcesso = chip(painel, 'Acesso ao app', 'Sem acesso');
      await semAcesso.click();
      await expect(semAcesso).toHaveAttribute('aria-pressed', 'true');
      await semAcesso.click();
      await expect(semAcesso).toHaveAttribute('aria-pressed', 'false');
      await semAcesso.click();
      await chip(painel, 'Acesso ao app', 'Com acesso').click();
      await expect(secao(painel, 'Aluno')).toHaveAccessibleName('Aluno, 1 filtro ligado');
      await expect(rascunho(painel).getByRole('button')).toHaveCount(2);
      await expect(mostrar(painel)).toHaveText('Mostrar 40 alunos');

      // Atualização: estado e prazo no mesmo filtro; a seção recolhida abre pelo título e passa a contar.
      await secao(painel, 'Acompanhamento').click();
      await expect(secao(painel, 'Acompanhamento')).toHaveAttribute('aria-expanded', 'true');
      await chip(painel, 'Estado', 'Atrasada').click();
      await chip(painel, 'Prazo', 'Em 2 a 3 dias').click();
      await expect(chip(painel, 'Estado', 'Atrasada')).toHaveAttribute('aria-pressed', 'true');
      await expect(secao(painel, 'Acompanhamento')).toHaveAccessibleName('Acompanhamento, 1 filtro ligado');
      await expect(mostrar(painel)).toHaveText('Mostrar 7 alunos');

      // ✕ de um chip do topo tira só aquele valor.
      await rascunho(painel).getByRole('button', { name: 'Tirar filtro: Atualização em 2 a 3 dias' }).click();
      await expect(chip(painel, 'Prazo', 'Em 2 a 3 dias')).toHaveAttribute('aria-pressed', 'false');
      await expect(chip(painel, 'Estado', 'Atrasada')).toHaveAttribute('aria-pressed', 'true');

      // "Limpar tudo" volta o rascunho ao limpo (o endereço só muda no Mostrar).
      await painel.getByRole('button', { name: 'Limpar tudo' }).click();
      await expect(rascunho(painel)).toHaveCount(0);
      await expect(secao(painel, 'Aluno')).toHaveAccessibleName('Aluno');
      await expect(mostrar(painel)).toHaveText('Mostrar 162 alunos');
      expect([...busca(page).keys()]).toEqual([]);

      // De novo dois acessos; aplica; o endereço guarda e o recarregar mantém.
      await chip(painel, 'Acesso ao app', 'Sem acesso').click();
      await chip(painel, 'Acesso ao app', 'Aguardando o primeiro acesso').click();
      await mostrar(painel).click();
      await expect(painel).toHaveCount(0);
      await expect.poll(() => busca(page).get('acesso')).toBe('SEM,AGUARDANDO');
      await page.reload();
      await expect(page.getByRole('link', { name: /^Abrir Ana Fictícia/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tirar filtro: Acesso: Sem acesso, Aguardando o primeiro acesso' })).toBeVisible();
      await botaoFiltros(page).click();
      await expect(chip(painel, 'Acesso ao app', 'Sem acesso')).toHaveAttribute('aria-pressed', 'true');
      await expect(chip(painel, 'Acesso ao app', 'Aguardando o primeiro acesso')).toHaveAttribute('aria-pressed', 'true');
      await expect(mostrar(painel)).toHaveText('Mostrar 40 alunos');
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('segmento escolhido com o desenho do chip marcado; filtro ligado abre a seção; o X descarta o rascunho', async ({ page }) => {
      const { errosDaPagina } = await abrir(page);
      await page.goto('/treinador/alunos?emAtraso=true');
      await expect(page.getByRole('link', { name: /^Abrir Ana Fictícia/ })).toBeVisible();
      await botaoFiltros(page).click();
      const painel = painelDeFiltros(page);
      // Financeiro abre porque tem filtro ligado, com a contagem.
      await expect(secao(painel, 'Financeiro')).toHaveAttribute('aria-expanded', 'true');
      await expect(secao(painel, 'Financeiro')).toHaveAccessibleName('Financeiro, 1 filtro ligado');
      const emAtraso = painel.getByRole('radiogroup', { name: 'Cobrança' }).getByRole('radio', { name: 'Em atraso', exact: true });
      await expect(emAtraso).toBeChecked();
      // Mesmo fundo do chip marcado (tom da ação), não a seleção neutra.
      await chip(painel, 'Acesso ao app', 'Sem acesso').click();
      const fundo = (l: Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
      expect(await fundo(emAtraso)).toBe(await fundo(chip(painel, 'Acesso ao app', 'Sem acesso')));
      await expect(rascunho(painel).getByRole('button', { name: 'Tirar filtro: Em atraso' })).toBeVisible();

      // O X descarta: nada do rascunho vai ao endereço.
      await painel.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(painel).toHaveCount(0);
      expect(busca(page).get('acesso')).toBeNull();
      expect(busca(page).get('emAtraso')).toBe('true');
      expect(errosDaPagina).toEqual([]);
    });

    test('"Ordenar por" na lista aplica na hora, volta pelo ✕ do chip e o "Limpar" do painel não a perde', async ({ page }) => {
      const { errosDaPagina, pedidos } = await abrir(page);
      await page.goto('/treinador/alunos');
      await expect(page.getByRole('link', { name: /^Abrir Ana Fictícia/ })).toBeVisible();
      const ordenar = page.getByRole('radiogroup', { name: 'Ordenar por' });
      await expect(ordenar.getByRole('radio', { name: 'Nome', exact: true })).toBeChecked();
      await ordenar.getByRole('radio', { name: 'Mais dias de atraso', exact: true }).click();
      await expect.poll(() => busca(page).get('ordem')).toBe('ATRASO');
      await expect.poll(() => pedidos.filter((p) => p.caminho === '/alunos').at(-1)?.busca.get('ordem')).toBe('ATRASO');

      // No painel não há ordem; limpar os filtros do rascunho mantém a ordem escolhida.
      await botaoFiltros(page).click();
      const painel = painelDeFiltros(page);
      await expect(painel.getByRole('radiogroup', { name: /Ordem|Ordenar/ })).toHaveCount(0);
      await chip(painel, 'Acesso ao app', 'Sem acesso').click();
      await painel.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
      await mostrar(painel).click();
      await expect(painel).toHaveCount(0);
      await page.waitForTimeout(400);
      expect(busca(page).get('ordem')).toBe('ATRASO');
      expect(busca(page).get('acesso')).toBeNull();

      await page.getByRole('button', { name: 'Tirar filtro: Ordem: Mais dias de atraso' }).click();
      await expect.poll(() => busca(page).get('ordem')).toBeNull();
      await expect(ordenar.getByRole('radio', { name: 'Nome', exact: true })).toBeChecked();
      expect(errosDaPagina).toEqual([]);
    });
  });
}
