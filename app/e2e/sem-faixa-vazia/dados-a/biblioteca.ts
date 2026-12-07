import type { Page } from '@playwright/test';

import type { Alimento, CatalogoExercicio, ErgogenicoDaBiblioteca, Exercicio } from '../../../src/api/tipos';
import { fixarHoje } from '../../aluno';
import { json, paginaDeExerciciosFalsa, type PedidoFalso, type RespostasApi } from '../../api-falsa';
import { BIBLIOTECA } from '../../editor-inspetor.dados';
import { pngDeCor } from '../../imagens-falsas';

/**
 * Biblioteca (Exercícios, Alimentos, Suplementos, Outros e o catálogo) do teste-guarda "sem faixa vazia" (grupo A), a partir
 * de `tela-larga-biblioteca-planejamento.spec.ts`. Só dados fictícios.
 */
const GRUPOS_EX = ['Peito', 'Costas', 'Ombro', 'Quadríceps', 'Posterior', 'Bíceps', 'Tríceps', 'Glúteo'];
const EXERCICIOS: Exercicio[] = Array.from({ length: 40 }, (_, i) => ({
  id: `e${String(i + 1).padStart(7, '0')}-0000-4000-8000-000000000000`,
  nome: `${['Supino', 'Remada', 'Desenvolvimento', 'Agachamento', 'Stiff', 'Rosca', 'Tríceps', 'Elevação'][i % 8]} fictício ${i + 1}`,
  grupoMuscular: GRUPOS_EX[i % 8], equipamento: i % 3 === 0 ? 'Barra' : 'Halteres', modalidade: 'LIVRE', videoUrl: null, observacoes: null,
  origem: i % 2 ? 'CATALOGO' : 'MANUAL', imagens: i % 2 ? [`Foto_${i}/0.jpg`, `Foto_${i}/1.jpg`] : [], imagemPropriaEm: null,
}));
const alimento = (n: number, nome: string, kcal: number | null, p: number | null, c: number | null, g: number | null, grupo: string | null = 'Cereais'): Alimento => ({
  id: `f${String(n).padStart(7, '0')}-0000-4000-8000-000000000000`, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g,
  fibra: n % 3 ? 2.1 : null, gramasPorUnidade: null, fonte: null, origem: n % 2 ? 'CATALOGO' : 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo,
});
const ALIMENTOS: Alimento[] = Array.from({ length: 30 }, (_, i) => alimento(i + 1, `Alimento fictício ${String(i + 1).padStart(2, '0')}`, 100 + i * 10, 5 + i, 20 + i, 2 + (i % 5), ['Cereais', 'Carnes', 'Frutas', 'Laticínios'][i % 4]));
const SUPLEMENTOS: Alimento[] = Array.from({ length: 16 }, (_, i) => ({
  ...alimento(100 + i, `Suplemento fictício ${i + 1}`, null, null, null, null, null), tipo: 'SUPLEMENTO', marca: 'Marca fictícia', categoria: ['Whey', 'Creatina', 'Vitaminas'][i % 3],
  porcao: '30 g', link: i % 2 ? 'https://exemplo.invalid/produto' : null, cupom: i % 3 ? null : 'CUPOM10', sabores: [], porcoesPorEmbalagem: null,
}));
const ergo = (n: number, nome: string, categoria: string | null): ErgogenicoDaBiblioteca => ({
  id: `g${String(n).padStart(7, '0')}-0000-4000-8000-000000000000`, categoria, nome, principioAtivo: 'Princípio fictício', concentracao: '10 mg', apresentacao: 'Comprimido', observacao: null,
});
const ERGOGENICOS: ErgogenicoDaBiblioteca[] = [
  ...'ABCDEF'.split('').map((l, i) => ergo(i + 1, `Item fictício ${l}`, 'Medicamentos')),
  ...'GHIJ'.split('').map((l, i) => ergo(i + 10, `Item fictício ${l}`, 'Injetáveis')),
  ...'KLM'.split('').map((l, i) => ergo(i + 20, `Item fictício ${l}`, 'Fitoterápicos')),
  ...'NO'.split('').map((l, i) => ergo(i + 30, `Item fictício ${l}`, null)),
];
const CATALOGO: CatalogoExercicio[] = Array.from({ length: 30 }, (_, i) => ({
  id: `c${String(i + 1).padStart(7, '0')}-0000-4000-8000-000000000000`, nome: `Exercício do catálogo ${i + 1}`, grupoMuscular: GRUPOS_EX[i % 8],
  equipamento: 'Halteres', modalidade: 'LIVRE', instrucoes: null, fonte: null, imagens: [`Foto_${i}/0.jpg`, `Foto_${i}/1.jpg`],
}));
const FOTO = pngDeCor(16, [60, 90, 140]);

/** Relógio fixo e as fotos do catálogo (servidas pelo Caddy, fora da `/api`). */
export async function prepararBiblioteca(page: Page) {
  await fixarHoje(page);
  await page.route((url) => url.pathname.startsWith('/catalogo/exercicios/'), (route) => route.fulfill({ status: 200, contentType: 'image/png', body: FOTO }));
}

export const API_DA_BIBLIOTECA: RespostasApi = {
  'GET /exercicios/pagina': paginaDeExerciciosFalsa(EXERCICIOS),
  'GET /exercicios': { corpo: BIBLIOTECA },
  'GET /alimentos': (pedido: PedidoFalso, route) => json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? SUPLEMENTOS : ALIMENTOS),
  'GET /alimentos/fatores': { corpo: [] },
  'GET /ergogenicos': { corpo: ERGOGENICOS },
  'GET /catalogo/exercicios/grupos': { corpo: GRUPOS_EX },
  'GET /catalogo/exercicios': { corpo: { itens: CATALOGO, total: 412 } },
  'GET /catalogo/alimentos/grupos': { corpo: ['Cereais', 'Frutas'] },
  'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
};
