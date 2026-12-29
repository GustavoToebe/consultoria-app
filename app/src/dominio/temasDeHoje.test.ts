import type { TemaDeHoje } from '../api/posts';
import { linhasDaGrade } from './gradeDeIndicadores';
import { LIMITES_DO_POST } from './post';
import { cabecalhoDosTemas, colunasDosTemas, enderecoDoTema, postDoTema, siteDaFonte } from './temasDeHoje';

const TEMA: TemaDeHoje = { titulo: 'Sono & treino: 30% dormem mal?', resumo: 'O que a pesquisa ouviu, em poucas linhas.', categoria: 'ROTINA', link: 'https://www.exemplo.com.br/noticia/1', dataDaFonte: null };
const ideiaDe = (endereco: string) => new URLSearchParams(endereco.split('?')[1]).get('ideia');

test('o tema chega inteiro ao pedido do Over e cabe no campo da ideia', () => {
  const endereco = enderecoDoTema(TEMA, true);
  expect(endereco).toContain('over=1');
  expect(ideiaDe(endereco)).toBe(`${TEMA.titulo}\n${TEMA.resumo}`);
  expect(ideiaDe(enderecoDoTema({ ...TEMA, titulo: 'a'.repeat(80), resumo: 'b'.repeat(280) }, true))!.length).toBeLessThanOrEqual(LIMITES_DO_POST.ideia);
});

test('sem o Over, só o título vai, para a primeira página', () => {
  const endereco = enderecoDoTema(TEMA, false);
  expect(endereco).not.toContain('over=1');
  expect(ideiaDe(endereco)).toBe(TEMA.titulo);
  expect(postDoTema(TEMA.titulo).paginas).toEqual([{ titulo: TEMA.titulo }]);
  expect(postDoTema('Semana cheia\nResumo').titulo).toBe('Semana cheia');
});

test('o site da fonte aparece sem www e sem o caminho', () => {
  expect(siteDaFonte(TEMA.link)).toBe('exemplo.com.br');
  expect(siteDaFonte('https://exemplo.org')).toBe('exemplo.org');
});

test('uma coluna no celular; no resto, linhas equilibradas de um a oito temas', () => {
  for (const largura of [328, 358, 398]) expect(colunasDosTemas(largura, 8)).toBe(1);
  expect([1008, 1648].map((l) => colunasDosTemas(l, 8))).toEqual([4, 4]);
  expect([2288, 3104].map((l) => colunasDosTemas(l, 8))).toEqual([8, 8]);
  for (const largura of [1008, 1648, 2288, 3104]) {
    for (let total = 1; total <= 8; total++) {
      const linhas = linhasDaGrade(total, colunasDosTemas(largura, total));
      expect(Math.max(...linhas) - Math.min(...linhas)).toBeLessThanOrEqual(1);
    }
  }
});

test('o título e a linha de baixo só dizem "hoje" do que é de hoje', () => {
  // 08:10 UTC são 5:10 em Brasília.
  expect(cabecalhoDosTemas('2026-12-29', '2026-12-29T08:10:00Z', '2026-12-29')).toEqual({ titulo: 'Temas de hoje', atualizado: 'Atualizado hoje, às 5:10' });
  expect(cabecalhoDosTemas('2026-12-31', '2026-12-31T08:10:00.123456Z', '2027-01-01')).toEqual({ titulo: 'Últimos temas', atualizado: 'Atualizado ontem, às 5:10' });
  expect(cabecalhoDosTemas('2026-12-20', '2026-12-20T13:10:00Z', '2026-12-29')).toEqual({ titulo: 'Últimos temas', atualizado: 'Atualizado em 20/12/2026' });
});
