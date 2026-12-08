import { expect, test, type Page } from '@playwright/test';

import type { RegrasDeAtencaoResposta, SalvarRegrasDeAtencao } from '../src/api/tipos';
import { comoFuncionaAoLado, GRUPOS_DE_REGRA } from '../src/dominio/regrasDeAtencao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { REGRA_CAIU, REGRA_DESCONHECIDA, resposta } from './regras-de-atencao-falsas';

/**
 * Configurações › Regras de atenção em grupos (07/12, Gustavo): dois grupos com título, "Exceções por aluno" como mais uma
 * seção, cartões da mesma altura na linha, o resumo "N de 9 ligadas", o parâmetro só com a regra ligada, o "Saiba mais" da
 * Nota no treino e, desde 08/12 (regra "sem faixa vazia" por dentro), os grupos na largura toda da área com o "Como
 * funciona" ao lado das "Exceções por aluno", na última linha, meio a meio e com a mesma altura (antes era uma coluna fixa à
 * direita, com o resto dela vazio), em 1280, 1920 e 2560. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALTERAR = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'REGRA_ATENCAO_ALTERAR'];
/** O maior recuo de uma `Tela` (o da ultralarga) mais a barra de rolagem do item: acima disso é faixa vazia. */
const FOLGA_MAXIMA = 48 + 20;

async function abrir(page: Page, largura: number, altura = 1000) {
  await page.setViewportSize({ width: largura, height: altura });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ALTERAR, regrasAtencaoHabilitada: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /regras-de-atencao': { corpo: resposta() },
    'PUT /regras-de-atencao': (p, r) => {
      const c = p.corpo as SalvarRegrasDeAtencao;
      return json(r, resposta({ versao: c.versao + 1, regras: c.regras.map((x, i) => ({ ...x, id: x.id ?? `n0000000-0000-4000-8000-00000000000${i}` })) as RegrasDeAtencaoResposta['regras'] }));
    },
  });
  await page.goto('/treinador/configuracoes/regras-de-atencao');
  await expect(page.getByRole('heading', { level: 1, name: 'Regras de atenção' })).toBeVisible();
  await expect(page.getByText('1 de 9 ligada', { exact: true })).toBeVisible();
  return api;
}

const caixa = async (page: Page, testID: string) => (await page.getByTestId(testID).boundingBox())!;

/** As caixas dos cartões de um grupo, na ordem da tela. */
const cartoesDoGrupo = (page: Page, id: string) => page.getByTestId(`grupo-${id}`).evaluate((g) =>
  [...g.querySelectorAll('[data-testid^="regra-"]')].map((c) => {
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, direita: r.right, altura: r.height };
  }));

