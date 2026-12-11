import path from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita, Refeicao } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/*
 * Soma parcial na lista de modelos de dieta e no Início do aluno (03/12): com algum item sem kcal a lista mostra a soma
 * dos que têm e o selo "parcial" (balão com os itens sem valor no mouse, no teclado e no toque); "—" só quando nenhum item
 * tem kcal. O Início do aluno só mostra kcal na web larga (o celular tem a linha compacta, sem número).
 * Capturas só com `CAPTURAS_PASTA=<pasta>` (`SO_CAPTURAR=1` pula as conferências, para gravar o "antes" no build antigo):
 * `modelo-<largura>-<claro|escuro>.png` e `inicio-aluno-<largura>-<claro|escuro>.png`. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
const SO_CAPTURAR = !!process.env.SO_CAPTURAR;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000003a1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000003a2';

const item = (uid: string, nome: string, kcal: number | null): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina: kcal === null ? null : 10, carboidrato: kcal === null ? null : 10, gordura: kcal === null ? null : 2, manual: false });
const refeicao = (uid: string, nome: string, horario: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const conteudo = (parcial: Partial<ConteudoDieta>): ConteudoDieta => ({
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: 3,
  refeicoes: [], variacoes: [], suplementacao: [], ergogenicos: null, ...parcial,
});

// Café 250 kcal completo, almoço 340 kcal com um item sem kcal (parcial), lanche só com item sem kcal ("—"). Dia: 590 kcal parcial.
const REFEICOES = [
  refeicao('cafe', 'Café da manhã', '07:00', [item('c1', 'Aveia fictícia', 150), item('c2', 'Banana fictícia', 100)]),
  refeicao('almoco', 'Almoço', '12:30', [item('a1', 'Arroz fictício', 200), item('a2', 'Frango fictício', 140), item('a3', 'Legumes (fictícios)', null)]),
  refeicao('lanche', 'Lanche', '16:00', [item('l1', 'Frutas (fictícias)', null)]),
];
const MODELO_PARCIAL: Receita = { id: 'r0000000-0000-4000-8000-0000000003a3', tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta com itens sem valor', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudo({ refeicoes: REFEICOES }) };
const MODELO_COMPLETO: Receita = { id: 'r0000000-0000-4000-8000-0000000003a4', tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta completa', descricao: null, pastaId: null, ordem: 2, versao: 1, conteudo: conteudo({ refeicoes: REFEICOES.slice(0, 1) }) };
const MODELO_SEM_NENHUM: Receita = { id: 'r0000000-0000-4000-8000-0000000003a5', tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Dieta sem valores', descricao: null, pastaId: null, ordem: 3, versao: 1, conteudo: conteudo({ refeicoes: REFEICOES.slice(2) }) };

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo({ refeicoes: REFEICOES.slice(0, 2) }),
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000003a6', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

const salvar = (page: Page, nome: string) => page.screenshot({ path: path.join(PASTA ?? '.', `${nome}.png`), fullPage: true });
// O modelo e o total do dia têm os dois itens sem kcal; só o almoço tem o primeiro.
/** Teclado: o foco visível já abre o balão; senão o Enter abre (nos dois casos fica aberto e o Esc fecha). */
async function abrirPeloTeclado(page: Page, selo: Locator) {
  await selo.focus();
  const balao = page.getByTestId('balao-do-selo');
  await expect(balao).toHaveCount(1, { timeout: 1500 }).catch(() => page.keyboard.press('Enter'));
}

const SEM_KCAL_DO_MODELO = 'Legumes (fictícios) e Frutas (fictícias) sem kcal.';
const SEM_KCAL_DO_ALMOCO = 'Legumes (fictícios) sem kcal.';

