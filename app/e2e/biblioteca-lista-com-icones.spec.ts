import { expect, test } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { API_DA_BIBLIOTECA, prepararBiblioteca } from './sem-faixa-vazia/dados-a/biblioteca';
import { caixaParada } from './layoutEstavel';

/**
 * Biblioteca (15/12, `docs/planos/biblioteca-lista-com-icones-15-12.md`): Exercícios, Alimentos e Suplementos (a do
 * catálogo de exercícios mora no ⓘ do título desde 21/12, `biblioteca-catalogo-janela.spec.ts`)
 * têm o bloco de "Outros" (`ListaComIcones`: `role="list"`, um ícone e uma frase por item) logo embaixo do subtítulo de uma
 * linha, quando há, e antes da busca. Só dados fictícios.
 */
const ABAS = [
  {
    aba: 'exercicios', subtitulo: 'Os exercícios que você escolhe ao montar o treino, com vídeo quando houver.', busca: 'Buscar exercício',
    frases: [
      'A imagem e o vídeo próprio aparecem no treino do aluno; o link do YouTube vai junto quando você escolhe o exercício.',
      'Grupo muscular e modalidade filtram a escolha; o grupo soma as séries no Resumo da semana.',
      'Tirar da biblioteca não muda os planos que já usam o exercício.',
    ],
  },
  {
    aba: 'alimentos', subtitulo: 'Os alimentos que você escolhe ao montar a dieta, com os valores por quantidade-base.', busca: 'Buscar alimento',
    frases: [
      'Na dieta, kcal e macros seguem a quantidade que você escreve, na proporção da base.',
      'As medidas caseiras cadastradas aqui aparecem para escolher na dieta.',
      'Os substitutos da dieta usam estes valores para sugerir a quantidade equivalente.',
      'Entram pelo catálogo pronto (ex.: TACO), por planilha ou pelo Novo alimento.',
    ],
  },
  {
    aba: 'suplementos', subtitulo: null, busca: 'Buscar suplemento',
    frases: [
      'Os produtos que você escolhe na sugestão de suplementação da dieta.',
      'Na dieta, vêm junto o link e o cupom: o aluno abre o produto e copia o cupom.',
      'Nada é somado: dose e horário quem escreve é você, na dieta do aluno.',
    ],
  },
] as const;

for (const [nome, largura, altura] of [['PC 1280', 1280, 900], ['celular 390', 390, 844]] as const) {
  test.describe(nome, () => {
    test.use({ viewport: { width: largura, height: altura } });

    for (const { aba, subtitulo, busca, frases } of ABAS) {
      test(`${aba}: lista com ícones embaixo do subtítulo, uma frase por item`, async ({ page }) => {
        await prepararBiblioteca(page);
        const { naoTratadas, errosDaPagina } = await simularApi(page, {
          ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
          'GET /inscricoes': { corpo: { itens: [], total: 0 } },
          ...API_DA_BIBLIOTECA,
        });
        await page.goto(`/treinador/biblioteca?aba=${aba}`);

        const lista = page.getByRole('list').filter({ hasText: frases[0] });
        await expect(lista).toBeVisible();
        const itens = lista.getByRole('listitem');
        await expect(itens).toHaveText([...frases]);
        // Cada item tem o seu ícone (o svg do lucide, escondido do leitor de tela).
        for (let i = 0; i < frases.length; i++) await expect(itens.nth(i).locator('svg')).toHaveCount(1);

        const topoDaLista = (await caixaParada(lista))!.y;
        if (subtitulo) {
          const sub = await caixaParada(page.getByText(subtitulo, { exact: true }));
          expect(sub!.y + sub!.height).toBeLessThanOrEqual(topoDaLista);
        }
        if (busca) {
          const campo = await caixaParada(page.getByRole('textbox', { name: busca }));
          expect(campo!.y).toBeGreaterThan(topoDaLista);
        }
        expect(naoTratadas).toEqual([]);
        expect(errosDaPagina).toEqual([]);
      });
    }
  });
}
