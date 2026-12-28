import type { ConteudoMobilidadeApi } from '../api/tipos';
import {
  alturaDoBloco,
  acaoDoDia, legendaDoDia, passosDaMobilidade, primeiroQueFalta, proximoPasso, textoDoQueFalta, textoDoQueFaltou, textoDosFeitos,
  textoDosFeitosNoDia,
} from './mobilidadePassoAPasso';

const conteudo: ConteudoMobilidadeApi = {
  orientacoes: null,
  secoes: [
    { uid: 's1', titulo: 'Soltura', itens: [
      { uid: 'a', nome: 'Gato e vaca', prescricao: ' 30 s ', videoUrl: 'https://youtu.be/dQw4w9WgXcQ', observacao: ' Sem pressa. ' },
      { uid: 'b', nome: 'Lunge', prescricao: null, videoUrl: 'https://exemplo.test/x' },
    ] },
    { uid: 's2', titulo: ' ', itens: [{ uid: 'c', nome: 'Borboleta', prescricao: '2 x 10', videoUrl: null }] },
  ],
};
const passos = passosDaMobilidade(conteudo);
const feitos = (...uids: string[]) => new Set(uids);

it('a fila segue a ordem dos blocos e leva dose, observação e vídeo só quando existem', () => {
  expect(passos).toEqual([
    { uid: 'a', secaoUid: 's1', bloco: 'Soltura', nome: 'Gato e vaca', dose: '30 s', observacao: 'Sem pressa.', video: 'https://youtu.be/dQw4w9WgXcQ' },
    { uid: 'b', secaoUid: 's1', bloco: 'Soltura', nome: 'Lunge', dose: null, observacao: null, video: null },
    { uid: 'c', secaoUid: 's2', bloco: 'Mobilidade', nome: 'Borboleta', dose: '2 x 10', observacao: null, video: null },
  ]);
});

it('abre no primeiro que falta; com tudo feito, no fim', () => {
  expect(primeiroQueFalta(passos, feitos())).toBe(0);
  expect(primeiroQueFalta(passos, feitos('a'))).toBe(1);
  expect(primeiroQueFalta(passos, feitos('a', 'b', 'c'))).toBeNull();
});

it('avança na ordem e, ao fazer os que faltam, pula o que já está feito', () => {
  expect(proximoPasso(passos, 0, feitos('b'), false)).toBe(1);
  expect(proximoPasso(passos, 0, feitos('b'), true)).toBe(2);
  expect(proximoPasso(passos, 2, feitos(), false)).toBeNull();
  expect(proximoPasso(passos, 0, feitos('b', 'c'), true)).toBeNull();
});

it('a ação do dia', () => {
  expect(acaoDoDia({ feitos: 0, total: 7 })).toBe('comecar');
  expect(acaoDoDia({ feitos: 3, total: 7 })).toBe('continuar');
  expect(acaoDoDia({ feitos: 7, total: 7 })).toBe('resumo');
  expect(acaoDoDia({ feitos: 0, total: 0 })).toBe('comecar');
});

it('os textos, no singular e no plural, hoje e em outro dia', () => {
  expect(textoDosFeitos({ feitos: 3, total: 7 })).toBe('3 de 7 feitos');
  expect(textoDosFeitos({ feitos: 0, total: 1 })).toBe('0 de 1 feito');
  expect(textoDosFeitosNoDia({ feitos: 3, total: 7 }, '2026-10-19', '2026-10-19')).toBe('3 de 7 feitos hoje');
  expect(textoDosFeitosNoDia({ feitos: 7, total: 7 }, '2026-10-14', '2026-10-19')).toBe('7 de 7 feitos em 14/10');
  expect([textoDoQueFalta(1), textoDoQueFalta(4), textoDoQueFaltou(1), textoDoQueFaltou(2)]).toEqual(['Falta 1', 'Faltam 4', 'Faltou 1', 'Faltaram 2']);
});

it('a legenda do dia traz o número só quando o ✓ ocupou o lugar dele', () => {
  expect(legendaDoDia('2026-10-19', '2026-10-19', true)).toBe('hoje');
  expect(legendaDoDia('2026-10-18', '2026-10-19', false)).toBe('dom');
  expect(legendaDoDia('2026-10-14', '2026-10-19', true)).toBe('qua 14');
});

test('altura do bloco: uma linha quando recolhido; aberto, cresce com itens, dose e observação', () => {
  const item = { prescricao: null };
  expect(alturaDoBloco([item, item], true)).toBe(alturaDoBloco([item], true));
  expect(alturaDoBloco([item, item], false)).toBeGreaterThan(alturaDoBloco([item], false));
  expect(alturaDoBloco([{ prescricao: '30 s', observacao: 'Devagar.' }], false)).toBeGreaterThan(alturaDoBloco([item], false));
});