async function abrirFolha(page: Page, largura: number, tema: 'CLARO' | 'ESCURO') {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'MODELO_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'PLANO_DIETA' ? [MODELO_PARCIAL, MODELO_COMPLETO, MODELO_SEM_NENHUM] : []),
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await page.getByRole('button', { name: 'Modelos prontos', exact: true }).first().click();
  await page.getByRole('dialog', { name: 'Modelos prontos' }).getByRole('button', { name: 'Usar modelo de dieta', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Modelo de dieta' });
  await expect(folha.getByText('Dieta com itens sem valor').first()).toBeVisible();
  return folha;
}

async function abrirInicio(page: Page, largura: number, tema: 'CLARO' | 'ESCURO') {
  await page.setViewportSize({ width: largura, height: largura >= 1280 ? 900 : 844 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  await fixarHoje(page);
  const base = dietaFalsa(0, 3);
  await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
    'GET /aluno/dieta': { corpo: { dieta: { ...base.dieta, conteudo: conteudo({ refeicoes: REFEICOES }) } } },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
  });
  await page.goto('/aluno');
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [1366, 390]) {
    test.describe(`${largura}px, ${tema.toLowerCase()}`, () => {
    test.use({ hasTouch: largura < 1280 }); // o toque só no celular: com tela de toque ligada o foco por script já abre o balão
    test(`lista de modelos de dieta: soma parcial com o selo (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      const folha = await abrirFolha(page, largura, tema);
      const nome = tema.toLowerCase();
      if (PASTA) await salvar(page, `modelo-${largura}-${nome}`);
      if (SO_CAPTURAR) return;
      const opcao = (n: string) => folha.getByRole('option', { name: new RegExp(`^${n}:`) });
      await expect(opcao('Dieta com itens sem valor').getByText('590 kcal · 3 refeições', { exact: true })).toBeVisible();
      await expect(opcao('Dieta com itens sem valor')).toHaveAccessibleName(/590 kcal · 3 refeições, soma parcial/);
      await expect(opcao('Dieta completa').getByText('250 kcal · 1 refeição', { exact: true })).toBeVisible();
      // Nenhum item com kcal: "—" (nunca 0).
      await expect(opcao('Dieta sem valores').getByText('— kcal · 1 refeição', { exact: true })).toBeVisible();
      // O selo só existe no modelo parcial.
      const selo = folha.getByRole('button', { name: 'Parcial: itens sem valor', exact: true });
      await expect(selo).toHaveCount(1);
      // Na lista (que rola) o selo só alterna e os itens sem kcal aparecem em linha: sem balão, que a rolagem cortaria.
      const itens = folha.getByTestId('itens-sem-valor');
      await expect(itens).toHaveCount(0);
      if (largura >= 1280) {
        await selo.click(); // mouse
        await expect(itens).toHaveText(SEM_KCAL_DO_MODELO);
        if (PASTA) await salvar(page, `modelo-${largura}-${nome}-itens`);
        await selo.click();
        await expect(itens).toHaveCount(0);
        await selo.focus(); // teclado: o foco não abre, o Enter abre e o Esc fecha sem fechar a folha
        await expect(itens).toHaveCount(0);
        await page.keyboard.press('Enter');
        await expect(itens).toHaveText(SEM_KCAL_DO_MODELO);
        await page.keyboard.press('Escape');
        await expect(itens).toHaveCount(0);
        await expect(folha).toBeVisible();
      } else {
        await selo.tap(); // toque
        await expect(itens).toHaveText(SEM_KCAL_DO_MODELO);
        if (PASTA) await salvar(page, `modelo-${largura}-${nome}-itens`);
        await selo.tap();
        await expect(itens).toHaveCount(0);
        // Tocar na opção continua escolhendo o modelo (o selo não rouba o toque dela).
        await opcao('Dieta completa').tap();
        await expect(folha.getByRole('heading', { name: 'Dieta completa' })).toBeVisible();
      }
    });

    test(`Início do aluno: total e refeição com a soma parcial e o selo (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await abrirInicio(page, largura, tema);
      const nome = tema.toLowerCase();
      if (largura < 1280) {
        // Celular: a linha compacta da dieta não mostra kcal; só confere que abriu e captura.
        await expect(page.getByRole('link', { name: /^Dieta,/ })).toBeVisible();
        if (PASTA) await salvar(page, `inicio-aluno-${largura}-${nome}`);
        return;
      }
      await expect(page.getByRole('heading', { name: 'Dieta de hoje', exact: true })).toBeVisible();
      if (PASTA) await salvar(page, `inicio-aluno-${largura}-${nome}`);
      if (SO_CAPTURAR) return;
      await expect(page.getByLabel('Total do dia: 590 kcal, soma parcial', { exact: true })).toBeVisible();
      const lista = page.getByRole('list', { name: 'Refeições de hoje' });
      await expect(lista.getByText('250 kcal', { exact: true })).toBeVisible();
      await expect(lista.getByText('340 kcal', { exact: true })).toBeVisible();
      await expect(lista.getByText('— kcal', { exact: true })).toBeVisible();
      // Dois selos "parcial" (o total e o almoço); o lanche, só com item sem valor, fica "—" sem selo.
      const selos = page.getByRole('button', { name: 'Parcial: itens sem valor', exact: true });
      await expect(selos).toHaveCount(2);
      const balao = page.getByTestId('balao-do-selo');
      await selos.last().hover(); // mouse (o do almoço)
      await expect(balao).toHaveText(SEM_KCAL_DO_ALMOCO);
      if (PASTA) await salvar(page, `inicio-aluno-${largura}-${nome}-balao`);
      await page.mouse.move(0, 0);
      await expect(balao).toHaveCount(0);
      await abrirPeloTeclado(page, selos.first()); // teclado (o do total do dia: todos os itens sem kcal)
      await expect(balao).toHaveText(SEM_KCAL_DO_MODELO);
      await page.keyboard.press('Escape');
      await expect(balao).toHaveCount(0);
    });
    });
  }
}
