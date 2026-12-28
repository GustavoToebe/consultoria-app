import { readFileSync, existsSync } from 'node:fs';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, Receita, RegistroMobilidadeEnvio, RegistroMobilidadeFeito, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Prancha do redesenho da Mobilidade do aluno (04/12, `docs/planos/mobilidade-aluno-redesenho.md`): o mesmo roteiro antes e
 * depois (um item marcado; um bloco inteiro marcado), em 390 claro e escuro, 390 areia, 1280 e 1920 claro, o estado sem
 * marcar (fora do período) e o treino do dia em 390 para a comparação lado a lado. Só roda com `CAPTURAS_PASTA=<pasta>`;
 * `CAPTURAS_PREFIXO` (`antes` | `depois`, padrão `depois`) dá o nome. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const PREFIXO = process.env.CAPTURAS_PREFIXO ?? 'depois';
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const VERSAO = 'm0000000-0000-4000-8000-0000000000a1';
const VIDEO = 'https://youtu.be/exemploFict';

const CONTEUDO: ConteudoMobilidadeApi = {
  orientacoes: 'Faça a mobilidade antes do treino, sem pressa e respirando fundo em cada posição. Se sentir dor (não só '
    + 'desconforto), pare o item e me avise pelo WhatsApp. Nos dias sem treino, faça pelo menos o bloco de quadril e a respiração.',
  secoes: [
    { uid: 'aq', titulo: 'Aquecimento', itens: [
      { uid: 'gato', nome: 'Gato e vaca', prescricao: '10 a 12 lentas', videoUrl: VIDEO, observacao: 'Solte o ar ao arredondar as costas.' },
      { uid: 'toracica', nome: 'Rotação torácica', prescricao: '2 × 8 cada lado', videoUrl: null },
      { uid: 'circulos', nome: 'Círculos de quadril', prescricao: '', videoUrl: null },
    ] },
    { uid: 'qd', titulo: 'Quadril', itens: [
      { uid: 'noventa', nome: 'Noventa-noventa', prescricao: '2 × 30s cada lado', videoUrl: VIDEO },
      { uid: 'lunge', nome: 'Lunge com rotação', prescricao: '2 × 6 cada lado', videoUrl: null, observacao: 'Joelho de trás no chão, sem pressa.' },
    ] },
    { uid: 'rp', titulo: 'Respiração', itens: [{ uid: 'resp', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] },
  ],
};

const mobilidade = (inicio = '2026-10-05'): VersaoDetalhe<ConteudoMobilidadeApi> => ({
  id: VERSAO, planoId: 'm0000000-0000-4000-8000-0000000000a2', numero: 1, titulo: 'Mobilidade de outubro',
  inicio, fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z', conteudo: CONTEUDO,
});

// Dias anteriores com algo feito (o ✓ dos chips): 17/10 com um item, 18/10 com tudo.
const DO_SERVIDOR: RegistroMobilidadeFeito[] = [
  { planoVersaoId: VERSAO, secaoUid: 'aq', itemUid: 'gato', data: '2026-10-17', feito: true },
  ...CONTEUDO.secoes.flatMap((s) => s.itens.map((i) => ({ planoVersaoId: VERSAO, secaoUid: s.uid, itemUid: i.uid, data: '2026-10-18', feito: true }))),
];

type Tema = 'claro' | 'escuro' | 'areia';
const TEMA_DO_APP = { claro: 'CLARO', escuro: 'ESCURO', areia: 'AREIA' } as const;

async function preparar(page: Page, largura: number, tema: Tema) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura >= 1920 ? 1080 : 800 });
  await fixarHoje(page);
  await page.addInitScript(([u, prefs]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify(prefs)),
    [ALUNO.id, { tema: TEMA_DO_APP[tema], contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
}

async function abrirMobilidade(page: Page, largura: number, tema: Tema, inicio?: string) {
  await preparar(page, largura, tema);
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/mobilidade': { corpo: { mobilidade: mobilidade(inicio) } },
    'GET /aluno/mobilidade/registros': { corpo: DO_SERVIDOR },
    'POST /aluno/mobilidade/registros': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto('/aluno/mobilidade');
  await expect(page.getByRole('heading', { name: 'Mobilidade', level: 1, exact: true })).toBeVisible();
}

/** A janela cresce até não sobrar rolagem e a foto pega a página inteira (o `fullPage` não vê a rolagem interna do RN web). */
async function capturar(page: Page, nome: string) {
  const largura = page.viewportSize()!.width;
  const inicial = page.viewportSize()!.height;
  await page.waitForTimeout(400);
  for (let i = 0; i < 4; i++) {
    const altura = await page.evaluate(() => {
      const rolaveis = [document.documentElement, ...document.querySelectorAll('*')].filter((e) => e === document.documentElement || /(auto|scroll)/.test(getComputedStyle(e).overflowY));
      return window.innerHeight + Math.max(0, ...rolaveis.map((e) => e.scrollHeight - e.clientHeight));
    });
    const nova = Math.min(Math.max(altura, inicial), 6000);
    if (nova <= page.viewportSize()!.height + 1) break;
    await page.setViewportSize({ width: largura, height: nova });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${PASTA}/${nome}.png`, animations: 'disabled' });
}

const marcar = (page: Page, nome: string) => page.getByRole('checkbox', { name: `${nome}: não feito em hoje` }).click();

const CASOS: readonly (readonly [number, Tema])[] = [[390, 'claro'], [390, 'escuro'], [390, 'areia'], [1280, 'claro'], [1920, 'claro']];

for (const [largura, tema] of CASOS) {
  test(`captura ${PREFIXO}-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await abrirMobilidade(page, largura, tema);
    await marcar(page, 'Gato e vaca');
    await expect(page.getByText('1 de 6 feitos', { exact: true })).toBeVisible();
    await capturar(page, `${PREFIXO}-${largura}-${tema}-item-marcado`);
    await marcar(page, 'Noventa-noventa');
    await marcar(page, 'Lunge com rotação');
    await expect(page.getByText('3 de 6 feitos', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
    await capturar(page, `${PREFIXO}-${largura}-${tema}-bloco-completo`);
  });
}

test(`captura ${PREFIXO}-390-claro-sem-marcar`, async ({ page }) => {
  test.skip(!PASTA, 'sem CAPTURAS_PASTA');
  // Começa depois de hoje: nenhum dia para marcar (o aviso no lugar da contagem e dos chips).
  await abrirMobilidade(page, 390, 'claro', '2026-10-25');
  await capturar(page, `${PREFIXO}-390-claro-sem-marcar`);
});

/** O treino do dia (segunda, 19/10) em 390 e, se a mobilidade "depois" do mesmo tema já existe, a prancha lado a lado. */
for (const tema of ['claro', 'escuro'] as const) {
  test(`captura treino do dia 390 ${tema} e lado a lado`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    await preparar(page, 390, tema);
    await simularApi(page, { ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sa', 'Peito e tríceps', 1, 4)])) });
    await page.goto('/aluno/sessao/sa?data=2026-10-19');
    await expect(page.getByRole('button', { name: 'Começar treino', exact: true })).toBeVisible();
    await capturar(page, `treino-dia-390-${tema}`);
    const mob = `${PASTA}/depois-390-${tema}-bloco-completo.png`;
    if (!existsSync(mob)) return;
    const uri = (arquivo: string) => `data:image/png;base64,${readFileSync(arquivo).toString('base64')}`;
    await page.setViewportSize({ width: 390 * 2 + 72, height: 900 });
    await page.setContent(`<html><body style="margin:0;padding:24px;background:#888;font:600 16px system-ui;display:flex;gap:24px;align-items:flex-start">
      <figure style="margin:0"><figcaption style="padding-bottom:8px">Mobilidade (depois)</figcaption><img src="${uri(mob)}" width="390"></figure>
      <figure style="margin:0"><figcaption style="padding-bottom:8px">Treino do dia</figcaption><img src="${uri(`${PASTA}/treino-dia-390-${tema}.png`)}" width="390"></figure>
    </body></html>`);
    await page.screenshot({ path: `${PASTA}/lado-a-lado-390-${tema}.png`, fullPage: true });
  });
}

/** A mesma peça na prévia do treinador ("Ver como o aluno vê" do modelo): sem ✓ nem progresso, só o visual novo das linhas. */
test(`captura ${PREFIXO}-previa-do-treinador-1920-claro`, async ({ page }) => {
  test.skip(!PASTA, 'sem CAPTURAS_PASTA');
  const MODELO_ID = 'r0000000-0000-4000-8000-0000000000a3';
  const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia', descricao: null, conteudo: CONTEUDO, ordem: 0, pastaId: null, versao: 1 };
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript((u) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: 'CLARO' })), TREINADOR.id);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 404 }));
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await page.getByRole('button', { name: /Ver como o aluno vê/ }).first().click();
  await expect(page.getByTestId('previa-da-mobilidade')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${PASTA}/${PREFIXO}-previa-do-treinador-1920-claro.png` });
});
