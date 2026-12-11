import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Prancha do editor de mobilidade (T-003 de 01/12, `docs/planos/editores-planejamento-01-12.md`): o modelo do Planejamento e o
 * plano do aluno, com 3 seções e com várias seções e pendências no Resumo, em 1366, 1920, 2560 e 390, nos temas escuro e
 * claro, mais o item aberto e o limite de 10 seções. Só roda com `CAPTURAS_PASTA=<pasta>`: grava
 * `mobilidade-<estado>-<modelo|aluno>-<largura>-<escuro|claro>.png` da página inteira e `mobilidade-<estado>-janela-…` da
 * janela ao abrir. Só dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m2';
const VIDEO = 'https://youtu.be/exemploFict';
const MINIATURA = pngDeCor(16, [150, 150, 150]);

const TRES_SECOES: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa, respirando fundo em cada posição.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: VIDEO },
      { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
      { uid: 'i3', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: VIDEO },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i4', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
    { uid: 's3', titulo: 'Respiração', itens: [{ uid: 'i5', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] },
  ],
};

/** Sete seções com pendências (sem prescrição, link inválido, seção vazia): o Resumo passa das 5 visíveis. */
const MUITAS: ConteudoMobilidadeApi = {
  orientacoes: 'Rotina fictícia longa, para conferir a lista de pendências.',
  secoes: [
    { uid: 'm1', titulo: 'Aquecimento geral', itens: [
      { uid: 'n1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: VIDEO },
      { uid: 'n2', nome: 'Lunge com rotação do tronco para o lado da perna da frente', prescricao: '', videoUrl: null },
      { uid: 'n3', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: 'https://exemplo.com/video' },
      { uid: 'n4', nome: 'Círculos de quadril', prescricao: '', videoUrl: null },
    ] },
    { uid: 'm2', titulo: 'Quadril', itens: [
      { uid: 'n5', nome: 'Noventa-noventa', prescricao: '3 x 30s', videoUrl: VIDEO },
      { uid: 'n6', nome: 'Borboleta', prescricao: '', videoUrl: null },
    ] },
    { uid: 'm3', titulo: 'Tornozelo', itens: [{ uid: 'n7', nome: 'Joelho na parede', prescricao: '2 x 12 cada lado', videoUrl: null }] },
    { uid: 'm4', titulo: 'Ombros', itens: [] },
    { uid: 'm5', titulo: 'Coluna', itens: [
      { uid: 'n8', nome: 'Cobra', prescricao: '', videoUrl: null },
      { uid: 'n9', nome: 'Criança', prescricao: '1 min', videoUrl: null },
    ] },
    { uid: 'm6', titulo: 'Alongamento final', itens: [{ uid: 'n10', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
    { uid: 'm7', titulo: 'Respiração', itens: [{ uid: 'n11', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] },
  ],
};

/** No limite (10 seções): o "Adicionar seção" desabilitado com o motivo. */
const LIMITE: ConteudoMobilidadeApi = {
  orientacoes: null,
  secoes: Array.from({ length: 10 }, (_, s) => ({ uid: `l${s}`, titulo: `Bloco fictício ${s + 1}`, itens: [{ uid: `li${s}`, nome: `Item fictício ${s + 1}`, prescricao: '2 x 10', videoUrl: null }] })),
};

/** `aberto`: o item 1 aberto (formulário e prévia do item). */
const ESTADOS: readonly (readonly [string, ConteudoMobilidadeApi, boolean])[] = [
  ['secoes', TRES_SECOES, false], ['pendencias', MUITAS, false], ['item-aberto', TRES_SECOES, true], ['limite', LIMITE, false],
];
const TELAS = ['modelo', 'aluno'] as const;
const LARGURAS = [1366, 1920, 2560, 390] as const;
const TEMAS = ['escuro', 'claro'] as const;

const detalhe = (conteudo: ConteudoMobilidadeApi): PlanoDetalhe<ConteudoMobilidadeApi> => ({
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000m1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
});

async function abrir(page: Page, tela: (typeof TELAS)[number], conteudo: ConteudoMobilidadeApi) {
  if (tela === 'modelo') {
    const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia da manhã', descricao: 'Para os dias de treino de pernas.', conteudo, ordem: 0, pastaId: null, versao: 1 };
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /pastas-modelos': { corpo: [] },
      'GET /receitas': { corpo: [] },
      [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    });
  } else {
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe(conteudo) },
    });
  }
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: MINIATURA }));
  await page.goto(tela === 'modelo' ? `/treinador/planejamento/modelo/${MODELO_ID}/editar` : `/treinador/mobilidades/${MOB_ID}/editar`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Item 1 de / }).first()).toBeVisible();
}

for (const [estado, conteudo, aberto] of ESTADOS) for (const tela of TELAS) for (const largura of LARGURAS) for (const tema of TEMAS) {
  const nome = `mobilidade-${estado}-${tela}-${largura}-${tema}`;
  test(`captura ${nome}`, async ({ page }) => {
    test.skip(!PASTA, 'sem CAPTURAS_PASTA');
    const alturaInicial = largura < 768 ? 844 : largura >= 2560 ? 1440 : largura >= 1920 ? 1080 : 768;
    await page.setViewportSize({ width: largura, height: alturaInicial });
    await page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema === 'escuro' ? 'ESCURO' : 'CLARO'] as const);
    await abrir(page, tela, conteudo);
    if (aberto) await page.getByRole('button', { name: /^Item 1 de / }).first().click();
    await page.waitForTimeout(500);
    // Uma captura na janela real (o que a pessoa vê ao abrir) e outra da página inteira (a janela cresce até não sobrar rolagem).
    await page.screenshot({ path: `${PASTA}/mobilidade-${estado}-janela-${tela}-${largura}-${tema}.png`, animations: 'disabled' });
    for (let i = 0; i < 4; i++) {
      const altura = await page.evaluate(() => {
        const rolaveis = [document.documentElement, ...document.querySelectorAll('*')].filter((e) => e === document.documentElement || /(auto|scroll)/.test(getComputedStyle(e).overflowY));
        return window.innerHeight + Math.max(0, ...rolaveis.map((e) => e.scrollHeight - e.clientHeight));
      });
      const atual = page.viewportSize()!.height;
      const nova = Math.min(Math.max(altura, alturaInicial), 6000);
      if (nova <= atual + 1) break;
      await page.setViewportSize({ width: largura, height: nova });
      await page.waitForTimeout(300);
    }
    await page.screenshot({ path: `${PASTA}/${nome}.png`, animations: 'disabled' });
  });
}
