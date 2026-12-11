import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Prancha da T-005b de 01/12 (`docs/planos/editores-planejamento-01-12.md`, D7): na dieta, o cabeçalho com "Ver como o
 * aluno" e a prévia aberta (a dieta inteira), no modelo de dieta do Planejamento e no plano de dieta do aluno, mais o
 * alimento aberto (sem a Prévia interna; no antes, com ela, pela preferência "Sempre aberta"), em 1920 e 390, escuro e
 * claro. No antes o modelo não tem o botão: a prévia só é capturada se ele existir. Só roda com `CAPTURAS_PASTA=<pasta>`.
 * Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PLANO_ID = 'p0000000-0000-4000-8000-0000000003d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000003d2';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000003d3';

const item = (uid: string, nome: string, kcal: number): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina: 5, carboidrato: 20, gordura: 2, fibra: 1, manual: true, observacao: null });
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [], ergogenicos: null,
  observacoes: 'Evite frituras fictícias e prefira grelhados.',
  orientacoes: [{ titulo: 'Hidratação fictícia', texto: 'Beba água ao longo do dia.' }],
  suplementacao: [{ uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: '', link: null, cupom: null }],
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'ca', rotulo: 'A', itens: [item('pao', 'Pão fictício', 140), item('ovo', 'Ovo fictício', 78)] },
    ] },
    { uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [
      { uid: 'aa', rotulo: 'A', itens: [item('arroz', 'Arroz fictício', 130), item('frango', 'Frango fictício', 165)] },
    ] },
  ],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000003d4', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Manutenção fictícia', descricao: null, conteudo: CONTEUDO, ordem: 0, pastaId: null, versao: 1 };

const TELAS = ['aluno', 'modelo'] as const;
const LARGURAS = [1920, 390] as const;
const TEMAS = ['escuro', 'claro'] as const;

async function abrir(page: Page, tela: (typeof TELAS)[number]) {
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
  });
  await page.goto(tela === 'aluno' ? `/treinador/dietas/${PLANO_ID}/editar` : `/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible({ timeout: 30_000 });
}

for (const tela of TELAS) for (const largura of LARGURAS) for (const tema of TEMAS) {
  test(`captura previa-dieta-${tela}-${largura}-${tema}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const destino = (parte: string) => path.join(PASTA ?? '', `previa-dieta-${tela}-${parte}-${largura}-${tema}.png`);
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
    // "Sempre aberta": no antes, a Prévia interna do alimento aparece em toda largura (é o que sai).
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t, previaNoEditor: 'SEMPRE_ABERTA' })),
      [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    await abrir(page, tela);
    await page.waitForTimeout(400);
    await page.screenshot({ path: destino('cabecalho') });

    // O alimento aberto (no celular, a refeição antes).
    const fechada = page.getByRole('button', { name: '07:00 · Café da manhã, fechado' });
    if (await fechada.count()) await fechada.click();
    const pao = page.getByRole('button', { name: /^Pão fictício, quantidade/ });
    if ((await pao.getAttribute('aria-expanded')) !== 'true') await pao.click();
    const aberto = page.getByTestId('alimento-aberto');
    await aberto.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: destino('alimento') });

    const botao = page.getByRole('button', { name: 'Ver como o aluno', exact: true });
    if (!(await botao.count())) return;
    await botao.first().click();
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByText('Pão fictício').first()).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: destino('aberta') });
  });
}
