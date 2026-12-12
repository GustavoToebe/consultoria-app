import { expect, test, type Locator } from '@playwright/test';

import type { Atualizacao } from '../src/api/tipos';
import type { RespostasApi } from './api-falsa';
import { abrirRota } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, PLANO_ID, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';

/**
 * O cartão da atualização nos editores do plano do aluno (pedido de 11/12): o ícone de documento no mesmo eixo do título.
 * Só título: o ícone no centro vertical do texto, e o cartão com o mesmo respiro em cima e embaixo (ações na mesma linha).
 * Título e descrição: o ícone no centro da linha do título, não no topo do bloco. Vale para treino, dieta e mobilidade.
 * Só dados fictícios.
 */
const ATUALIZACAO: Atualizacao = {
  id: 'e0000000-0000-4000-8000-0000000000c1', pastaId: PASTA.id, alunoId: ALUNO_ID, nomeAluno: 'Aluno fictício 07', dataAtualizacao: '2026-12-10',
  fase: 'REVISADA', diasParaData: -1, diasDeAtraso: 0, atrasoAte: null, atrasoMotivo: null,
  questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000c1', questionarioNome: 'Padrão',
  modelo: null, respostas: null, enviadaEm: '2026-12-10T12:00:00Z', feedback: null, versao: 1, resumo: null,
};
// De uma pasta que não está na lista do aluno: o título diz "outra pasta".
const DE_OUTRA_PASTA: Atualizacao = { ...ATUALIZACAO, pastaId: 'b0000000-0000-4000-8000-0000000000c9' };

const CASOS: { nome: string; titulo: string; descricao: string | null; api: RespostasApi }[] = [
  {
    nome: 'só título', titulo: 'Atualização desta pasta · 10/12/2026', descricao: null,
    api: { [`GET /alunos/${ALUNO_ID}/atualizacao`]: { corpo: ATUALIZACAO }, [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [ATUALIZACAO] } },
  },
  {
    nome: 'título e descrição', titulo: 'Última atualização enviada: outra pasta · 10/12/2026',
    descricao: 'A pasta deste plano ainda não tem atualização; esta é a anterior, de outra pasta.',
    api: { [`GET /alunos/${ALUNO_ID}/atualizacoes`]: { corpo: [DE_OUTRA_PASTA] } },
  },
];
const EDITORES = [
  { nome: 'treino', caminho: `/treinador/treinos/${PLANO_ID.treino}/editar`, arquivo: 'treinador/treinos/[id]/editar' },
  { nome: 'dieta', caminho: `/treinador/dietas/${PLANO_ID.dieta}/editar`, arquivo: 'treinador/dietas/[id]/editar' },
  { nome: 'mobilidade', caminho: `/treinador/mobilidades/${PLANO_ID.mobilidade}/editar`, arquivo: 'treinador/mobilidades/[id]/editar' },
];

type Caixa = { y: number; height: number };
const centro = (c: Caixa) => c.y + c.height / 2;
const caixa = async (l: Locator): Promise<Caixa> => (await l.boundingBox())!;
/** A primeira linha do título (topo do texto + metade da altura de linha): em 390 px o título pode quebrar em duas. */
const linhaDoTitulo = (l: Locator) => l.evaluate((el) => ({ y: el.getBoundingClientRect().top, height: parseFloat(getComputedStyle(el).lineHeight) }));

for (const largura of [390, 1280]) {
  for (const editor of EDITORES) {
    for (const caso of CASOS) {
      test(`${editor.nome}, ${caso.nome}: o ícone no centro da linha do título (${largura}px)`, async ({ page }) => {
        const { errosDaPagina } = await abrirRota(page, {
          arquivo: editor.arquivo, nome: editor.nome, caminho: editor.caminho, api: { ...ROTAS_DOS_EDITORES, ...caso.api }, pronta: caso.titulo,
        }, { largura, altura: 900, nome: `${largura}` }, false);
        const titulo = page.getByText(caso.titulo, { exact: true });
        await expect(titulo).toBeVisible();
        if (caso.descricao) await expect(page.getByText(caso.descricao, { exact: true })).toBeVisible();
        const cartao = titulo.locator('xpath=ancestor::*[@data-testid="cartao"][1]');
        const icone = cartao.getByTestId('icone-da-atualizacao').locator('svg');
        const link = cartao.getByRole('link', { name: /em outra aba/ });
        await expect(link).toBeVisible();

        const linha = await linhaDoTitulo(titulo);
        expect(Math.abs(centro(await caixa(icone)) - centro(linha))).toBeLessThanOrEqual(2);
        if (!caso.descricao && largura >= 768) {
          // Ações na mesma linha do título: o selo e o link no mesmo centro, e o cartão com o mesmo respiro em cima e embaixo.
          const doCartao = centro(await caixa(cartao));
          expect(Math.abs(centro(linha) - doCartao)).toBeLessThanOrEqual(2);
          expect(Math.abs(centro(await caixa(link)) - doCartao)).toBeLessThanOrEqual(2);
          expect(Math.abs(centro(await caixa(cartao.getByText('Atualização revisada', { exact: true }))) - doCartao)).toBeLessThanOrEqual(2);
        }
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}
