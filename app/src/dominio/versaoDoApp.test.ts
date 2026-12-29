import { barraVisivel, diaDaVersao, lerVersaoPublicada, SILENCIO_DO_DEPOIS_MS, situacaoDaVersao, textoDaVersaoEmUso, versaoEmbutidaValida } from './versaoDoApp';

const A = 'aaaaaaaaaaaa';
const B = 'bbbbbbbbbbbb';
const C = 'cccccccccccc';

describe('versaoDoApp', () => {
  it('versão embutida só vale no formato do hash', () => {
    expect(versaoEmbutidaValida(A)).toBe(A);
    expect(versaoEmbutidaValida(null)).toBeNull();
    expect(versaoEmbutidaValida('')).toBeNull();
    expect(versaoEmbutidaValida('__OVERTRAINING_SW_VERSION__')).toBeNull();
  });

  it('lê o version.json e recusa o que não é do formato (fallback do SPA, JSON torto)', () => {
    expect(lerVersaoPublicada({ versao: A, versaoMinima: null })).toEqual({ versao: A, versaoMinima: null });
    expect(lerVersaoPublicada({ versao: A })).toEqual({ versao: A, versaoMinima: null });
    expect(lerVersaoPublicada({ versao: A, versaoMinima: B })).toEqual({ versao: A, versaoMinima: B });
    expect(lerVersaoPublicada(null)).toBeNull();
    expect(lerVersaoPublicada('<!DOCTYPE html>')).toBeNull();
    expect(lerVersaoPublicada({ versao: 'abc' })).toBeNull();
    expect(lerVersaoPublicada({ versao: A, versaoMinima: 42 })).toBeNull();
  });

  it('compara a embutida com a publicada', () => {
    expect(situacaoDaVersao(A, { versao: A, versaoMinima: null })).toBe('atual');
    expect(situacaoDaVersao(A, { versao: B, versaoMinima: null })).toBe('nova');
    expect(situacaoDaVersao(null, { versao: B, versaoMinima: null })).toBe('atual');
    expect(situacaoDaVersao(A, null)).toBe('atual');
    // versaoMinima: a própria mínima continua valendo; qualquer outra (que não a atual) é obrigada.
    expect(situacaoDaVersao(A, { versao: B, versaoMinima: A })).toBe('nova');
    expect(situacaoDaVersao(C, { versao: B, versaoMinima: A })).toBe('obrigatoria');
    expect(situacaoDaVersao(B, { versao: B, versaoMinima: A })).toBe('atual');
  });

  it('já recarregou nesta aba rumo à versão publicada e voltou a antiga: não avisa de novo; versão mais nova avisa', () => {
    expect(situacaoDaVersao(A, { versao: B, versaoMinima: null }, B)).toBe('atual');
    expect(situacaoDaVersao(A, { versao: B, versaoMinima: C }, B)).toBe('atual');
    expect(situacaoDaVersao(A, { versao: C, versaoMinima: null }, B)).toBe('nova');
    expect(situacaoDaVersao(A, { versao: B, versaoMinima: null }, null)).toBe('nova');
  });

  it('"Depois" esconde a versão nova, nunca a obrigatória', () => {
    expect(SILENCIO_DO_DEPOIS_MS).toBe(30 * 60_000);
    expect(barraVisivel('atual', false)).toBe(false);
    expect(barraVisivel('nova', false)).toBe(true);
    expect(barraVisivel('nova', true)).toBe(false);
    expect(barraVisivel('obrigatoria', true)).toBe(true);
  });
});

describe('versão em uso nos Ajustes', () => {
  const agora = new Date('2026-12-29T15:00:00Z');

  it('lê o dia de Brasília do número em UTC: publicada às 22h de 28/12 é de 28/12', () => {
    expect(diaDaVersao('web/202612290100', agora)).toBe('28/12');
    expect(diaDaVersao('android/202612281757/abc123', agora)).toBe('28/12');
    expect(diaDaVersao('ios/202512281757', agora)).toBe('28/12/2025');
  });

  it('sem número não inventa data', () => {
    expect(diaDaVersao(null, agora)).toBeNull();
    expect(diaDaVersao('android', agora)).toBeNull();
    expect(diaDaVersao('web/202613401000', agora)).toBeNull();
  });

  it('só diz atualizado quando conferiu', () => {
    expect(textoDaVersaoEmUso('28/12', 'atual')).toBe('Versão de 28/12, atualizado');
    expect(textoDaVersaoEmUso('28/12', 'nova')).toBe('Versão de 28/12, há uma versão nova');
    expect(textoDaVersaoEmUso('28/12', null)).toBe('Versão de 28/12');
  });
});
