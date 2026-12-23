import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ErgogenicoDaBiblioteca, Exercicio } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, paginaDeExerciciosFalsa, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Biblioteca › Selecionar (tirar da biblioteca em lote) nas abas Exercícios, Alimentos e Outros: "Selecionar" ao lado do
 * "Novo ...", caixa por linha no lugar do lápis, barra fixa embaixo com a contagem, "Selecionar todos (N)" / "Limpar seleção",
 * "Cancelar" e "Tirar da biblioteca (N)", uma confirmação só e o `POST /…/inativar-em-lote` com os ids. Erro mantém a seleção;
 * busca limpa a marcação; sem a permissão de tirar, não há "Selecionar". Só dados fictícios.
 */
const exercicio = (i: number): Exercicio => ({
  id: `e${String(i).padStart(7, '0')}-0000-4000-8000-000000000000`, nome: `Elevação ${String(i).padStart(3, '0')}`, grupoMuscular: 'Ombro',
  equipamento: null, modalidade: 'LIVRE', videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null,
});
const alimento = (id: string, nome: string): Alimento => ({
  id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 100, proteina: 10, carboidrato: 10, gordura: 2, gramasPorUnidade: null,
  fonte: null, origem: 'PROPRIO', fatorCorrecao: null, fatorCoccao: null, grupo: null,
});
const outro = (id: string, nome: string, categoria: string | null): ErgogenicoDaBiblioteca => ({
  id, categoria, nome, principioAtivo: null, concentracao: null, apresentacao: null, observacao: null,
});

const PERMISSOES = [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR', 'ERGOGENICO_LER', 'ERGOGENICO_ALTERAR'];
const TEMAS = ['CLARO', 'ESCURO', 'AREIA'] as const;

interface Cenario {
  exercicios?: number;
  alimentos?: Alimento[];
  outros?: ErgogenicoDaBiblioteca[];
  permissoes?: string[];
  /** Status de erro dos POSTs em lote (nada sai da lista). */
  falhar?: number;
  tema?: (typeof TEMAS)[number];
}

/** API com a biblioteca mutável: o POST em lote tira os ids da lista, e a próxima consulta já vem sem eles. */
async function abrir(page: Page, caminho: string, c: Cenario = {}) {
  const exercicios = Array.from({ length: c.exercicios ?? 5 }, (_, i) => exercicio(i + 1));
  const alimentos = [...(c.alimentos ?? [])];
  const outros = [...(c.outros ?? [])];
  const lotes: { caminho: string; ids: string[] }[] = [];
  const consultas: string[] = [];
  if (c.tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, c.tema]);
  const lote = (lista: { id: string }[]): RespostasApi[string] => (pedido, route) => {
    const ids = (pedido.corpo as { ids: string[] }).ids;
    lotes.push({ caminho: pedido.caminho, ids });
    if (c.falhar) {
      const e = c.falhar === 404 ? erroApi(404, 'Um dos itens já não está na biblioteca. Atualize a lista e tente de novo.', 'NAO_ENCONTRADO')
        : erroApi(c.falhar, 'Erro inesperado. Tente de novo em instantes.');
      return json(route, e.corpo, e.status);
    }
    for (const id of ids) lista.splice(lista.findIndex((x) => x.id === id), 1);
    return route.fulfill({ status: 204 });
  };
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: c.permissoes ?? PERMISSOES })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios/pagina': paginaDeExerciciosFalsa(exercicios, consultas),
    'GET /exercicios': (_p, route) => json(route, exercicios),
    'GET /alimentos': (_p, route) => json(route, alimentos),
    'GET /ergogenicos': (_p, route) => json(route, outros),
    'GET /catalogo/grupos': { corpo: [] },
    'POST /exercicios/inativar-em-lote': lote(exercicios),
    'POST /alimentos/inativar-em-lote': lote(alimentos),
    'POST /ergogenicos/inativar-em-lote': lote(outros),
  });
  await page.goto(caminho);
  return { lotes, consultas, naoTratadas, errosDaPagina };
}

