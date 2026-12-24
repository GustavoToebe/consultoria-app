import { expect, test, type Page } from '@playwright/test';
import type { Receita } from '../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

// Rodapé da `ui/Folha` (A3 de 21/12): nas folhas "Técnicas do catálogo" e "Colar treino" a ajuda do rodapé, a ação e o
// motivo da ação indisponível ficavam colados e o rodapé parecia cortado. Dados fictícios, API simulada.
const ID_METODOLOGIA = 'm0000000-0000-4000-8000-000000002101';
const ID_PLANO = 'm0000000-0000-4000-8000-000000002102';
const TEMAS = ['CLARO', 'ESCURO'] as const;
// A altura baixa (notebook de 720, celular de 667) é onde um rodapé de três linhas seria cortado pelo teto de 90%/88%.
const CASOS = [
  ...TEMAS.flatMap((tema) => [{ largura: 390, altura: 844, tema }, { largura: 1280, altura: 900, tema }]),
  { largura: 390, altura: 667, tema: 'CLARO' as const }, { largura: 1280, altura: 720, tema: 'CLARO' as const },
];

async function abrirModelo(page: Page, largura: number, altura: number, tema: (typeof TEMAS)[number], modelo: Receita) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript(([id, prefs]) => localStorage.setItem(`treinos:${id}:preferencias`, prefs),
    [TREINADOR.id, JSON.stringify({ tema, contraste: 'PADRAO' })] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /exercicios': { corpo: [] },
    // O dicionário do "Colar treino", carregado ao abrir a folha.
    'GET /importacoes/assistidas/apelidos': { corpo: [] },
    'GET /receitas': (_p, route) => json(route, [modelo]),
    [`GET /receitas/${modelo.id}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(`/treinador/planejamento/modelo/${modelo.id}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  return api;
}

const receita = (id: string, tipo: Receita['tipo'], nome: string, conteudo: unknown): Receita =>
  ({ id, tipo, origem: 'CONSULTORIA', nome, descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo });

/** Onde as letras do texto estão (o `Range` mede o texto, não a caixa do bloco, que estica na largura). */
function caixaDoTexto(page: Page, texto: string) {
  return page.getByText(texto, { exact: true }).evaluate((e) => {
    const faixa = document.createRange();
    faixa.selectNodeContents(e);
    const r = faixa.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  });
}

/** O rodapé inteiro está dentro do painel e da janela (nada cortado embaixo). */
async function rodapeInteiro(page: Page) {
  return page.evaluate(() => {
    const rodape = document.querySelector<HTMLElement>('[data-rodape-da-folha]');
    const painel = rodape?.parentElement;
    if (!rodape || !painel) return false;
    const r = rodape.getBoundingClientRect();
    const p = painel.getBoundingClientRect();
    const filhos = [...rodape.querySelectorAll<HTMLElement>('*')].map((e) => e.getBoundingClientRect()).filter((c) => c.height > 0);
    return r.bottom <= p.bottom + 0.5 && r.bottom <= window.innerHeight + 0.5 && filhos.every((c) => c.bottom <= r.bottom + 0.5 && c.right <= r.right + 0.5);
  });
}

for (const { largura, altura, tema } of CASOS) {
  test(`técnicas do catálogo: nota, ação e motivo separados no rodapé (${largura}x${altura}, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
    const metodologia = receita(ID_METODOLOGIA, 'METODOLOGIA', 'Metodologia fictícia', structuredClone(CONFIGURACAO_PADRAO));
    const api = await abrirModelo(page, largura, altura, tema, metodologia);
    await page.getByRole('button', { name: 'Adicionar técnica', exact: true }).click();
    await page.getByRole('button', { name: /^Da lista/ }).click();
    const dialogo = page.getByRole('dialog', { name: 'Técnicas do catálogo' });
    await expect(dialogo).toBeVisible();
    const nota = 'AMRAP, cadência e isometria já são campos da série e do exercício';
    const motivo = 'Marque ao menos um item.';
    await expect(dialogo.getByText(motivo, { exact: true })).toBeVisible();
    // A nota é a situação do rodapé: à esquerda da ação no PC (a ação na ponta direita), acima dela no celular.
    const cNota = await caixaDoTexto(page, nota);
    const cMotivo = await caixaDoTexto(page, motivo);
    const botao = (await caixaParada(dialogo.getByRole('button', { name: /^Adicionar \(0\)/ })))!;
    const rodape = (await caixaParada(page.locator('[data-rodape-da-folha]')))!;
    if (largura < 768) {
      expect(cNota.y + cNota.height).toBeLessThanOrEqual(botao.y);
      // O motivo fica mais perto do próprio botão do que a nota fica dele (P5: o motivo é do botão).
      expect(cMotivo.y - (botao.y + botao.height)).toBeLessThanOrEqual((botao.y - (cNota.y + cNota.height)) / 2 + 0.5);
    } else {
      expect(cNota.x + cNota.width).toBeLessThanOrEqual(botao.x);
      expect(Math.abs(rodape.x + rodape.width - 16 - (botao.x + botao.width))).toBeLessThanOrEqual(1);
      expect(Math.abs(cMotivo.x + cMotivo.width - (botao.x + botao.width))).toBeLessThanOrEqual(1);
    }
    expect(await rodapeInteiro(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`tecnicas-${largura}x${altura}-${tema.toLowerCase()}.png`) });
    expect(api.naoTratadas).toEqual([]);
  });

  test(`trazer pronto: ação e motivo inteiros no rodapé (${largura}x${altura}, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
    const plano = receita(ID_PLANO, 'PLANO_TREINO', 'Semana fictícia', {
      objetivo: null, orientacoes: null, sessoes: [],
      metodologia: { id: null, nome: 'Metodologia fictícia', configuracao: structuredClone(CONFIGURACAO_PADRAO) },
    });
    const api = await abrirModelo(page, largura, altura, tema, plano);
    await page.getByRole('button', { name: 'Trazer pronto', exact: true }).first().click();
    const dialogo = page.getByRole('dialog', { name: 'Trazer treino pronto' });
    await expect(dialogo.getByText('Cole o texto primeiro.', { exact: true })).toBeVisible();
    const motivo = await caixaDoTexto(page, 'Cole o texto primeiro.');
    const trazer = (await caixaParada(dialogo.getByRole('button', { name: 'Conferir', exact: true })))!;
    const cancelar = (await caixaParada(dialogo.getByRole('button', { name: 'Cancelar', exact: true })))!;
    // 22/12: o motivo fica à esquerda, na linha dos botões (embaixo do botão ele aumentava o rodapé); no celular, acima deles.
    if (largura < 768) expect(motivo.y + motivo.height).toBeLessThanOrEqual(Math.min(trazer.y, cancelar.y));
    else {
      expect(motivo.x + motivo.width).toBeLessThanOrEqual(cancelar.x);
      expect(Math.abs((motivo.y + motivo.height / 2) - (trazer.y + trazer.height / 2))).toBeLessThanOrEqual(1);
    }
    expect(await rodapeInteiro(page)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`colar-treino-${largura}x${altura}-${tema.toLowerCase()}.png`) });
    expect(api.naoTratadas).toEqual([]);
  });
}
