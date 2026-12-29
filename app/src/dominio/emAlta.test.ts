import type { ItemEmAlta } from '../api/posts';
import { caminhoDaReferencia, enderecoDoItem, ideiaDeReferencia, linhaDoItem, rodapeDoEmAlta, subtituloDoEmAlta, subtituloDoItem } from './emAlta';
import { LIMITES_DO_POST } from './post';

const VIDEO: ItemEmAlta = { origem: 'YOUTUBE', rede: 'YOUTUBE', titulo: 'TÍTULO DO CANAL', porQue: 'Mostra um erro comum.', comoAdaptar: 'Grave a sua correção.', link: 'https://www.youtube.com/watch?v=abcdefghijk', canal: 'Canal Fictício', data: '2026-12-28' };
const DA_EQUIPE: ItemEmAlta = { ...VIDEO, origem: 'EQUIPE', rede: 'INSTAGRAM', titulo: 'Formato de lista', canal: null };
const ideiaDe = (endereco: string) => new URLSearchParams(endereco.split('?')[1]).get('ideia')!;

test('o YouTube só aparece no subtítulo quando há vídeo, e o rodapé usa a data real da busca', () => {
  expect(subtituloDoEmAlta([DA_EQUIPE])).toBe('Escolhido pela equipe do Overtraining, com o link do original.');
  expect(subtituloDoEmAlta([VIDEO])).toBe('Vídeos curtos do YouTube, com o link do original.');
  expect(subtituloDoEmAlta([DA_EQUIPE, VIDEO])).toContain('equipe do Overtraining e vídeos curtos do YouTube');
  expect(rodapeDoEmAlta('2026-12-29', '2026-12-29')).toContain('Atualizado hoje.');
  expect(rodapeDoEmAlta('2026-12-28', '2026-12-29')).toContain('Atualizado ontem.');
  expect(rodapeDoEmAlta('2026-12-24', '2026-12-29')).toContain('Atualizado em 24/12/2026.');
});

test('cada origem diz de onde veio e quando', () => {
  expect(linhaDoItem(VIDEO)).toBe('Canal Fictício · 28/12');
  expect(linhaDoItem(DA_EQUIPE)).toBe('Escolhido pela equipe em 28/12');
  expect(subtituloDoItem(VIDEO)).toBe('YouTube · Canal Fictício · publicado em 28/12');
  expect(subtituloDoItem(DA_EQUIPE)).toBe('Instagram · escolhido em 28/12');
});

test('ao Over vai o texto do Overtraining, sem o título do canal, com o pedido de versão própria', () => {
  const doVideo = ideiaDe(enderecoDoItem(VIDEO, true));
  expect(doVideo).not.toContain('TÍTULO DO CANAL');
  expect(doVideo).toContain('Grave a sua correção.');
  expect(doVideo).toContain('sem copiar o original');
  expect(ideiaDe(enderecoDoItem(DA_EQUIPE, true)).startsWith('Formato de lista\n')).toBe(true);
  expect(enderecoDoItem(VIDEO, false)).toBe('/treinador/posts/novo');
});

test('o pedido longo é cortado sem perder a instrução de não copiar', () => {
  const ideia = ideiaDeReferencia(['a'.repeat(400), 'b'.repeat(600)]);
  expect(ideia.length).toBeLessThanOrEqual(LIMITES_DO_POST.ideia);
  expect(ideia.endsWith('sem copiar o original.')).toBe(true);
});

test('print vale mais que link; só o texto não gasta; vazio não anda', () => {
  expect(caminhoDaReferencia({ link: 'https://exemplo.com.br/n', nota: '', temPrint: true })).toBe('PRINT');
  expect(caminhoDaReferencia({ link: 'https://exemplo.com.br/n', nota: 'gostei', temPrint: false })).toBe('LINK');
  expect(caminhoDaReferencia({ link: '  ', nota: 'gostei', temPrint: false })).toBe('DIRETO');
  expect(caminhoDaReferencia({ link: '', nota: ' ', temPrint: false })).toBeNull();
});
