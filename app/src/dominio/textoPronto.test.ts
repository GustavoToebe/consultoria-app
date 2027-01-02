import { comPapeis, dividirTexto, lugaresDasImagens, motivoDoAjuste, motivoDoTexto, nomeDoTexto, paginasDoAjuste, podeAjustar, tentativaDoAjuste } from './textoPronto';

const COLADO = `SEM REGISTRO, VOCÊ TREINA NO ESCURO

Quanto foi a carga da semana passada?
Se você precisou pensar,
já perdeu a referência.

O que anotar
- Carga
- Repetições

Salve para o próximo treino
E me conte: você anota?

Legenda: Anote hoje.
Amanhã você agradece.
#treino #rotina, #treino`;

/** Todas as palavras coladas continuam no resultado, na ordem. */
const palavras = (texto: string) => texto.match(/[\p{L}\p{N}]+/gu) ?? [];
const escrito = (paginas: ReturnType<typeof dividirTexto>['paginas']) => paginas.map((p) => [p.titulo, p.texto, ...(p.itens ?? [])].join(' ')).join(' ');

test('linha em branco separa; a primeira linha é o título; lista, legenda e hashtags vão para o lugar delas', () => {
  expect(dividirTexto(COLADO)).toEqual({
    paginas: [
      { tipo: 'CAPA', fundo: 'LISO', titulo: 'SEM REGISTRO, VOCÊ TREINA NO ESCURO' },
      { tipo: 'TEXTO', fundo: 'LISO', titulo: 'Quanto foi a carga da semana passada?', texto: 'Se você precisou pensar, já perdeu a referência.' },
      { tipo: 'LISTA', fundo: 'LISO', titulo: 'O que anotar', itens: ['Carga', 'Repetições'] },
      { tipo: 'CHAMADA_FINAL', fundo: 'DESTAQUE', titulo: 'Salve para o próximo treino', texto: 'E me conte: você anota?' },
    ],
    legenda: 'Anote hoje.\nAmanhã você agradece.',
    hashtags: ['treino', 'rotina'],
  });
});

test.each([
  ['Página 1\nUm\n\ncorpo\nPágina 2:\nDois', ['Um', 'Dois']],
  ['Slide 1: Um\ncorpo\r\nSlide 2 - Dois', ['Um', 'Dois']],
  ['1/2\nUm\n\ncorpo\n2/2\nDois', ['Um', 'Dois']],
  ['Um\n\ncorpo\n---\nDois', ['Um', 'Dois']],
])('marcada, a página vai até a próxima marca, mesmo com linha em branco: %j', (texto, titulos) => {
  const { paginas } = dividirTexto(texto);
  expect(paginas.map((p) => p.titulo)).toEqual(titulos);
  expect(paginas[0].texto).toBe('corpo');
});

test.each(['25/12', '24/7', '3/4', '2/2'])('"%s" sozinho na linha é texto, não marca de página', (linha) => {
  const { paginas } = dividirTexto(`Título\n${linha}\ncorpo`);
  expect(paginas).toEqual([{ tipo: 'TEXTO', fundo: 'LISO', titulo: 'Título', texto: `${linha} corpo` }]);
});

test('n/m só marca na sequência a partir de 1, com o mesmo total', () => {
  const { paginas } = dividirTexto('1/2\nUm\n3/4\n24/7\n2/2\nDois');
  expect(paginas.map((p) => [p.titulo, p.texto])).toEqual([['Um', '3/4 24/7'], ['Dois', undefined]]);
});

test.each([
  ['6. Seis\n7. Sete'],
  ['3) Três\n2) Dois\n1) Um'],
])('lista numerada fora de 1, 2, 3 fica como texto, com os números: %j', (lista) => {
  const [pagina] = dividirTexto(`Título\n${lista}`).paginas;
  expect([pagina.tipo, pagina.texto]).toEqual(['TEXTO', lista.replace(/\n/g, ' ')]);
});

test('lista numerada em ordem vira Lista', () => {
  expect(dividirTexto('Título\n1. Um\n2) Dois').paginas[0].itens).toEqual(['Um', 'Dois']);
});

