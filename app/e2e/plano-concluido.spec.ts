import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PainelAluno, PastaDoAluno, PlanosDaPasta, VersaoDetalhe } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, SESSOES_COM_DIAS, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, simularApi } from './api-falsa';

/**
 * Plano concluído (pedido do Saraiva, 01/12; decisão de 02/12): na folha "Trocar de plano" o concluído aparece apagado
 * (título em `textoSuave`, sem vermelho nem opacidade, com o selo neutro "Concluído"). Só leitura vale apenas para o
 * plano escolhido que não é o `atual`: a pasta concluída que ainda é a `atual` (planos novos em rascunho) segue
 * funcional no treino e na mobilidade. Só dados fictícios. Com `CAPTURAS=<pasta>`, guarda as telas.
 */
const MOBILIDADE: VersaoDetalhe<ConteudoMobilidadeApi> = {
  id: 'm0000000-0000-4000-8000-000000000001', planoId: 'm0000000-0000-4000-8000-000000000002', numero: 1, titulo: 'Mobilidade',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: { orientacoes: null, secoes: [{ uid: 'sec', titulo: 'Quadril', itens: [{ uid: 'gato', nome: 'Gato e vaca fictício', prescricao: '10 repetições', videoUrl: null }] }] },
};

const pasta = (n: string, titulo: string, atual: boolean, concluida: boolean): PastaDoAluno => ({
  id: `f0000000-0000-4000-8000-00000000000${n}`, titulo, inicio: '2026-10-05', fim: '2026-11-01',
  concluidaEm: concluida ? '2026-10-18T12:00:00Z' : null, atual, temTreino: true, temDieta: true, temMobilidade: true,
});

async function abrir(page: Page, largura: number, escuro: boolean, pastas: PastaDoAluno[]) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, escuro ? 'ESCURO' : 'CLARO'] as const);
  await fixarHoje(page);
  const base = await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS);
  const treino = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo.treino;
  const planos: PlanosDaPasta = { pastaId: pastas[1]!.id, treino, dieta: dietaFalsa(2, 2).dieta, mobilidade: MOBILIDADE };
  return simularApi(page, {
    ...base,
    'GET /aluno/pastas': { corpo: pastas },
    'GET /aluno/pastas/{id}': { corpo: planos },
    'GET /aluno/dieta': { corpo: dietaFalsa(2, 2) },
    'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE } },
    'GET /aluno/mobilidade/registros': { corpo: [] },
  });
}

const capturar = async (page: Page, nome: string) => {
  const dir = process.env.CAPTURAS;
  if (!dir) return;
  await page.waitForTimeout(1000); // a entrada em cascata da lista termina antes da foto
  await page.screenshot({ path: `${dir}/${nome}.png`, fullPage: true });
};
const cor = (page: Page, texto: string) => page.getByText(texto, { exact: true }).first().evaluate((el) => getComputedStyle(el).color);

/** Nada de registro na tela: sem "Começar treino", sem link para a sessão e sem o ✓ da mobilidade. */
async function semRegistro(page: Page) {
  await expect(page.getByRole('button', { name: /^(Começar treino|Continuar)/ })).toHaveCount(0);
  await expect(page.locator('a[href*="/aluno/sessao/"]')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /feito em/ })).toHaveCount(0);
}

/** Registro disponível: começar o treino (link da divisão no celular, botão na tela larga) e o ✓ da mobilidade. */
async function comRegistro(page: Page, largura: number) {
  if (largura === 390) await expect(page.locator('a[href*="/aluno/sessao/"]').first()).toBeVisible();
  else await expect(page.getByRole('button', { name: 'Começar treino', exact: true })).toBeVisible();
  // No celular a aba Treino tem só o cartão da mobilidade (28/12); o ✓ fica em /aluno/mobilidade.
  if (largura === 390) await expect(page.getByRole('link', { name: 'Mobilidade, 0 de 1 feito hoje. Começar' })).toBeVisible();
  else await expect(page.getByRole('checkbox', { name: /^Gato e vaca fictício: não feito em/ })).toBeVisible();
  await expect(page.getByText(/só para consulta/)).toHaveCount(0);
}

for (const largura of [390, 1366]) {
  for (const escuro of [false, true]) {
    const sufixo = `${largura}-${escuro ? 'escuro' : 'claro'}`;

    test(`plano concluído que ainda é o atual: treino e mobilidade seguem funcionais (${sufixo})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, escuro, [pasta('1', 'Plano de outubro', true, true), pasta('2', 'Plano de setembro', false, true)]);

      await page.goto('/aluno/treino');
      await expect(page.getByText('Divisões da semana', { exact: true })).toBeVisible();
      await capturar(page, `treino-${sufixo}`);
      await comRegistro(page, largura);
      await expect(page.getByText('Você está vendo outro plano. Para registrar uma série, volte ao plano em uso.', { exact: true })).toHaveCount(0);

      await page.goto('/aluno/mobilidade');
      await expect(page.getByText('Gato e vaca fictício', { exact: true })).toBeVisible();
      await capturar(page, `mobilidade-${sufixo}`);
      await expect(page.getByRole('checkbox', { name: /^Gato e vaca fictício: não feito em/ })).toBeVisible();
      await expect(page.getByText(/só para consulta/)).toHaveCount(0);

      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test(`folha "Trocar de plano": concluído apagado e, escolhido (não atual), só leitura (${sufixo})`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrir(page, largura, escuro, [pasta('1', 'Plano de outubro', true, false), pasta('2', 'Plano de setembro', false, true)]);

      await page.goto('/aluno/treino');
      await expect(page.getByText('Divisões da semana', { exact: true })).toBeVisible();
      // No plano ativo em uso o registro continua: a referência positiva antes das ausências.
      await comRegistro(page, largura);

      await page.getByRole('button', { name: /^Plano em uso: / }).click();
      const concluido = page.getByRole('button', { name: 'Plano de setembro, concluído', exact: true });
      await expect(concluido).toBeVisible();
      await capturar(page, `folha-${sufixo}`);
      await expect(page.getByRole('button', { name: 'Plano de outubro, ativo, em uso', exact: true })).toBeVisible();
      await expect(concluido.getByText('Concluído', { exact: true })).toBeVisible();
      // Apagado pela cor do texto (`textoSuave`, a mesma do período), nunca vermelho nem opacidade.
      const corConcluido = await cor(page, 'Plano de setembro');
      expect(corConcluido).not.toBe(await cor(page, 'Plano de outubro'));
      const [r, g, b] = corConcluido.match(/\d+/g)!.map(Number);
      expect(r! - Math.max(g!, b!)).toBeLessThan(40); // nada de vermelho
      expect(await concluido.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');

      await concluido.click();
      await expect(page.getByText('Você está vendo outro plano. Para registrar uma série, volte ao plano em uso.', { exact: true })).toBeVisible();
      if (largura === 390) await expect(page.getByRole('link', { name: 'Mobilidade, Só para consulta.' })).toBeVisible();
      else await expect(page.getByText('Gato e vaca fictício', { exact: true })).toBeVisible();
      await capturar(page, `treino-outro-${sufixo}`);
      await semRegistro(page);
      if (largura === 390) {
        await page.getByRole('link', { name: 'Mobilidade, Só para consulta.' }).click();
        await expect(page.getByText('Gato e vaca fictício', { exact: true })).toBeVisible();
        await semRegistro(page);
      }

      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
