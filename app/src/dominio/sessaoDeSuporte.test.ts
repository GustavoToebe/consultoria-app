import { codigoDeSuporte, textoDaFaixaDoSuporte } from './sessaoDeSuporte';

const CODIGO = 'aB3_-'.repeat(8) + 'xyz';

describe('codigoDeSuporte', () => {
  it('lê o código de 43 caracteres do fragmento, com ou sem #', () => {
    expect(CODIGO).toHaveLength(43);
    expect(codigoDeSuporte(`#codigo=${CODIGO}`)).toBe(CODIGO);
    expect(codigoDeSuporte(`codigo=${CODIGO}`)).toBe(CODIGO);
  });

  it('recusa fragmento vazio, curto, longo ou com caractere fora do base64url', () => {
    expect(codigoDeSuporte('')).toBeNull();
    expect(codigoDeSuporte('#codigo=')).toBeNull();
    expect(codigoDeSuporte(`#codigo=${CODIGO.slice(1)}`)).toBeNull();
    expect(codigoDeSuporte(`#codigo=${CODIGO}a`)).toBeNull();
    expect(codigoDeSuporte(`#codigo=${CODIGO.slice(1)}=`)).toBeNull();
    expect(codigoDeSuporte(`#outro=${CODIGO}`)).toBeNull();
  });
});

describe('textoDaFaixaDoSuporte', () => {
  it('diz quem é o operador', () => {
    expect(textoDaFaixaDoSuporte(' Operadora Fictícia ')).toBe('Modo suporte — Operadora Fictícia');
  });

  it('sem nome, não deixa a faixa vazia', () => {
    expect(textoDaFaixaDoSuporte('  ')).toBe('Modo suporte — operador da Central');
  });
});
