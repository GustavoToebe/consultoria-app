import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { PerfilEquipe } from '../src/api/equipeTipos';
import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { CATALOGO_DE_EXEMPLO } from '../src/dominio/catalogoDePermissoes.exemplo';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { gravarPreferencias } from './editor-questionario.dados';

/**
 * Capturas da frente "permissões da equipe" (01/12): editor de perfil com o nível por recurso e "Só os próprios alunos",
 * a lista de perfis com o selo, e a leitura do modelo e do plano de mobilidade. Só roda com `CAPTURAS_PASTA`; claro e
 * escuro, em 390, 1366 e 1920. Dados fictícios.
 */
const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000c1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000c1';
const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa, respirando fundo em cada posição.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
      { uid: 'i2', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: null, observacao: 'Sem forçar o fim do movimento.' },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior de coxa', prescricao: '30 s', videoUrl: null }] },
  ],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade de quadril', descricao: 'Para os dias de treino de pernas.', conteudo: MOBILIDADE, ordem: 0, pastaId: null, versao: 1 };
const PLANO: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: { id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de novembro', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
  rascunho: MOBILIDADE,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000c1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};
const ESTAGIO: PerfilEquipe = { id: 'p-est', nome: 'Estagiário', descricao: 'Perfil de exemplo.', acessoTotal: false, sistema: false, ativo: true,
  permissoes: ['PAINEL_VER', 'ALUNO_LER', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'MODELO_LER'], usuarios: 2, versao: 3 };
const SO_PROPRIOS: PerfilEquipe = { ...ESTAGIO, id: 'p-sp', nome: 'Treinador júnior', descricao: 'Atende só os próprios alunos.', soAlunosProprios: true, usuarios: 1, versao: 1 };

async function preparar(page: Page, largura: number, escuro: boolean, permissoes: string[]) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await gravarPreferencias(page, escuro ? 'ESCURO' : 'CLARO');
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes, perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true } })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /usuarios': { corpo: [] },
    'GET /perfis': { corpo: [ESTAGIO, SO_PROPRIOS] },
    'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: PLANO },
  });
}

/** A rolagem é de um ScrollView interno: a janela alta mostra a tela inteira numa captura. */
async function guardar(page: Page, nome: string) {
  mkdirSync(PASTA!, { recursive: true });
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.setViewportSize({ width, height: 1800 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(PASTA!, `${nome}.png`) });
  await page.setViewportSize({ width, height: 1000 });
}

const TODAS = [...PERMISSOES_TREINADOR, ...CATALOGO_DE_EXEMPLO.map((p) => p.codigo)];
const SO_VER = [...PERMISSOES_TREINADOR, 'MODELO_LER', 'TREINO_LER'];

for (const largura of [390, 1366, 1920]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`capturas ${largura} ${tema}`, async ({ page }) => {
      await preparar(page, largura, escuro, TODAS);
      await page.goto('/treinador/equipe?aba=perfis');
      await expect(page.getByText('Só os próprios alunos', { exact: true })).toBeVisible();
      await guardar(page, `perfis-${largura}-${tema}`);
      await page.getByRole('button', { name: 'Editar Estagiário' }).click();
      const folha = page.locator('body');
      await expect(page.getByRole('heading', { name: 'Editar perfil', level: 1 })).toBeVisible();
      await folha.getByRole('checkbox', { name: 'Só os próprios alunos' }).click();
      await folha.getByRole('button', { name: 'Planos, recolhido' }).click();
      await folha.getByRole('button', { name: 'Conteúdo, recolhido' }).click();
      await guardar(page, `editor-de-perfil-${largura}-${tema}`);
    });

    test(`leitura ${largura} ${tema}`, async ({ page }) => {
      await preparar(page, largura, escuro, SO_VER);
      await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}`);
      await expect(page.getByText('Você pode ver este modelo, mas não alterá-lo.')).toBeVisible();
      await guardar(page, `modelo-mobilidade-leitura-${largura}-${tema}`);
      await page.goto(`/treinador/mobilidades/${MOB_ID}`);
      await expect(page.getByText('Você pode ver este plano, mas não alterá-lo.')).toBeVisible();
      await guardar(page, `plano-mobilidade-leitura-${largura}-${tema}`);
    });
  }
}