test('nada é cortado: título comprido vira texto, texto comprido continua na página seguinte e lista grande fica como texto', () => {
  const frase = 'Esta frase tem um tamanho comum e termina aqui. ';
  const comprido = `Título\n${frase.repeat(25)}\n\n${'palavra '.repeat(30)}\n\nLista\n${Array.from({ length: 9 }, (_, i) => `- item ${i}`).join('\n')}`;
  const { paginas } = dividirTexto(comprido);
  expect(palavras(escrito(paginas))).toEqual(palavras(comprido));
  for (const p of paginas) {
    expect((p.titulo ?? '').length).toBeLessThanOrEqual(120);
    expect((p.texto ?? '').length).toBeLessThanOrEqual(500);
  }
  expect(paginas[1].titulo).toBe('');
  expect(paginas[0].texto).toMatch(/aqui\.$/);
});

test('hashtag além do limite fica na legenda, e palavra sem espaço também se divide', () => {
  const { hashtags, legenda } = dividirTexto('Um\n\n#a #b #c #d #e #f #g');
  expect([hashtags, legenda]).toEqual([['a', 'b', 'c', 'd', 'e'], '#f #g']);
  expect(dividirTexto('x'.repeat(1100)).paginas.map((p) => p.texto?.length)).toEqual([500, 500, 100]);
});

test('uma página só não vira capa nem chamada final; vazio não tem página', () => {
  expect(dividirTexto('Só uma').paginas).toEqual([{ tipo: 'TEXTO', fundo: 'LISO', titulo: 'Só uma' }]);
  expect(dividirTexto(' \n\n ')).toEqual({ paginas: [], legenda: '', hashtags: [] });
});

test('as imagens começam na segunda página, e a tela diz o que falta', () => {
  expect([0, 1, 3].map(lugaresDasImagens)).toEqual([[], [0], [1, 2, 0]]);
  const de = (n: number) => dividirTexto(Array.from({ length: n }, (_, i) => `P${i}`).join('\n\n'));
  expect(motivoDoTexto(de(0), 0)).toMatch(/Cole o texto/);
  expect(motivoDoTexto(de(11), 0)).toMatch(/11 páginas/);
  expect(motivoDoTexto(de(2), 3)).toMatch(/mais imagens/);
  expect(motivoDoTexto(de(10), 10)).toBeNull();
  expect(motivoDoTexto(dividirTexto(`Um\n\nLegenda: ${'a '.repeat(1200)}`), 0)).toMatch(/legenda/);
});

test('o nome do post sai da primeira página, sem passar do limite', () => {
  expect(nomeDoTexto(dividirTexto('Um\n\nDois').paginas)).toBe('Um');
  expect(nomeDoTexto([{ titulo: '', texto: 'palavra '.repeat(40) }]).length).toBeLessThanOrEqual(100);
});

test('trocar a ordem refaz a capa e a chamada final, sem mexer na lista nem na imagem', () => {
  const [capa, texto, , fim] = dividirTexto(COLADO).paginas;
  expect(comPapeis([fim, { ...texto, imagemId: 'x' }, capa]).map((p) => [p.tipo, p.fundo])).toEqual([['CAPA', 'LISO'], ['TEXTO', 'IMAGEM'], ['CHAMADA_FINAL', 'DESTAQUE']]);
});

test('ajuste: limite, páginas do previsto e post de feedback fora', () => {
  expect(motivoDoAjuste('   ')).toMatch(/Cole o texto/);
  expect(motivoDoAjuste('a'.repeat(6001))).toMatch(/6\.000/);
  expect(motivoDoAjuste('a'.repeat(6000))).toBeNull();
  // A mesma conta da API: 400 caracteres por página, de 1 a 10.
  expect([0, 400, 401, 9000].map((n) => paginasDoAjuste('a'.repeat(n)))).toEqual([1, 1, 2, 10]);
  expect(podeAjustar([{ tipo: 'TEXTO' }, { tipo: 'LISTA', origens: [] }])).toBe(true);
  expect(podeAjustar([{ tipo: 'TEXTO' }, { tipo: 'FEEDBACKS' }])).toBe(false);
  expect(podeAjustar([{ tipo: 'TEXTO', origens: ['a'] }])).toBe(false);
});

test('ajuste: a chave só muda quando o texto muda', () => {
  let n = 0;
  const nova = () => `chave-${++n}`;
  const primeira = tentativaDoAjuste(null, 'Um', nova);
  expect(tentativaDoAjuste(primeira, ' Um\n', nova)).toEqual(primeira);
  expect(tentativaDoAjuste(primeira, 'Dois', nova)).toEqual({ chave: 'chave-2', texto: 'Dois' });
});
