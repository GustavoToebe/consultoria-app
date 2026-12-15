import type { Serie } from '../api/tipos';
import { contagemDoExercicio } from '../dominio/semana';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import { padraoDoProtocolo } from '../dominio/cardio';
import { exercicio, serie } from '../dominio/exemplosDeTreino.apoioTeste';
import { CartaoExercicioDoDia } from './CartaoExercicioDoDia';

/**
 * O cartão da lista do dia conta como o título do exercício, a faixa e o "Bom trabalho" (`contagemDoExercicio`, D6):
 * aquecimento marcado não entra no "N/M séries" nem no total.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
// O Jest não transforma o JSX dos primitivos (`Selo` usa o badge); só precisam repassar os filhos.
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const textos = (r: import('react-test-renderer').ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.props.children === 'string' || Array.isArray(n.props.children))
    .map((n) => [n.props.children].flat().join(''));

describe('CartaoExercicioDoDia: a mesma contagem do título', () => {
  const e = exercicio('ex', {
    series: [serie('w1', { tipo: 'WARM_UP' }), serie('w2', { tipo: 'WARM_UP' }), serie('t1', { tipo: 'WORKING' }), serie('t2', { tipo: 'WORKING' })],
  });

  it('com o aquecimento marcado, o cartão diz "1/2 séries", como o título', () => {
    const feitas = new Set(['w1', 'w2', 't1']);
    const contagem = contagemDoExercicio(e, (uid) => feitas.has(uid), CONFIGURACAO_PADRAO);
    expect(contagem).toEqual({ total: 2, feitas: 1 });
    let r!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => {
      r = Renderer.create(
        <CartaoExercicioDoDia exercicio={e} posicao={0} contagem={contagem} cargaDoDia={null} ultima={null} tipoTrabalho="WS" metodologia={CONFIGURACAO_PADRAO} aoAbrir={() => undefined} />,
      );
    });
    const tudo = textos(r);
    expect(tudo).toContain('1/2 séries');
    expect(tudo.some((t) => t.includes('/4'))).toBe(false);
    expect(r.root.findAll((n) => String(n.props.accessibilityLabel ?? '').endsWith(', 1 de 2 séries feitas')).length).toBeGreaterThan(0);
  });
});

describe('CartaoExercicioDoDia: a carga de trabalho em placas (D22)', () => {
  const e = exercicio('ex', { series: [serie('t1', { tipo: 'WORKING' })] });
  const desenhar = (props: { cargaDoDia: number | null; placas?: { pesoKg: number } | null }) => {
    let r!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => {
      r = Renderer.create(
        <CartaoExercicioDoDia exercicio={e} posicao={0} contagem={{ total: 1, feitas: 0 }} ultima={null} tipoTrabalho="WS" metodologia={CONFIGURACAO_PADRAO} aoAbrir={() => undefined} {...props} />,
      );
    });
    return textos(r);
  };

  it('em placas mostra as placas no lugar dos kg', () => {
    const tudo = desenhar({ cargaDoDia: 60, placas: { pesoKg: 5 } });
    expect(tudo.some((t) => t.includes('Carga de trabalho'))).toBe(true);
    expect(tudo.some((t) => t.includes('12 placas'))).toBe(true);
    expect(tudo.some((t) => t.includes('60'))).toBe(false);
  });

  it('62,5 kg com placa de 5 kg aparece como 13 placas (só leitura da base)', () => {
    expect(desenhar({ cargaDoDia: 62.5, placas: { pesoKg: 5 } }).some((t) => t.includes('13 placas'))).toBe(true);
  });

  it('sem placas continua em kg', () => {
    const tudo = desenhar({ cargaDoDia: 60 });
    expect(tudo.some((t) => t.includes('60 kg'))).toBe(true);
    expect(tudo.some((t) => t.includes('placa'))).toBe(false);
  });
});

/** Hotfix 15/12: a lista do dia mostrava só o primeiro bloco do cardio; agora cada bloco tem a sua linha, na ordem. */
describe('CartaoExercicioDoDia: cardio com vários blocos', () => {
  const CONTINUO = { duracaoMin: 30, distanciaKm: 5, ritmo: '5:30', zona: 2, intervalos: null, modo: 'CONTINUO' as const };
  const bloco = (uid: string, cardio: Serie['cardio']) => serie(uid, { tipo: null, repsMin: null, repsMax: null, carga: null, cardio });
  const desenhar = (series: ReturnType<typeof bloco>[], extra = {}) => {
    let r!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => {
      r = Renderer.create(
        <CartaoExercicioDoDia exercicio={exercicio('co', { nome: 'Corrida', modalidade: 'CARDIO', series, ...extra })} posicao={0} contagem={{ total: series.length, feitas: 0 }} cargaDoDia={null}
          ultima={null} tipoTrabalho="WS" metodologia={CONFIGURACAO_PADRAO} aoAbrir={() => undefined} />,
      );
    });
    // Só o texto de cada linha (o `textos` de cima mistura os textos aninhados com "[object Object]").
    const juntar = (n: { children: unknown[] } | string): string => (typeof n === 'string' ? n : (n.children as ({ children: unknown[] } | string)[]).map(juntar).join(''));
    return r.root.findAll((n) => String(n.type) === 'Text' && String(n.parent?.type) !== 'Text', { deep: true }).map(juntar);
  };

  it('contínuo e intervalado no mesmo exercício: os dois aparecem, na ordem', () => {
    const t = desenhar([bloco('a', CONTINUO), bloco('b', padraoDoProtocolo('SIT'))]);
    expect(t).toContain('Contínuo · 30 min · 5 km · 5:30 · Zona 2');
    expect(t).toContain('SIT · 6 × 30 s all-out / 3 min · ~25 min');
    expect(t.indexOf('Contínuo · 30 min · 5 km · 5:30 · Zona 2')).toBeLessThan(t.indexOf('SIT · 6 × 30 s all-out / 3 min · ~25 min'));
    expect(t.some((x) => x.includes('2') && x.includes('planejados'))).toBe(true);
  });

  it('intervalado primeiro, contínuo depois (antes só o primeiro saía)', () => {
    const t = desenhar([bloco('a', padraoDoProtocolo('SIT')), bloco('b', CONTINUO)]);
    expect(t).toContain('SIT · 6 × 30 s all-out / 3 min · ~25 min');
    expect(t).toContain('Contínuo · 30 min · 5 km · 5:30 · Zona 2');
  });

  it('vários blocos de cada modo', () => {
    const t = desenhar([bloco('a', CONTINUO), bloco('b', padraoDoProtocolo('SIT')), bloco('c', CONTINUO), bloco('d', padraoDoProtocolo('SIT'))]);
    expect(t.filter((x) => x.startsWith('Contínuo ·'))).toHaveLength(2);
    expect(t.filter((x) => x.startsWith('SIT ·'))).toHaveLength(2);
  });

  it('bloco só com a duração: sem campo vazio, e o bloco sem nada não vira linha', () => {
    const t = desenhar([bloco('a', { duracaoMin: 20, distanciaKm: null, ritmo: null, zona: null, intervalos: null }), bloco('b', null)]);
    expect(t).toContain('20 min');
    expect(t.some((x) => x === '—' || x.includes('Zona') || x.includes('km'))).toBe(false);
  });

  it('musculação não ganha linha de cardio', () => {
    const t = desenhar([serie('m1', { tipo: 'WORKING' })], { modalidade: 'BARRA', nome: 'Supino' });
    expect(t.some((x) => x.includes('min') && x.includes('·'))).toBe(false);
  });
});
