import { expect, test, type Page } from '@playwright/test';

import type { PainelAluno, SessoesConcluidasResponse } from '../src/api/tipos';
import { fazerSerie, fixarHoje, linhaFechada, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Execução do treino (pedidos 1 e 2 de 30/11, `docs/planos/execucao-e-fim-do-treino-30-11.md`): o resumo ao vivo fixo
 * abaixo do cabeçalho (Duração desde o "Começar treino", Volume e Séries, com o ⓘ do volume), que não rola com a lista, e
 * a nota do exercício ao lado do Descanso com a "Última vez" do exercício. Exercício fictício da biblioteca ("x1") com três
 * WS; relógio em segunda, 19/10/2026, 12:00. Capturas com `E2E_CAPTURAS`: `<base>/execucao-<caso>-<largura>-<tema>.png`.
 */
const LISTA = '/aluno/sessao/sx?data=2026-10-19';
const BASE = process.env.E2E_CAPTURAS;
type Tema = 'ESCURO' | 'CLARO';

async function abrir(page: Page, largura: number, tema: Tema = 'ESCURO') {
  // Na tela larga, uma janela baixa: a lista do dia em colunas e a coluna das séries precisam rolar para o teste do "fixo".
  await page.setViewportSize({ width: largura, height: largura < 600 ? 844 : 560 });
  await fixarHoje(page);
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [ALUNO.id, { tema, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
  // Seis exercícios: a lista do dia rola no celular e na tela larga.
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 6)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste' };
  const base = await sessaoDeAlunoComTreino(page, sessoes);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  return simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': { corpo: { ...painel, ultimasCargas: { x1: { carga: 60, repeticoes: 10, data: '2026-10-16' } } } },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } satisfies SessoesConcluidasResponse },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [{ exercicioId: 'x1', data: '2026-10-16', texto: 'Banco no furo 4' }] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'POST /aluno/notas-de-exercicio': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
}

const resumo = (page: Page) => page.getByTestId('resumo-ao-vivo');
async function capturar(page: Page, caso: string, largura: number, tema: Tema) {
  if (!BASE) return;
  await page.waitForTimeout(300); // a barra de baixo termina de entrar ou sair antes da foto
  await page.screenshot({ path: `${BASE}/execucao-${caso}-${largura}-${tema.toLowerCase()}.png` });
}

/** Rola a área do conteúdo (a `Tela`, não a janela) e confere que o resumo ficou onde estava e o conteúdo andou. */
async function resumoFixoAoRolar(page: Page, conteudo: ReturnType<Page['getByText']>) {
  await expect(conteudo).toBeVisible();
  const antes = (await caixaParada(resumo(page)))!;
  const conteudoAntes = (await caixaParada(conteudo))!;
  await page.mouse.move(antes.x + antes.width / 2, antes.y + antes.height + 200);
  await page.mouse.wheel(0, 400);
  await expect.poll(async () => (await conteudo.boundingBox())?.y ?? conteudoAntes.y).toBeLessThan(conteudoAntes.y - 50);
  const depois = (await caixaParada(resumo(page)))!;
  expect(Math.abs(depois.y - antes.y)).toBeLessThan(1);
  await expect(resumo(page)).toBeInViewport();
}

for (const largura of [390, 1280]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`resumo fixo, "Começar treino" e nota com "Última vez" (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
      const api = await abrir(page, largura, tema);
      await page.goto(LISTA);

      // Antes de começar: nada contado, o resumo já está no topo.
      await expect(page.getByLabel('Duração do treino: ainda não começou', { exact: true })).toBeVisible();
      await expect(page.getByLabel('0 séries feitas', { exact: true })).toBeVisible();
      // A referência é o último exercício da lista (na tela larga o apoio à esquerda gruda e não anda).
      const ultimo = page.getByRole('link', { name: /Exercício sxe6/ }).first();
      // A tela larga mede a área e só então passa de uma coluna para as colunas: espera a troca antes de medir.
      if (largura > 600) await expect.poll(async () => (await ultimo.boundingBox())?.width ?? Infinity).toBeLessThan(700);
      await resumoFixoAoRolar(page, ultimo);
      await capturar(page, 'lista-rolada', largura, tema);

      // "Começar treino" grava o início: a duração conta a partir dele, sem série marcada.
      await page.mouse.wheel(0, -2000);
      await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
      await expect(page.getByLabel('Duração do treino: menos de 1 minuto', { exact: true })).toBeVisible();
      await page.clock.setFixedTime(new Date('2026-10-19T12:04:10-03:00'));
      await expect(page.getByLabel('Duração do treino: 4 minutos', { exact: true })).toBeVisible();
      await expect(resumo(page).getByText('4:10', { exact: true })).toBeVisible();

      // Carga de trabalho com registro anterior (60 kg em 16/10): minimizada numa linha, que abre e fecha.
      const minimizada = page.getByRole('button', { name: 'Carga de trabalho de hoje, 60 quilos, igual a 16 de outubro, expandir para alterar', exact: true });
      await expect(minimizada).toBeVisible();
      await expect(minimizada).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByText('igual a 16/10', { exact: true })).toBeVisible();
      await capturar(page, 'carga-minimizada', largura, tema);
      await minimizada.click();
      const campoDaBase = page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true });
      await expect(campoDaBase).toBeVisible();
      await capturar(page, 'carga-expandida', largura, tema);
      const minimizar = page.getByRole('button', { name: 'Minimizar a carga de trabalho de hoje', exact: true });
      await minimizar.click();
      await expect(minimizada).toBeVisible();


      // Volume e séries na hora, a cada ✓. Digita 60 × 10 por cima das sugestões (61 kg da progressão, 8 reps), que já habilitam o ✓.
      await page.getByRole('textbox', { name: /^Carga da série 1, em / }).fill('60');
      await page.getByRole('textbox', { name: 'Repetições da série 1', exact: true }).fill('10');
      await fazerSerie(page, 1, '60', '10');
      await expect(page.getByLabel('Volume: 600 kg', { exact: true })).toBeVisible();
      await expect(page.getByLabel('1 série feita', { exact: true })).toBeVisible();

      // ⓘ do volume: nome próprio, abre pelo teclado e pelo toque.
      const info = page.getByRole('button', { name: 'Como o volume é contado', exact: true });
      await info.click();
      await expect(page.getByText('Volume = carga × repetições das séries de trabalho feitas. Aquecimento, feeder e exercícios sem carga não entram.').last()).toBeVisible();
      await capturar(page, 'exercicio-info', largura, tema);
      await page.keyboard.press('Escape');

      // Nota: campo logo abaixo, com foco e a última vez apagada dentro.
      await page.getByRole('button', { name: 'Adicionar nota de Supino de teste', exact: true }).click();
      const campo = page.getByRole('textbox', { name: 'Adicione uma nota sobre este exercício', exact: true });
      await expect(campo).toBeFocused();
      await expect(campo).toHaveAttribute('placeholder', 'Última vez: Banco no furo 4');
      await expect(page.getByText('0/300', { exact: true })).toBeVisible();
      await capturar(page, 'nota-vazia', largura, tema);
      await campo.fill('Pegada fechada, cotovelo ok');
      await expect(page.getByText('27/300', { exact: true })).toBeVisible();
      // Sair do campo salva; o "Salvar" ao lado faz o mesmo (conferido mais abaixo).
      await campo.blur();
      await expect(page.getByRole('button', { name: 'Editar nota de Supino de teste', exact: true })).toBeVisible();
      await expect(page.getByText('Nota ✓', { exact: true })).toBeVisible();
      const gravada = page.getByRole('button', { name: 'Sua nota: Pegada fechada, cotovelo ok', exact: true });
      await expect(gravada).toBeVisible();
      await capturar(page, 'nota-gravada', largura, tema);

      // Toque na nota reabre para editar; apagar o texto apaga a nota.
      await gravada.click();
      await expect(campo).toHaveValue('Pegada fechada, cotovelo ok');
      await campo.fill('');
      await page.getByRole('button', { name: 'Salvar nota', exact: true }).click();
      await expect(campo).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Adicionar nota de Supino de teste', exact: true })).toBeVisible();
      await expect(gravada).toHaveCount(0);

      // No topo do exercício o resumo também não rola (referência na coluna das séries, que é a que rola na tela larga).
      // A série 3 é uma linha fechada da sanfona (a 2 é a aberta).
      await resumoFixoAoRolar(page, linhaFechada(page, 3));

      // Outra carga hoje (no fim, para não mudar as sugestões das séries acima): minimizada com o valor novo e "alterado hoje".
      await minimizada.click();
      await campoDaBase.fill('65');
      await minimizar.click();
      await expect(page.getByRole('button', { name: 'Carga de trabalho de hoje, 65 quilos, alterado hoje, expandir para alterar', exact: true })).toBeVisible();
      await page.mouse.wheel(0, -2000);
      await capturar(page, 'carga-alterada', largura, tema);

      // Sem registro anterior a carga de trabalho abre aberta, como antes (o rodapé da série aberta também pode dizê-lo).
      await page.goto('/aluno/sessao/sx/sxe2?data=2026-10-19');
      await expect(page.getByText('Sem registro anterior', { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Carga de trabalho de hoje, em quilos', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /expandir para alterar$/ })).toHaveCount(0);
      await capturar(page, 'carga-sem-registro', largura, tema);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

/**
 * Bug de 04/12 (Android): o balão do ⓘ do volume abria POR TRÁS do título do exercício. O `toBeVisible` não pega isso (o
 * elemento existe e tem caixa): aqui o balão é conferido por oclusão, pelo elemento que está no topo em cada ponto dele,
 * inclusive sobre o título e o conteúdo logo abaixo do topo. Fecha com toque fora e com o Esc.
 */
for (const largura of [390, 1280]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`ⓘ do volume no exercício: balão legível por cima de tudo (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
      const api = await abrir(page, largura, tema);
      await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
      await expect(page.getByRole('heading', { name: 'Supino de teste', level: 1 })).toBeVisible();
      await capturar(page, 'info-antes', largura, tema);

      await page.getByRole('button', { name: 'Como o volume é contado', exact: true }).click();
      const balao = page.getByText('Volume = carga × repetições das séries de trabalho feitas. Aquecimento, feeder e exercícios sem carga não entram.').last();
      await expect(balao).toBeVisible();
      // O balão (portal, PR #360) nasce transparente no canto para se medir e só então vai para o lugar: medir antes disso
      // pegaria a caixa provisória.
      await expect(page.locator('[data-balao]')).toHaveCSS('opacity', '1');
      // O balão desce sobre a região do conteúdo: o teste só vale se ele realmente cobre a área do título. Medido de novo até
      // valer: a tela larga pode ainda estar trocando para as colunas, e o título some da caixa por um quadro.
      await expect(async () => {
        const caixa = await balao.boundingBox();
        const titulo = await page.getByRole('heading', { name: 'Supino de teste', level: 1 }).boundingBox();
        expect(caixa).not.toBeNull();
        expect(titulo).not.toBeNull();
        expect(caixa!.y + caixa!.height).toBeGreaterThan(titulo!.y);
      }).toPass({ timeout: 10_000 });

      // Pontos do texto do balão: o que está no topo de cada um tem de ser o próprio balão, nunca o conteúdo de baixo.
      const cobertos = await balao.evaluate((no) => {
        const r = no.getBoundingClientRect();
        const pontos = [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5], [0.5, 0.2], [0.5, 0.8]];
        return pontos.filter(([fx, fy]) => {
          const topo = document.elementFromPoint(r.left + r.width * fx!, r.top + r.height * fy!);
          return !topo || !no.contains(topo);
        }).length;
      });
      expect(cobertos).toBe(0);
      await capturar(page, 'info-depois', largura, tema);

      // Toque fora fecha (no celular e no PC); Esc também.
      await page.mouse.click(5, 400);
      await expect(balao).toBeHidden();
      await page.getByRole('button', { name: 'Como o volume é contado', exact: true }).click();
      await expect(balao).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(balao).toBeHidden();
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

test('"Continuar" não reinicia a duração', async ({ page }) => {
  await abrir(page, 390);
  await page.goto(LISTA);
  await page.getByRole('button', { name: 'Começar treino', exact: true }).click();
  await fazerSerie(page, 1, '60', '10');
  await page.clock.setFixedTime(new Date('2026-10-19T12:10:00-03:00'));
  await page.goto(LISTA);
  await page.getByRole('button', { name: /^Continuar: / }).click();
  await expect(page.getByLabel('Duração do treino: 10 minutos', { exact: true })).toBeVisible();
});

test('chave desligada: sem resumo e sem nota', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixarHoje(page);
  const sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)];
  sessoes[0]!.exercicios[0] = { ...sessoes[0]!.exercicios[0]!, exercicioId: 'x1', nome: 'Supino de teste' };
  const api = await simularApi(page, await sessaoDeAlunoComTreino(page, sessoes));
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
  await expect(page.getByRole('heading', { name: 'Supino de teste', level: 1 })).toBeVisible();
  await expect(resumo(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /nota de Supino/ })).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