for (const largura of [1280, 1920, 2560]) {
  test.describe(`Regras de atenção em grupos, ${largura} px`, () => {
    test('grupos com título, mesma altura na linha e sem faixa vazia', async ({ page }) => {
      const api = await abrir(page, largura);
      for (const g of GRUPOS_DE_REGRA) await expect(page.getByRole('heading', { level: 2, name: g.titulo })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: 'Exceções por aluno' })).toBeVisible();
      // "Me avise quando" saiu: o resumo fica sozinho no topo.
      await expect(page.getByText('Me avise quando')).toHaveCount(0);

      await expect(async () => {
        const arranjo = await caixa(page, 'regras-arranjo');
        const lateral = await caixa(page, 'como-funciona');
        const primeiro = await caixa(page, `grupo-${GRUPOS_DE_REGRA[0].id}`);
        const excecoes = await caixa(page, 'secao-excecoes');
        const lado = lateral.x > excecoes.x + excecoes.width;
        // O arranjo decide pela área do item (a mesma largura do contêiner), nunca pela janela.
        expect(lado).toBe(comoFuncionaAoLado(arranjo.width));
        if (largura >= 1920) expect(lado).toBe(true);
        // Os grupos ocupam a largura toda da área, com ou sem o "Como funciona" ao lado das exceções.
        expect(Math.abs(primeiro.x - arranjo.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(primeiro.width - arranjo.width)).toBeLessThanOrEqual(2);
        expect(Math.abs(excecoes.x - arranjo.x)).toBeLessThanOrEqual(2);
        if (lado) {
          // Última linha: exceções à esquerda e "Como funciona" à direita, a 32, meio a meio, com a mesma altura.
          expect(lateral.y).toBeGreaterThan(primeiro.y + primeiro.height);
          expect(Math.abs(lateral.y - excecoes.y)).toBeLessThanOrEqual(2);
          expect(Math.abs(lateral.x - (excecoes.x + excecoes.width) - 32)).toBeLessThanOrEqual(2);
          expect(Math.abs(lateral.x + lateral.width - (arranjo.x + arranjo.width))).toBeLessThanOrEqual(2);
          expect(Math.abs(lateral.width - excecoes.width)).toBeLessThanOrEqual(2);
          expect(Math.abs(lateral.height - excecoes.height)).toBeLessThanOrEqual(2);
        } else {
          expect(lateral.y).toBeGreaterThan(excecoes.y + excecoes.height);
          expect(Math.abs(lateral.width - arranjo.width)).toBeLessThanOrEqual(2);
        }
        // Nenhuma faixa vazia ao lado do item: a área vai até o recuo da `Tela` (mais a barra de rolagem).
        expect(page.viewportSize()!.width - (arranjo.x + arranjo.width)).toBeLessThanOrEqual(FOLGA_MAXIMA);

        for (const g of GRUPOS_DE_REGRA) {
          const grupo = await caixa(page, `grupo-${g.id}`);
          const cartoes = await cartoesDoGrupo(page, g.id);
          expect(cartoes).toHaveLength(g.tipos.length);
          // Cada linha começa na borda esquerda do grupo e termina na direita (sem célula vazia).
          const linhas = new Map<number, typeof cartoes>();
          for (const c of cartoes) {
            const chave = [...linhas.keys()].find((y) => Math.abs(y - c.y) <= 2) ?? c.y;
            linhas.set(chave, [...(linhas.get(chave) ?? []), c]);
          }
          for (const linha of linhas.values()) {
            expect(Math.abs(Math.min(...linha.map((c) => c.x)) - grupo.x), g.id).toBeLessThanOrEqual(2);
            expect(Math.abs(Math.max(...linha.map((c) => c.direita)) - (grupo.x + grupo.width)), g.id).toBeLessThanOrEqual(2);
            // Mesma altura na linha.
            expect(Math.max(...linha.map((c) => c.altura)) - Math.min(...linha.map((c) => c.altura)), g.id).toBeLessThanOrEqual(1);
          }
        }
      }).toPass({ timeout: 10_000 });

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('resumo e parâmetro mudam ao ligar; "Saiba mais" da Nota no treino; salvar continua', async ({ page }) => {
      const api = await abrir(page, largura);
      const peso = page.getByRole('switch', { name: 'Peso mudou' });
      const campo = page.getByLabel('Mudou pelo menos (kg)');
      // Desligada: sem o número. A regra ligada (Nota que caiu) mostra o dela.
      await expect(campo).toHaveCount(0);
      await expect(page.getByLabel('Caiu pelo menos (pontos)')).toBeVisible();
      const bordaDesligada = await page.getByTestId('regra-PESO_MUDOU').evaluate((c) => getComputedStyle(c).borderTopColor);

      await peso.click();
      await expect(peso).toBeChecked();
      await expect(page.getByText('2 de 9 ligadas', { exact: true })).toBeVisible();
      await expect(campo).toBeVisible();
      // Cartão ligado com o contorno na cor de destaque, diferente do desligado.
      expect(await page.getByTestId('regra-PESO_MUDOU').evaluate((c) => getComputedStyle(c).borderTopColor)).not.toBe(bordaDesligada);

      await peso.click();
      await expect(page.getByText('1 de 9 ligada', { exact: true })).toBeVisible();
      await expect(campo).toHaveCount(0);

      // Nota no treino: frase curta à vista; o texto longo atrás do "Saiba mais" (botão com aria-expanded).
      const longo = page.getByText('Avisa o responsável quando o aluno escreve uma nota num exercício.', { exact: false });
      const saibaMais = page.getByRole('button', { name: 'Saiba mais sobre Nota no treino' });
      await expect(page.getByText('O aluno escreveu uma nota num exercício.', { exact: true })).toBeVisible();
      await expect(longo).toHaveCount(0);
      await expect(saibaMais).toHaveAttribute('aria-expanded', 'false');
      await saibaMais.click();
      await expect(saibaMais).toHaveAttribute('aria-expanded', 'true');
      await expect(longo).toBeVisible();
      await saibaMais.click();
      await expect(longo).toHaveCount(0);

      // O lote continua o mesmo: ligar, digitar e salvar.
      await peso.click();
      await campo.fill('1,5');
      await page.getByRole('button', { name: 'Salvar regras' }).click();
      await expect(page.getByText('Regras de atenção salvas.')).toBeVisible();
      expect(api.pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === '/regras-de-atencao').map((p) => p.corpo)).toEqual([{
        versao: 3,
        regras: [
          { id: REGRA_CAIU.id, tipo: 'NOTA_CAIU', perguntaId: null, limite: 2, ativa: true },
          { tipo: 'PESO_MUDOU', perguntaId: null, limite: 1.5, ativa: true },
          { id: REGRA_DESCONHECIDA.id, tipo: 'TIPO_FUTURO', perguntaId: null, limite: 7, ativa: true },
        ],
      }]);
      expect(api.errosDaPagina).toEqual([]);
    });
  });
}

for (const largura of [1920, 2560]) {
  test(`${largura} px: os cartões de "Exceções por aluno" e "Como funciona" descem até a mesma base e o título é de seção`, async ({ page }) => {
    await abrir(page, largura);
    const lateral = page.getByTestId('como-funciona');
    // O mesmo título de seção (h2) das exceções; a região continua com o nome para o leitor de tela.
    await expect(page.getByRole('complementary', { name: 'Como funciona' })).toBeVisible();
    await expect(lateral.getByRole('heading', { level: 2, name: 'Como funciona' })).toBeVisible();
    await expect(async () => {
      const a = (await page.getByTestId('secao-excecoes').getByTestId('cartao').boundingBox())!;
      const b = (await lateral.getByTestId('cartao').boundingBox())!;
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(2);
      expect(Math.abs(a.y + a.height - (b.y + b.height))).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 5_000 });
  });
}
