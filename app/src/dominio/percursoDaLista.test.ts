import { entrarNaPagina, lugarNoPercurso, vizinhoNoPercurso, type PercursoDaLista } from './percursoDaLista';

const p = (extra: Partial<PercursoDaLista> = {}): PercursoDaLista =>
  ({ busca: '', filtros: [], agrupada: true, pagina: 0, tamanho: 3, total: 7, ids: ['a', 'b', 'c'], atual: 'b', ...extra });

it('anda na ordem da tela e, na ponta da página, diz qual página buscar', () => {
  expect(vizinhoNoPercurso(p(), 1)).toEqual({ id: 'c' });
  expect(vizinhoNoPercurso(p(), -1)).toEqual({ id: 'a' });
  expect(vizinhoNoPercurso(p({ atual: 'c' }), 1)).toEqual({ pagina: 1 });
  expect(vizinhoNoPercurso(p({ pagina: 1, atual: 'a' }), -1)).toEqual({ pagina: 0 });
});

it('no primeiro e no último da lista não há vizinho, nem para quem não está nela', () => {
  expect(vizinhoNoPercurso(p({ atual: 'a' }), -1)).toBeNull();
  expect(vizinhoNoPercurso(p({ pagina: 2, ids: ['g'], atual: 'g' }), 1)).toBeNull();
  // Página cheia que é a última: 6 alunos em 2 páginas de 3.
  expect(vizinhoNoPercurso(p({ pagina: 1, total: 6, atual: 'c' }), 1)).toBeNull();
  expect(vizinhoNoPercurso(p({ atual: 'outro' }), 1)).toBeNull();
});

it('o lugar conta a lista inteira e some com um aluno só', () => {
  expect(lugarNoPercurso(p({ pagina: 2, ids: ['g'], atual: 'g' }))).toEqual({ numero: 7, total: 7 });
  expect(lugarNoPercurso(p({ total: 1, ids: ['a'], atual: 'a' }))).toBeNull();
  expect(lugarNoPercurso(p({ atual: 'outro' }))).toBeNull();
});

it('entra pela ponta certa da página vizinha, com o total de agora', () => {
  expect(entrarNaPagina(p({ atual: 'c' }), 1, { ids: ['d', 'e', 'f'], total: 8 })).toMatchObject({ pagina: 1, atual: 'd', total: 8, veioPor: 1 });
  expect(entrarNaPagina(p({ pagina: 1, atual: 'd' }), -1, { ids: ['a', 'b', 'c'], total: 7 })).toMatchObject({ pagina: 0, atual: 'c', veioPor: -1 });
  expect(entrarNaPagina(p({ atual: 'c' }), 1, { ids: [], total: 3 })).toBeNull();
});
