import { expect, test } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { API_DA_BIBLIOTECA, prepararBiblioteca } from './sem-faixa-vazia/dados-a/biblioteca';

/**
 * Biblioteca (15/12, `docs/planos/biblioteca-lista-com-icones-15-12.md`): Exercícios, Alimentos, Suplementos e o catálogo
 * têm o bloco de "Outros" (`ListaComIcones`: `role="list"`, um ícone e uma frase por item) logo embaixo do subtítulo de uma
 * linha, quando há, e antes da busca. Só dados fictícios.
 */
const ABAS = [
  {
    aba: 'exercicios', subtitulo: 'Os exercícios que você escolhe ao montar o treino, com vídeo quando houver.', busca: 'Buscar exercício',
    frases: [
      'A imagem aparece no treino do aluno; o vídeo vai junto quando você escolhe o exercício.',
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
  {
    aba: 'catalogo', subtitulo: null, busca: null,
    frases: [
      'Só leitura: marque o que quer e importe para a sua biblioteca.',
      'Exercícios vêm com nome, grupo, equipamento e fotos; alimentos, com valores, fonte e medidas caseiras.',
      'A cópia vira item da sua biblioteca: você pode editar, e o catálogo pronto não muda.',
      'O que já está nela (mesmo nome) aparece marcado como “Já na biblioteca” e não é copiado de novo.',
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

        const topoDaLista = (await lista.boundingBox())!.y;
        if (subtitulo) {
          const sub = await page.getByText(subtitulo, { exact: true }).boundingBox();
          expect(sub!.y + sub!.height).toBeLessThanOrEqual(topoDaLista);
        }
        if (busca) {
          const campo = await page.getByRole('textbox', { name: busca }).boundingBox();
          expect(campo!.y).toBeGreaterThan(topoDaLista);
        }
        expect(naoTratadas).toEqual([]);
        expect(errosDaPagina).toEqual([]);
      });
    }
  });
}
