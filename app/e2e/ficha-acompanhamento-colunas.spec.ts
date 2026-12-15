import { expect, test, type Locator, type Page } from '@playwright/test';

import { fixarHoje } from './aluno';
import { ACESSO_TOTAL, abrirRota } from './sem-faixa-vazia/base';
import { medirColunasQueAcabamCedo, SOBRA_MAXIMA_NA_BASE } from './sem-faixa-vazia/colunas';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import { apiDaFichaSemDados, apiDaFichaSemTreinoNaSemana } from './sem-faixa-vazia/dados-a/ficha-sem-dados';
import type { RespostasApi } from './api-falsa';

/**
 * Ficha do aluno › Acompanhamento (pedido do Gustavo de 11/12; `docs/planos/ficha-abas-sem-faixa-11-12.md`):
 * - as duas pilhas (2560 e 3440) com o vão padrão (24) entre os cartões de cada uma e Frequência e mobilidade abrindo a esquerda
 *   (15/12, regra do Gustavo, trocada: a diferença de altura fica no fim da pilha mais curta, nunca espalhada entre os cartões);
 * - nas larguras de uma coluna (390, 1280 e 1920) nenhuma coluna lado a lado acaba antes da base (a medida do guarda);
 * - estado vazio (Treinos concluídos, Recordes da semana, Evolução das respostas) sem faixa interna: o corpo do cartão
 *   nunca fica em branco, e o vazio (ícone e texto) fica no meio do espaço do corpo, esticado ou não.
 * Com o aluno cheio, o sem treino, recorde nem troca na semana (o caso do pedido) e o recém-cadastrado. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const eu = { permissoes: [...ACESSO_TOTAL, 'REGISTRO_REAGIR'] };
const LARGURAS = [390, 1280, 1920, 2560, 3440];
const CENARIOS: { nome: string; api: () => RespostasApi; vazios: string[]; pronta: string }[] = [
  { nome: 'com dados', api: apiDaFicha, vazios: [], pronta: 'Supino com halteres' },
  { nome: 'sem treino na semana', api: apiDaFichaSemTreinoNaSemana, vazios: ['Treinos concluídos', 'Recordes da semana'], pronta: 'Nenhum recorde nos últimos 7 dias.' },
  { nome: 'sem dados', api: apiDaFichaSemDados, vazios: ['Treinos concluídos', 'Recordes da semana', 'Evolução das respostas'], pronta: 'Nenhum recorde nos últimos 7 dias.' },
];
const TITULOS = ['Frequência e mobilidade', 'Evolução das respostas', 'Água', 'Treinos concluídos', 'Recordes da semana'];

const cartao = (page: Page, titulo: string) =>
  page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first();

/**
 * O corpo de um cartão (abaixo da faixa do título): em branco ou com o que desenha. `acima` e `abaixo` são o espaço entre a
 * faixa e o primeiro desenho do corpo e entre o último desenho e a base do cartão.
 */
async function corpoDoCartao(c: Locator) {
  return c.evaluate((el) => {
    const faixa = el.firstElementChild!.getBoundingClientRect();
    const caixa = el.getBoundingClientRect();
    const fim = caixa.bottom - parseFloat(getComputedStyle(el).borderBottomWidth);
    let topo = Infinity;
    let base = -Infinity;
    const marcar = (r: DOMRect) => {
      if (r.width <= 0 || r.height <= 0 || r.top < faixa.bottom - 1) return;
      topo = Math.min(topo, r.top);
      base = Math.max(base, r.bottom);
    };
    const andar = (no: Element) => {
      if (no.tagName.toLowerCase() === 'svg') { marcar(no.getBoundingClientRect()); return; }
      for (const filho of Array.from(no.childNodes)) {
        if (filho.nodeType === Node.TEXT_NODE && filho.textContent?.trim()) {
          const trecho = document.createRange();
          trecho.selectNodeContents(filho);
          marcar(trecho.getBoundingClientRect());
        } else if (filho.nodeType === Node.ELEMENT_NODE) andar(filho as Element);
      }
    };
    andar(el);
    const branco = Math.round(fim - faixa.bottom);
    return Number.isFinite(topo) ? { branco, acima: Math.round(topo - faixa.bottom), abaixo: Math.round(fim - base) } : { branco, acima: null, abaixo: null };
  });
}

for (const cenario of CENARIOS) {
  for (const largura of LARGURAS) {
    test(`${largura} px · ${cenario.nome}: vão padrão entre os cartões e o vazio não deixa faixa no cartão`, async ({ page }) => {
      const api = await abrirRota(page, { arquivo: '', nome: cenario.nome, caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=acompanhamento`, api: cenario.api(), preparar: fixarHoje, eu, pronta: cenario.pronta },
        { largura, altura: largura >= 2560 ? 1440 : 900, nome: '' }, false);
      await expect(page.getByText(cenario.pronta).first()).toBeVisible();
      for (const t of TITULOS) await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
      // Sem troca na semana, o cartão das Trocas não aparece (nada muda no que a tela mostra).
      await expect(page.getByRole('heading', { name: 'Trocas de exercício', exact: true })).toHaveCount(cenario.nome === 'com dados' ? 1 : 0);
      await page.waitForLoadState('networkidle');

      await expect(async () => {
        // A medida do guarda, na página inteira: nenhuma coluna lado a lado acaba mais de 24 px antes da base.
        expect(await medirColunasQueAcabamCedo(page)).toEqual([]);
        if (largura >= 2560) {
          const titulos = cenario.nome === 'com dados' ? [...TITULOS, 'Trocas de exercício'] : TITULOS;
          const caixas = await Promise.all(titulos.map(async (t) => ({ t, c: (await cartao(page, t).boundingBox())! })));
          const esquerda = Math.min(...caixas.map((x) => x.c.x));
          const colunas = [caixas.filter((x) => x.c.x <= esquerda + 1), caixas.filter((x) => x.c.x > esquerda + 1)];
          // Duas pilhas; Frequência e mobilidade no topo da esquerda.
          expect(colunas.every((c) => c.length > 0)).toBe(true);
          const freq = caixas.find((x) => x.t === 'Frequência e mobilidade')!.c;
          expect(freq.x).toBeLessThanOrEqual(esquerda + 1);
          expect(freq.y).toBeLessThanOrEqual(Math.min(...caixas.map((x) => x.c.y)) + 1);
          for (const c of colunas) {
            const ordem = [...c].sort((a, b) => a.c.y - b.c.y);
            for (let i = 1; i < ordem.length; i++) expect(Math.abs(ordem[i].c.y - (ordem[i - 1].c.y + ordem[i - 1].c.height) - 24), `vão entre ${ordem[i - 1].t} e ${ordem[i].t}`).toBeLessThanOrEqual(1);
          }
        }
      }).toPass({ timeout: 10_000 });

      // Estado vazio: o vazio do padrão (ícone e texto) no corpo, no meio do espaço dele; nunca o corpo em branco.
      for (const titulo of cenario.vazios) {
        const corpo = await corpoDoCartao(cartao(page, titulo));
        expect(corpo.acima, `${titulo}: corpo do cartão em branco (${corpo.branco} px)`).not.toBeNull();
        expect(Math.abs(corpo.acima! - corpo.abaixo!), `${titulo}: vazio fora do meio (${corpo.acima} px acima, ${corpo.abaixo} abaixo)`).toBeLessThanOrEqual(SOBRA_MAXIMA_NA_BASE);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}
