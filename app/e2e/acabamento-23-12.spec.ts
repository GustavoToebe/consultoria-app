import { expect, test, type Locator, type Page } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { abrirEditor } from './editor-questionario.dados';
import { CONVITE, MEMBROS, prepararEquipe } from './equipe-dados';
import { estadoFinanceiro, LEMBRETES_PADRAO, rotasDoFinanceiro, sessaoComFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Acabamento visual que ficou para trás (23/12, `docs/planos/acabamento-visual-23-12.md`): salvar os Lembretes não move a
 * página, "Salvar como receita" inteiro no celular, a pergunta sem resposta com contorno visível e a coluna fixa ao lado da
 * lista sem o topo cortado no fim da rolagem. Só dados fictícios. Capturas com `E2E_CAPTURAS`: `<base>/<caso>-<largura>-<tema>.png`.
 */
const capturar = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
};
const comTema = (page: Page, tema: string, extra: object = {}) =>
  page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify({ tema, ...extra })] as const);
const caixa = async (l: Locator) => {
  const c = await caixaParada(l);
  if (!c) throw new Error('elemento sem caixa');
  return c;
};

const LARGURAS = [[390, 844], [1280, 900]] as const;

for (const tema of ['ESCURO', 'CLARO'] as const) for (const [largura, altura] of LARGURAS) {
  const sufixo = `${largura}-${tema.toLowerCase()}`;

  test(`Lembretes: salvar mantém a página onde estava e segue o que foi salvo (${sufixo})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await fixarHoje(page);
    await comTema(page, tema);
    const estado = estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 } });
    const { pedidos, errosDaPagina } = await simularApi(page, { ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estado) });
    await page.goto('/treinador/financeiro?aba=lembretes');
    const noDia = page.getByRole('switch', { name: 'No dia do vencimento' });
    await expect(noDia).toBeVisible();
    const antes = await noDia.isChecked();
    await noDia.click();
    const salvar = page.getByRole('button', { name: 'Salvar', exact: true });
    await expect(salvar).toBeVisible();
    const y = (await caixa(noDia)).y;
    await salvar.click();
    await expect(page.getByText('Lembretes salvos.', { exact: true })).toBeVisible();
    await expect(page.getByText('Alterações não salvas', { exact: true })).toHaveCount(0);
    await expect(noDia).toBeChecked({ checked: !antes });
    // O salto vinha do foco no botão: o navegador rolava pela altura reservada para o próprio rodapé.
    await page.waitForTimeout(500);
    expect(Math.abs((await caixa(noDia)).y - y)).toBeLessThanOrEqual(1);
    await capturar(page, `lembretes-salvos-${sufixo}`);
    // Salvar de novo manda a versão nova: o formulário não ficou com a antiga.
    await noDia.click();
    await salvar.click();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT').map((p) => (p.corpo as { versao: number }).versao)).toEqual([0, 1]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Questionário: Sim/Não e nota sem resposta têm contorno; com resposta, só a escolhida (${sufixo})`, async ({ page }) => {
    await abrirEditor(page, { qual: 'atualizacao', largura, tema });
    await page.getByRole('tab', { name: 'Prévia' }).click();
    const borda = (l: Locator) => l.evaluate((el) => getComputedStyle(el).borderTopColor);
    const forte = await borda(page.getByRole('textbox', { name: /^Como prefere ser chamado/ }).last());
    const simNao = page.getByRole('radiogroup', { name: 'Tem filhos?' });
    const nota = page.getByRole('radiogroup', { name: 'Disposição no dia a dia' });
    const [sim, zero, sete] = [simNao.getByRole('radio', { name: 'Sim' }), nota.getByRole('radio', { name: '0 de 10', exact: true }), nota.getByRole('radio', { name: '7 de 10', exact: true })];
    await nota.scrollIntoViewIfNeeded();
    expect(await borda(simNao)).toBe(forte);
    expect(await borda(zero)).toBe(forte);
    await capturar(page, `questionario-sem-resposta-${sufixo}`);
    await sim.click();
    await sete.click();
    await expect.poll(() => borda(sim)).toBe(forte);
    await expect.poll(() => borda(sete)).toBe(forte);
    expect(await borda(simNao)).not.toBe(forte);
    expect(await borda(zero)).not.toBe(forte);
    await page.mouse.move(2, 2);
    await capturar(page, `questionario-respondido-${sufixo}`);
  });

  test(`Editor de treino: "Salvar como receita" inteiro dentro do cartão (${sufixo})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    await comTema(page, tema, { modoDoEditor: 'AVANCADO' });
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] } as Partial<EuResponse>)),
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /exercicios': { corpo: BIBLIOTECA },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, planoDetalhe(false)),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    await expect(page.getByText('Peito e tríceps', { exact: true }).first()).toBeVisible();
    const salvar = page.getByRole('button', { name: 'Salvar como receita de séries', exact: true });
    const abrir = page.getByRole('button', { name: `Editar ${BIBLIOTECA[0].nome}`, exact: true });
    await expect(salvar.or(abrir).first()).toBeVisible();
    if (await abrir.isVisible()) await abrir.click();
    await salvar.scrollIntoViewIfNeeded();
    // Nenhum ancestral que recorta (o cartão, a página) termina antes do botão.
    expect(await salvar.evaluate((el) => {
      const b = el.getBoundingClientRect();
      for (let p = el.parentElement; p; p = p.parentElement) {
        const c = p.getBoundingClientRect();
        if (getComputedStyle(p).overflowX !== 'visible' && (c.right < b.right || c.left > b.left)) return false;
      }
      return b.right <= window.innerWidth;
    })).toBe(true);
    await capturar(page, `salvar-como-receita-${sufixo}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('Equipe a 1920: no fim da rolagem a coluna fixa segue inteira, 16 px abaixo do alto', async ({ page }) => {
  const membros = Array.from({ length: 40 }, (_, i) => ({ ...MEMBROS[1], id: `m${i}`, nome: `Membro Fictício ${i}`, email: `m${i}@exemplo.test` }));
  const convites = Array.from({ length: 6 }, (_, i) => ({ ...CONVITE, id: `c${i}`, nome: `Convite Fictício ${i}` }));
  await prepararEquipe(page, 1920, 700, [...membros, ...convites]);
  await page.goto('/treinador/equipe?aba=membros');
  const coluna = page.getByTestId('lateral-dos-membros');
  await expect(coluna).toBeVisible();
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 20_000);
  await expect(page.getByText('Membro Fictício 39', { exact: true })).toBeInViewport();
  await expect.poll(async () => Math.round((await caixa(coluna)).y)).toBe(16);
  await capturar(page, 'equipe-fim-1920-escuro');
});
