import type { CatalogoAlimento } from '../src/api/tipos';

/**
 * Itens fictícios no formato do catálogo da TACO (17/12, leitura direta): um com todos os valores, um sem kcal com "Tr" e
 * sem fibra, e um do Batel Grill (que não é TACO). Só dados fictícios: nomes e números inventados.
 */
export const FONTE_DA_TACO = 'TACO 4ª ed. (2011), NEPA/UNICAMP';

export const itemDaTaco = (n: number, nome: string, extra: Partial<CatalogoAlimento> = {}): CatalogoAlimento => ({
  id: `c7000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, baseQuantidade: 100, baseUnidade: 'g', kcal: 76, proteina: 4.8, carboidrato: 13.6,
  gordura: 0.5, fibra: 8.5, sodio: 2, fonte: FONTE_DA_TACO, grupo: 'Leguminosas e derivados', codigoFonte: String(500 + n), tracos: [],
  fatorCorrecao: null, fatorCoccao: null, naBiblioteca: false, medidasCaseiras: [], ...extra,
});

export const FEIJAO_DA_TACO = itemDaTaco(1, 'Feijão fictício, cozido');
export const SEM_KCAL_DA_TACO = itemDaTaco(2, 'Feijoada fictícia', {
  kcal: null, proteina: 8.7, carboidrato: 11.6, gordura: 0, fibra: null, sodio: 0, tracos: ['gordura', 'sodio'], grupo: 'Alimentos preparados',
});
export const DO_BATEL = itemDaTaco(3, 'Feijão fictício do Batel', { fonte: 'Batel Grill. Tabela fictícia.', proteina: null, carboidrato: null, gordura: null, fibra: null, sodio: null });

/** Uma página do catálogo com volume para preencher a tela (o guarda de larguras). */
export const PAGINA_DA_TACO = Array.from({ length: 24 }, (_, i) => itemDaTaco(10 + i, `Alimento da TACO fictício ${String(i + 1).padStart(2, '0')}`, {
  kcal: i % 6 === 0 ? null : 60 + i * 7, tracos: i % 4 === 0 ? ['sodio'] : [], sodio: i % 4 === 0 ? 0 : 3 + i, fibra: i % 5 === 0 ? null : 1 + i / 10,
}));
