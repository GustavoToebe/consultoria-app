import { localizar } from './caminhos';
import type { ConteudoMobilidade } from './mobilidade';
import {
  correcaoDaSecao, juntarValidacoes, metaDaSecao, pendenciasDoItem, problemasDaMobilidade, resumoDaMobilidade, resumoDoSobre, textoDasPendencias, textoDosTotais,
  validarMobilidade,
} from './resumoDaMobilidade';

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

  it('lista as pendências na ordem da tela, com seção e item no texto, o caminho do campo e se é erro', () => {
    expect(resumoDaMobilidade(CONTEUDO).pendencias).toEqual([
      { tipo: 'semPrescricao', secaoUid: 's1', itemUid: 'i2', caminho: 'secoes[0].itens[1].prescricao', erro: false, texto: 'Aquecimento · Lunge sem prescrição' },
      { tipo: 'semNome', secaoUid: 's1', itemUid: 'i3', caminho: 'secoes[0].itens[2].nome', erro: true, texto: 'Aquecimento · Item 3 sem nome' },
      { tipo: 'linkInvalido', secaoUid: 's1', itemUid: 'i3', caminho: 'secoes[0].itens[2].videoUrl', erro: true, texto: 'Aquecimento · Item 3 com link de vídeo inválido' },
      { tipo: 'secaoSemNome', secaoUid: 's2', itemUid: null, caminho: 'secoes[1].titulo', erro: false, texto: 'Seção 2 sem nome' },
      { tipo: 'secaoSemItem', secaoUid: 's2', itemUid: null, caminho: 'secoes[1].itens', erro: true, texto: 'Seção 2 sem item' },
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

// As seis regras da validação (pedido de 11/12), cada uma sozinha num plano que, fora ela, está completo.
describe('validarMobilidade', () => {
  const ok = (): ConteudoMobilidade => ({ orientacoes: '', secoes: [{ uid: 's1', titulo: 'Aquecimento', itens: [item('i1', 'Gato-vaca', '2 x 10', VIDEO, 'Sem dor.')] }] });
  const comItem = (mudanca: Partial<ReturnType<typeof item>>): ConteudoMobilidade => {
    const c = ok();
    c.secoes[0].itens[0] = { ...c.secoes[0].itens[0], ...mudanca };
    return c;
  };

  it('sem problema nenhum: nada a corrigir nem a revisar', () => {
    expect(validarMobilidade(ok())).toEqual({ erros: [], avisos: [] });
    expect(problemasDaMobilidade(ok())).toEqual([]);
  });

  it('seção sem nome: aviso no título da seção (a API também só avisa)', () => {
    const c = ok();
    c.secoes[0].titulo = '   ';
    expect(validarMobilidade(c)).toEqual({ erros: [], avisos: [{ caminho: 'secoes[0].titulo', mensagem: 'Seção sem título.' }] });
  });

  it('seção sem nenhum item: erro', () => {
    const c = ok();
    c.secoes[0].itens = [];
    expect(validarMobilidade(c)).toEqual({ erros: [{ caminho: 'secoes[0].itens', mensagem: 'Seção sem item.' }], avisos: [] });
  });

  it('item sem nome: erro', () => {
    expect(validarMobilidade(comItem({ nome: ' ' }))).toEqual({ erros: [{ caminho: 'secoes[0].itens[0].nome', mensagem: 'Item sem nome.' }], avisos: [] });
  });

  it('item sem prescrição: aviso (o aluno vê "—")', () => {
    expect(validarMobilidade(comItem({ prescricao: '' }))).toEqual({ erros: [], avisos: [{ caminho: 'secoes[0].itens[0].prescricao', mensagem: 'Item sem prescrição: o aluno vê “—”.' }] });
  });

  it('link de vídeo preenchido mas inválido: erro; vazio não é problema', () => {
    for (const videoUrl of ['https://exemplo.com/v', 'youtube', 'http://']) {
      expect(validarMobilidade(comItem({ videoUrl })).erros).toEqual([{ caminho: 'secoes[0].itens[0].videoUrl', mensagem: 'Link de vídeo não aceito. Use um link https do YouTube.' }]);
    }
    expect(validarMobilidade(comItem({ videoUrl: '  ' }))).toEqual({ erros: [], avisos: [] });
  });

  it('observação acima de 300 (depois de aparar): erro; 300 cabe', () => {
    expect(validarMobilidade(comItem({ observacao: 'a'.repeat(301) })).erros).toEqual([{ caminho: 'secoes[0].itens[0].observacao', mensagem: 'Observação com mais de 300 caracteres.' }]);
    expect(validarMobilidade(comItem({ observacao: ` ${'a'.repeat(300)} ` }))).toEqual({ erros: [], avisos: [] });
  });

  it('o caminho aponta o lugar certo na lista de problemas (seção pelo título, item pelo nome)', () => {
    expect(localizar(CONTEUDO, 'secoes[0].itens[1].prescricao')).toEqual({ texto: 'Aquecimento › Lunge', uids: ['s1', 'i2'] });
    expect(localizar(CONTEUDO, 'secoes[1].titulo')).toEqual({ texto: 'seção 2', uids: ['s2'] });
  });

  it('juntar o resultado do servidor com o local: o que só um tem (o período, a prescrição) fica, sem repetir', () => {
    const local = validarMobilidade(comItem({ prescricao: '', nome: '' }));
    const servidor = { erros: [{ caminho: 'secoes[0].itens[0].nome', mensagem: 'Item sem nome.' }], avisos: [{ caminho: 'fim', mensagem: 'O fim do período é antes do início.' }] };
    expect(juntarValidacoes(servidor, local)).toEqual({ erros: servidor.erros, avisos: [servidor.avisos[0], local.avisos[0]] });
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
