import { bytesPorPrint, caberNoItem, caracteresDasLegendas, comCampoLivre, erroDaLegenda, erroDoEnvio, gruposDaSecaoDosPosts, itemDoErro, linhasQueCabem, textoDaSecaoDosPosts } from './aprenderComPosts';
import { OPCOES_DE_SECAO, TITULOS_DAS_SECOES } from './comoEuTrabalho';

describe('Ensinar com os seus posts', () => {
  it('conta legendas e prints juntos, de 5 a 20, e ignora o campo em branco', () => {
    expect(erroDoEnvio(['a', 'b', ' ', 'c', 'd'], 0)).toBe('Envie pelo menos 5 posts (há 4).');
    expect(erroDoEnvio(['a', 'b', 'c'], 2)).toBeNull();
    expect(erroDoEnvio([], 21)).toBe('Envie no máximo 20 posts (há 21).');
    expect(erroDoEnvio(['x'.repeat(2201)], 4)).toBe('A legenda 1 passa de 2200 caracteres.');
    expect(caracteresDasLegendas([' abc ', '', 'de'])).toBe(5);
  });

  it('conta o campo da tela no erro e deixa sempre um campo livre', () => {
    expect(erroDoEnvio(['a', '', 'x'.repeat(2201), 'b', 'c', 'd'], 0)).toBe('A legenda 3 passa de 2200 caracteres.');
    expect(erroDaLegenda('x'.repeat(2200))).toBeNull();
    expect(erroDaLegenda('x'.repeat(8400))).toBe('Tem 8.400 caracteres e cabem 2.200. Cole uma legenda por campo.');
    expect(comCampoLivre([], 0)).toEqual(['']);
    expect(comCampoLivre(['a', ''], 0)).toEqual(['a', '']);
    expect(comCampoLivre(['a'], 18)).toEqual(['a', '']);
    expect(comCampoLivre(['a'], 19)).toEqual(['a']);
  });

  it('diz quantas linhas cabem: ler de novo troca as que a seção já tem', () => {
    const secoes = [{ secao: 'POSTS' as const, titulo: 'Nos meus posts', texto: 'Jeito: a\nJeito: b', versao: '1' }];
    expect(linhasQueCabem({ secoes, total: 95, maximo: 100 })).toBe(7);
    expect(linhasQueCabem({ secoes: [], total: 100, maximo: 100 })).toBe(0);
  });

  it('acha o item da linha recusada, mesmo com vazia e repetida no caminho', () => {
    const grupos = { jeitoDeFalar: ['Frases curtas', '', 'frases curtas'], assuntos: ['Fale  com a Ana'], formatos: [], evitar: [] };
    const enviado = 'Jeito: Frases curtas\nAssunto frequente: Fale com a Ana';
    expect(itemDoErro('Linha 2: não guarde nome.', enviado, grupos)).toEqual({ grupo: 'assuntos', indice: 0 });
    expect(itemDoErro('Cabem 100 combinados na consultoria.', enviado, grupos)).toBeNull();
  });

  it('divide o teto do envio entre os prints', () => {
    expect(bytesPorPrint(1)).toBe(900 * 1024);
    expect(20 * bytesPorPrint(20)).toBeLessThan(6 * 1024 * 1024);
  });

  it('guarda os quatro grupos como linhas com rótulo e lê de volta', () => {
    const grupos = { jeitoDeFalar: ['Frases curtas'], assuntos: ['Organização', '  '], formatos: ['Mito e verdade'], evitar: ['Prometer prazo'] };
    const texto = textoDaSecaoDosPosts(grupos);
    expect(texto).toBe('Jeito: Frases curtas\nAssunto frequente: Organização\nFormato mais usado: Mito e verdade\nEvitar: Prometer prazo');
    expect(gruposDaSecaoDosPosts(`${texto}\nEscrita à mão`)).toEqual({ ...grupos, assuntos: ['Organização'], jeitoDeFalar: ['Frases curtas', 'Escrita à mão'] });
    expect(textoDaSecaoDosPosts({ jeitoDeFalar: [], assuntos: [], formatos: [], evitar: [] })).toBe('');
    expect(caberNoItem('formatos')).toBe(220);
  });

  it('a seção dos posts aparece no Como eu trabalho, mas não recebe combinado da conversa', () => {
    expect(TITULOS_DAS_SECOES.POSTS).toBe('Nos meus posts');
    expect(OPCOES_DE_SECAO.map((o) => o.valor)).not.toContain('POSTS');
  });
});
