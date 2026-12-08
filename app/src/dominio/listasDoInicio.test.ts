import type { Inadimplente } from '../api/financeiroTipos';
import type { AtualizacaoDaLista } from '../api/tipos';
import { itensParaRevisar, itensVencidas, linhasNasListasDoInicio, listaDoBloco, listaQueFalhou, TETO_DE_LINHAS, type ItemDaListaDoBloco } from './listasDoInicio';

const HOJE = '2026-10-19';
const item = (n: number): ItemDaListaDoBloco => ({ chave: `k${n}`, nome: `Pessoa Fictícia ${n}`, direita: null, falado: `Pessoa Fictícia ${n}`, href: `/treinador/alunos/a${n}` });
const folha = { tipo: 'folha', folha: 'semRegistro' } as const;

describe('linhasNasListasDoInicio: só onde sobra altura (D6 e D7)', () => {
  it('monitores comuns e o 21:9 baixo ficam sem lista', () => {
    expect(linhasNasListasDoInicio({ alturaVisivel: 720, colunas: 4 })).toBe(0);
    expect(linhasNasListasDoInicio({ alturaVisivel: 768, colunas: 4 })).toBe(0);
    expect(linhasNasListasDoInicio({ alturaVisivel: 1080, colunas: 5 })).toBe(0);
    // 2560×1080: 6 colunas, mas sem altura sobrando.
    expect(linhasNasListasDoInicio({ alturaVisivel: 1080, colunas: 6 })).toBe(0);
  });

  it('janela estreita e alta não liga: precisa das 6 colunas', () => {
    expect(linhasNasListasDoInicio({ alturaVisivel: 1440, colunas: 5 })).toBe(0);
    expect(linhasNasListasDoInicio({ alturaVisivel: 2000, colunas: 1 })).toBe(0);
  });

  it('3440×1440 no navegador (~1250 a 1320 de página) liga; 1440 inteiro chega ao teto', () => {
    expect(linhasNasListasDoInicio({ alturaVisivel: 1250, colunas: 6 })).toBeGreaterThan(0);
    expect(linhasNasListasDoInicio({ alturaVisivel: 1440, colunas: 6 })).toBe(TETO_DE_LINHAS);
    expect(linhasNasListasDoInicio({ alturaVisivel: 3000, colunas: 6 })).toBe(TETO_DE_LINHAS);
  });

  it('o texto ampliado pede mais altura por linha (ou tira a lista)', () => {
    const normal = linhasNasListasDoInicio({ alturaVisivel: 1250, colunas: 6 });
    expect(linhasNasListasDoInicio({ alturaVisivel: 1250, colunas: 6, fatorTexto: 1.15 })).toBeLessThan(normal);
  });

  it('altura inválida não liga', () => {
    expect(linhasNasListasDoInicio({ alturaVisivel: Number.NaN, colunas: 6 })).toBe(0);
    expect(linhasNasListasDoInicio({ alturaVisivel: 0, colunas: 6 })).toBe(0);
  });
});

describe('listaDoBloco: teto e "Ver todos (N)"', () => {
  it('sem linhas ou sem ninguém, não há lista (o cartão já diz 0)', () => {
    expect(listaDoBloco('Para revisar', [item(1)], 1, 0, folha)).toBeNull();
    expect(listaDoBloco('Para revisar', [], 0, 5, folha)).toBeNull();
    // Página vazia com total: sem o rótulo sozinho com "Ver todos".
    expect(listaDoBloco('Com cobrança vencida', [], 4, 5, folha)).toBeNull();
  });

  it('corta no teto e conta pelo total da API, não pelo que veio', () => {
    const l = listaDoBloco('Sem registro há 7 dias', Array.from({ length: 20 }, (_, i) => item(i)), 64, 5, folha)!;
    expect(l.itens.map((i) => i.chave)).toEqual(['k0', 'k1', 'k2', 'k3', 'k4']);
    expect(l.verTodos).toEqual({ rotulo: 'Ver todos (64)', destino: folha });
    expect(l.falhou).toBe(false);
  });

  it('cabe tudo: sem "Ver todos"; total abaixo do que veio não encolhe', () => {
    expect(listaDoBloco('A renovar em 7 dias', [item(1), item(2)], 2, 5, folha)!.verTodos).toBeNull();
    expect(listaDoBloco('A renovar em 7 dias', [item(1), item(2)], 0, 5, folha)!.itens).toHaveLength(2);
    expect(listaDoBloco('X', Array.from({ length: 3 }, (_, i) => item(i)), 1200, 3, folha)!.verTodos?.rotulo).toBe('Ver todos (1.200)');
  });

  it('falhou: só o rótulo e o aviso', () => {
    expect(listaQueFalhou('Para revisar')).toEqual({ rotulo: 'Para revisar', itens: [], verTodos: null, falhou: true });
  });
});

describe('itens das listas', () => {
  it('Para revisar abre a revisão na fila de "Para revisar" (com o Meus)', () => {
    const a: AtualizacaoDaLista = { id: 'at1', pastaId: 'p1', alunoId: 'a1', nomeAluno: 'Aluna Fictícia', dataAtualizacao: '2026-10-12', fase: 'ENVIADA', diasParaData: 0, diasDeAtraso: 0, atrasoAte: null };
    const [i] = itensParaRevisar({ itens: [a] }, true, HOJE);
    expect(i).toEqual({ chave: 'p1', nome: 'Aluna Fictícia', direita: '12/10', falado: 'Aluna Fictícia, atualização de 12/10. Abrir a revisão', href: '/treinador/atualizacoes/at1?situacao=PARA_REVISAR&meus=true' });
    expect(itensParaRevisar({ itens: [{ ...a, nomeAluno: null }] }, false, HOJE)[0]).toMatchObject({ nome: 'Aluno', href: '/treinador/atualizacoes/at1?situacao=PARA_REVISAR' });
  });

  it('Vencidas: nome e maior atraso, sem valor; abre a ficha', () => {
    const d: Inadimplente = { alunoId: 'a/2', alunoNome: 'Pessoa Fictícia', totalCentavos: 99_00, cobrancasEmAberto: 2, maiorAtrasoDias: 44, cobrancaMaisAntigaId: 'c1', ultimoLembreteEm: null };
    const [i] = itensVencidas({ itens: [d] });
    expect(i).toEqual({ chave: 'a/2', nome: 'Pessoa Fictícia', direita: '44 dias', falado: 'Pessoa Fictícia, atraso de 44 dias. Abrir a ficha', href: '/treinador/alunos/a%2F2?aba=ficha' });
    expect(JSON.stringify(i)).not.toContain('99');
    expect(itensVencidas({ itens: [{ ...d, alunoNome: null, maiorAtrasoDias: 1 }] })[0]).toMatchObject({ nome: '—', direita: '1 dia' });
  });
});
