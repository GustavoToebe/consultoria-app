import type { ConteudoMobilidade } from './mobilidade';
import { correcaoDaSecao, metaDaSecao, pendenciasDoItem, resumoDaMobilidade, resumoDoSobre, textoDasPendencias, textoDosTotais } from './resumoDaMobilidade';

const VIDEO = 'https://youtu.be/exemploFicticio';
const item = (uid: string, nome: string, prescricao = '2 x 10', videoUrl = '', observacao = '') => ({ uid, nome, prescricao, videoUrl, observacao });

const CONTEUDO: ConteudoMobilidade = {
  orientacoes: '',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [item('i1', 'Gato-vaca', '2 x 10', VIDEO), item('i2', 'Lunge', ''), item('i3', '', '30s', 'https://exemplo.com/v')] },
    { uid: 's2', titulo: '', itens: [] },
    { uid: 's3', titulo: 'Alongamento', itens: [item('i4', 'Posterior', '30s', VIDEO)] },
  ],
};

describe('resumoDaMobilidade', () => {
  it('conta seções, itens, itens com vídeo válido e itens por seção', () => {
    const r = resumoDaMobilidade(CONTEUDO);
    expect([r.secoes, r.itens, r.comVideo]).toEqual([3, 4, 2]);
    expect(r.porSecao).toEqual([{ uid: 's1', titulo: 'Aquecimento', itens: 3 }, { uid: 's2', titulo: 'Seção 2', itens: 0 }, { uid: 's3', titulo: 'Alongamento', itens: 1 }]);
  });

  it('lista as pendências na ordem da tela, com seção e item no texto', () => {
    expect(resumoDaMobilidade(CONTEUDO).pendencias).toEqual([
      { tipo: 'semPrescricao', secaoUid: 's1', itemUid: 'i2', texto: 'Aquecimento · Lunge sem prescrição' },
      { tipo: 'semNome', secaoUid: 's1', itemUid: 'i3', texto: 'Aquecimento · Item 3 sem nome' },
      { tipo: 'linkInvalido', secaoUid: 's1', itemUid: 'i3', texto: 'Aquecimento · Item 3 com link de vídeo inválido' },
      { tipo: 'secaoSemItem', secaoUid: 's2', itemUid: null, texto: 'Seção 2 sem item' },
    ]);
  });

  it('sem nada faltando, sem pendência; vazio é zero, nunca nulo', () => {
    const r = resumoDaMobilidade({ orientacoes: '', secoes: [] });
    expect([r.secoes, r.itens, r.comVideo, r.porSecao.length, r.pendencias.length]).toEqual([0, 0, 0, 0, 0]);
  });

  it('espaço em branco conta como vazio; link vazio não é pendência', () => {
    expect(pendenciasDoItem(item('x', '  ', '  ', '  '))).toEqual(['semNome', 'semPrescricao']);
    expect(pendenciasDoItem(item('x', 'Ok', '1 x 10', VIDEO))).toEqual([]);
    // A observação é opcional: sem ela não há pendência.
    expect(pendenciasDoItem(item('x', 'Ok', '1 x 10', '', ''))).toEqual([]);
  });
});

describe('textos do resumo', () => {
  it('singular e plural', () => {
    expect(textoDosTotais(3, 10)).toBe('3 seções · 10 itens');
    expect(textoDosTotais(1, 1)).toBe('1 seção · 1 item');
    expect(textoDasPendencias(1)).toBe('1 pendência');
    expect(textoDasPendencias(4)).toBe('4 pendências');
    expect(metaDaSecao(CONTEUDO.secoes[0])).toBe('3 itens');
    expect(metaDaSecao(CONTEUDO.secoes[2])).toBe('1 item');
    expect(metaDaSecao(CONTEUDO.secoes[1])).toBe('nenhum item');
  });

  it('"Sobre o modelo" recolhido: nome e se há orientações', () => {
    expect(resumoDoSobre('Mobilidade de quadril', 'Sem pressa.')).toBe('Mobilidade de quadril · com orientações');
    expect(resumoDoSobre('  ', '  ')).toBe('Sem nome · sem orientações');
  });
});

describe('correcaoDaSecao', () => {
  it('conta os itens que travam o salvar (sem nome, link inválido, observação longa); prescrição vazia não trava', () => {
    const ok = item('a', 'Gato-vaca', '', '', '');
    expect(correcaoDaSecao({ uid: 's', titulo: 'A', itens: [ok] })).toBeNull();
    expect(correcaoDaSecao({ uid: 's', titulo: 'A', itens: [] })).toBe('seção sem item');
    expect(correcaoDaSecao({ uid: 's', titulo: 'A', itens: [ok, item('b', '', '', 'https://exemplo.com/x', '')] })).toBe('corrigir 1 item');
    expect(correcaoDaSecao({ uid: 's', titulo: 'A', itens: [item('b', '', '', '', ''), item('c', 'Ok', '', '', 'x'.repeat(301))] })).toBe('corrigir 2 itens');
  });
});
