import { bytesPorPrint, caberNoItem, caracteresDasLegendas, erroDoEnvio, gruposDaSecaoDosPosts, textoDaSecaoDosPosts } from './aprenderComPosts';
import { OPCOES_DE_SECAO, TITULOS_DAS_SECOES } from './comoEuTrabalho';

describe('Ensinar com os seus posts', () => {
  it('conta legendas e prints juntos, de 5 a 20, e ignora o campo em branco', () => {
    expect(erroDoEnvio(['a', 'b', ' ', 'c', 'd'], 0)).toBe('Envie pelo menos 5 posts (há 4).');
    expect(erroDoEnvio(['a', 'b', 'c'], 2)).toBeNull();
    expect(erroDoEnvio([], 21)).toBe('Envie no máximo 20 posts (há 21).');
    expect(erroDoEnvio(['x'.repeat(2201)], 4)).toBe('A legenda 1 passa de 2200 caracteres.');
    expect(caracteresDasLegendas([' abc ', '', 'de'])).toBe(5);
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