const barra = (page: Page, texto: string | RegExp) => page.getByText(texto, { exact: typeof texto === 'string' });
const caixa = (page: Page, nome: string) => page.getByRole('checkbox', { name: nome, exact: true });

/** Captura para o relatório, só com `E2E_CAPTURAS=<pasta fora do git>`. */
async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (pasta) await page.screenshot({ path: `${pasta}/${nome}.png` });
}

for (const [nome, largura, altura] of [['PC 1280', 1280, 900], ['celular 390', 390, 844]] as const) {
  test.describe(nome, () => {
    test.use({ viewport: { width: largura, height: altura } });

    test('Exercícios: marcar 3, cancelar a confirmação mantém, confirmar tira os 3 e sai do modo', async ({ page }) => {
      const { lotes, naoTratadas, errosDaPagina } = await abrir(page, '/treinador/biblioteca', { exercicios: 5 });
      await expect(page.getByRole('button', { name: 'Editar Elevação 001' })).toBeVisible();
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      // Na seleção o "Novo", o ⋯ e o lápis saem; cada linha ganha a caixa com o nome do item.
      await expect(page.getByRole('button', { name: 'Novo exercício' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Ações dos exercícios' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Editar Elevação/ })).toHaveCount(0);
      await expect(barra(page, 'Nenhum item marcado.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Tirar da biblioteca (0)' })).toBeDisabled();

      await caixa(page, 'Elevação 001').click();
      // Tocar no nome também marca.
      await page.getByText('Elevação 002', { exact: true }).click();
      await caixa(page, 'Elevação 005').click();
      await expect(caixa(page, 'Elevação 002')).toHaveAttribute('aria-checked', 'true');
      await expect(barra(page, '3 itens marcados')).toBeVisible();
      // A barra fica fora da rolagem: a última linha termina acima dela.
      await caixa(page, 'Elevação 005').scrollIntoViewIfNeeded();
      const ultima = (await caixaParada(caixa(page, 'Elevação 005')))!;
      const topoDaBarra = (await caixaParada(barra(page, '3 itens marcados')))!;
      expect(ultima.y + ultima.height).toBeLessThanOrEqual(topoDaBarra.y);

      await page.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Tirar 3 itens da biblioteca?' });
      await expect(painel.getByText('Os planos que já usam estes itens continuam com eles. Eles deixam de aparecer para novos planos e voltam a ficar disponíveis em Copiar do catálogo pronto.')).toBeVisible();
      await painel.getByRole('button', { name: 'Cancelar' }).click();
      await expect(painel).toHaveCount(0);
      await expect(barra(page, '3 itens marcados')).toBeVisible();
      expect(lotes).toEqual([]);

      await page.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await expect(page.getByText('3 itens saíram da biblioteca.')).toBeVisible();
      expect(lotes).toEqual([{ caminho: '/exercicios/inativar-em-lote', ids: [exercicio(1).id, exercicio(2).id, exercicio(5).id] }]);
      // Sai do modo e a lista volta sem os três.
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Novo exercício' })).toBeVisible();
      await expect(page.getByText('Elevação 003', { exact: true })).toBeVisible();
      for (const n of ['001', '002', '005']) await expect(page.getByText(`Elevação ${n}`, { exact: true })).toHaveCount(0);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Exercícios: "Selecionar todos" cobre todas as páginas até 200, mudar de página mantém e a busca limpa', async ({ page }) => {
      const { consultas, naoTratadas, errosDaPagina } = await abrir(page, '/treinador/biblioteca', { exercicios: 205 });
      await expect(page.getByText('Página 1 de 7 · 205 exercícios')).toBeVisible();
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await page.getByRole('button', { name: 'Selecionar todos (205)' }).click();
      await expect(barra(page, '200 itens marcados. Limite de 200 por vez.')).toBeVisible();
      expect(consultas.some((q) => q.includes('tamanho=200') && q.includes('pagina=0'))).toBe(true);
      await expect(page.getByRole('button', { name: 'Limpar seleção' })).toBeVisible();
      // No limite, marcar mais não muda nada; a página 7 (201 a 205) fica sem marca.
      await page.getByRole('button', { name: 'Próxima' }).click();
      await expect(caixa(page, 'Elevação 031')).toHaveAttribute('aria-checked', 'true');
      await expect(barra(page, '200 itens marcados. Limite de 200 por vez.')).toBeVisible();
      await page.getByRole('textbox', { name: 'Buscar exercício' }).fill('elevacao 01');
      await expect(barra(page, 'Nenhum item marcado.')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    for (const [status, mensagem] of [[404, 'Um dos itens já não está na biblioteca. Atualize a lista e tente de novo.'], [500, /Erro inesperado|Algo deu errado/]] as const) test(`Exercícios: erro ${status} da API mantém a seleção e a lista, com a mensagem do servidor`, async ({ page }) => {
      const { lotes, naoTratadas, errosDaPagina } = await abrir(page, '/treinador/biblioteca', { exercicios: 4, falhar: status });
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      for (const n of ['001', '002', '003']) await caixa(page, `Elevação ${n}`).click();
      await page.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await expect(page.getByRole('alert').getByText(mensagem)).toBeVisible();
      expect(lotes).toHaveLength(1);
      await expect(barra(page, '3 itens marcados')).toBeVisible();
      await expect(caixa(page, 'Elevação 001')).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('Elevação 001', { exact: true })).toBeVisible();
      // O aviso de erro (fica até fechar) não cobre a ação da barra.
      const tirar = page.getByRole('button', { name: 'Tirar da biblioteca (3)' });
      const caixaDoBotao = (await caixaParada(tirar))!;
      const alcancavel = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[role="button"]')?.textContent ?? '',
        [caixaDoBotao.x + caixaDoBotao.width / 2, caixaDoBotao.y + caixaDoBotao.height / 2]);
      expect(alcancavel).toContain('Tirar da biblioteca (3)');
      await capturar(page, `exercicios-erro-${status}-${largura}`);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Alimentos: selecionar todos e limpar; marcar 3 e tirar com o texto das dietas', async ({ page }) => {
      const lista = ['Aveia', 'Azeite', 'Castanha', 'Queijo'].map((n, i) => alimento(`a${i + 1}`, `${n} fictício`));
      const { lotes, naoTratadas, errosDaPagina } = await abrir(page, '/treinador/biblioteca?aba=alimentos', { alimentos: lista });
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Novo alimento' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Selecionar todos (4)' }).click();
      await expect(barra(page, '4 itens marcados')).toBeVisible();
      await page.getByRole('button', { name: 'Limpar seleção' }).click();
      await expect(barra(page, 'Nenhum item marcado.')).toBeVisible();
      for (const n of ['Aveia', 'Azeite', 'Queijo']) await caixa(page, `${n} fictício`).click();
      await capturar(page, `alimentos-3-marcados-claro-${largura}`);
      await page.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Tirar 3 itens da biblioteca?' });
      await expect(painel.getByText('As dietas que já usam estes alimentos continuam com os valores gravados. Eles deixam de aparecer para novas dietas e voltam a ficar disponíveis em Copiar do catálogo pronto.')).toBeVisible();
      await painel.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await expect(page.getByText('3 itens saíram da biblioteca.')).toBeVisible();
      expect(lotes).toEqual([{ caminho: '/alimentos/inativar-em-lote', ids: ['a1', 'a2', 'a4'] }]);
      await expect(page.getByRole('button', { name: 'Novo alimento' })).toBeVisible();
      await expect(page.getByText('Castanha fictício', { exact: true })).toBeVisible();
      await expect(page.getByText('Aveia fictício', { exact: true })).toHaveCount(0);
      // Busca limpa a marcação (e a marcação de 1 item tem o título no singular).
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await caixa(page, 'Castanha fictício').click();
      await page.getByRole('button', { name: 'Tirar da biblioteca (1)' }).click();
      await expect(page.getByRole('alertdialog', { name: 'Tirar 1 item da biblioteca?' })).toBeVisible();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
      await page.getByRole('textbox', { name: 'Buscar alimento' }).fill('cast');
      await expect(barra(page, 'Nenhum item marcado.')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Outros: "Selecionar todos" abre as categorias recolhidas e tira sem falar do catálogo', async ({ page }) => {
      const lista = [outro('o1', 'Cafeína', 'Estimulantes'), outro('o2', 'Melatonina', 'Sono'), outro('o3', 'Taurina', 'Estimulantes')];
      const { lotes, naoTratadas, errosDaPagina } = await abrir(page, '/treinador/biblioteca?aba=ergogenicos', { outros: lista });
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Novo item' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Selecionar todos (3)' }).click();
      await expect(barra(page, '3 itens marcados')).toBeVisible();
      for (const n of ['Cafeína', 'Melatonina', 'Taurina']) await expect(caixa(page, n)).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByText('2 itens · 2 marcados')).toBeVisible();
      await capturar(page, `outros-todos-marcados-claro-${largura}`);
      await page.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Tirar 3 itens da biblioteca?' });
      await expect(painel.getByText('As dietas que já usam estes itens continuam com o que foi gravado nelas. Eles deixam de aparecer na biblioteca.')).toBeVisible();
      await expect(painel.getByText(/catálogo/)).toHaveCount(0);
      await painel.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
      await expect(page.getByText('3 itens saíram da biblioteca.')).toBeVisible();
      expect(lotes).toEqual([{ caminho: '/ergogenicos/inativar-em-lote', ids: ['o1', 'o3', 'o2'] }]);
      await expect(page.getByText('Biblioteca vazia')).toBeVisible();
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem a permissão de tirar não há "Selecionar"; trocar de aba sai do modo', async ({ page }) => {
      const lista = [alimento('a1', 'Aveia fictício')];
      await abrir(page, '/treinador/biblioteca', {
        exercicios: 2, alimentos: lista, outros: [outro('o1', 'Cafeína', null)],
        permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'ERGOGENICO_LER'],
      });
      await expect(page.getByText('Elevação 001', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0);
      await page.getByRole('tab', { name: 'Alimentos' }).click();
      await expect(page.getByText('Aveia fictício', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0);
      await page.getByRole('tab', { name: 'Outros' }).click();
      await expect(page.getByRole('button', { name: /Sem categoria/ })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toHaveCount(0);
    });

    test('trocar de aba no meio da seleção tira a barra', async ({ page }) => {
      await abrir(page, '/treinador/biblioteca', { exercicios: 2, alimentos: [alimento('a1', 'Aveia fictício')] });
      await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
      await caixa(page, 'Elevação 001').click();
      await expect(barra(page, '1 item marcado')).toBeVisible();
      await page.getByRole('tab', { name: 'Alimentos' }).click();
      await expect(page.getByText('Aveia fictício', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Tirar da biblioteca/ })).toHaveCount(0);
      await page.getByRole('tab', { name: 'Exercícios' }).click();
      await expect(page.getByRole('button', { name: 'Selecionar', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Editar Elevação 001' })).toBeVisible();
    });

    test('capturas: seleção com 3 marcados e a confirmação, nos temas', async ({ page, browser }) => {
      test.skip(!process.env.E2E_CAPTURAS, 'só com E2E_CAPTURAS');
      test.setTimeout(180_000);
      await page.close();
      for (const tema of TEMAS) {
        const contexto = await browser.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-BR' });
        const p = await contexto.newPage();
        await abrir(p, '/treinador/biblioteca', { exercicios: 12, tema });
        await p.getByRole('button', { name: 'Selecionar', exact: true }).click();
        for (const n of ['002', '003', '005']) await caixa(p, `Elevação ${n}`).click();
        await expect(barra(p, '3 itens marcados')).toBeVisible();
        await capturar(p, `exercicios-3-marcados-${tema.toLowerCase()}-${largura}`);
        await p.getByRole('button', { name: 'Tirar da biblioteca (3)' }).click();
        await expect(p.getByRole('alertdialog')).toBeVisible();
        await capturar(p, `exercicios-confirmacao-${tema.toLowerCase()}-${largura}`);
        await contexto.close();
      }
    });
  });
}
