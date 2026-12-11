import { trechosComTags } from './destaqueDeTags';
import { tagsDesconhecidas, tagsDoTipoLayout } from './tagsDeLayout';

const TAGS = tagsDoTipoLayout('CONTRATO');

describe('trechosComTags', () => {
  it('separa texto, tag do tipo e tag desconhecida, com a posição de cada trecho', () => {
    expect(trechosComTags('Olá #PESSOA.PRIMEIRO_NOME#, veja #CONTRATO.MULTA#.', TAGS)).toEqual([
      { texto: 'Olá ', tipo: 'texto', inicio: 0 },
      { texto: '#PESSOA.PRIMEIRO_NOME#', tipo: 'tag', inicio: 4 },
      { texto: ', veja ', tipo: 'texto', inicio: 26 },
      { texto: '#CONTRATO.MULTA#', tipo: 'desconhecida', inicio: 33 },
      { texto: '.', tipo: 'texto', inicio: 49 },
    ]);
  });

  it('tag colada a texto conta (como no envio), e duas tags coladas são duas', () => {
    expect(trechosComTags('Olá#PESSOA.NOME#!', TAGS).map((t) => [t.texto, t.tipo])).toEqual([
      ['Olá', 'texto'], ['#PESSOA.NOME#', 'tag'], ['!', 'texto'],
    ]);
    expect(trechosComTags('#PESSOA.NOME##LINK.CONTRATO#', TAGS).map((t) => t.tipo)).toEqual(['tag', 'tag']);
  });

  it('minúscula ou sem o # de fechar não é tag', () => {
    expect(trechosComTags('#pessoa.nome# e #PESSOA.NOME', TAGS)).toEqual([{ texto: '#pessoa.nome# e #PESSOA.NOME', tipo: 'texto', inicio: 0 }]);
  });

  it('o âmbar é exatamente o que a validação recusa ao salvar', () => {
    const texto = 'Oi #PESSOA.NOME#, #X.Y# e #COBRANCA.VALOR#';
    const ambar = trechosComTags(texto, TAGS).filter((t) => t.tipo === 'desconhecida').map((t) => t.texto);
    expect(ambar).toEqual(tagsDesconhecidas(texto, TAGS));
  });

  it('texto vazio não tem trecho', () => {
    expect(trechosComTags('', TAGS)).toEqual([]);
  });
});
