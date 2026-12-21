import type { ItemDieta } from '../../api/tipos';
import type { Troca } from '../../dominio/trocaPorEquivalencia';
import { CartaoDoCandidato, TopoDaTroca } from './TrocaDeAlimento';

/** O cartão do candidato e o topo do "Trocar alimento" (17/12): cores da diferença, calorias, aviso e referência. Dados fictícios. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 1, item: 1 }, fatorTexto: 1, identificacao: null, variante: 'ESCURO' }),
}));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/DicaDeTexto', () => ({ DicaDeTexto: () => null }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('../../ui/Texto', () => ({ Texto: ({ children, cor }: { children?: unknown; cor?: string }) => require('react').createElement(require('react-native').Text, { cor }, children) }));
jest.mock('../../ui/Selo', () => ({ Selo: () => null }));
jest.mock('../../ui/ValoresDaDieta', () => ({
  kcalNaTela: (v: number | null) => (v == null ? '—' : String(Math.round(v))),
  MACROS: [{ chave: 'proteina', curto: 'P', cor: 'CIANO' }, { chave: 'carboidrato', curto: 'C', cor: 'AZUL' }, { chave: 'gordura', curto: 'G', cor: 'VIOLETA' }],
  MarcaDoMacro: () => null,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ESCURO } = require('../../tema/tokens') as typeof import('../../tema/tokens');

const SEM: Troca['diferenca'] = { kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 };
const troca = (extra: Partial<Troca> = {}, diferenca: Partial<Troca['diferenca']> = {}): Troca => ({
  quantidade: 34, unidade: 'g', medida: null, valores: { kcal: 134, proteina: 3, carboidrato: 30, gordura: 1 }, diferenca: { ...SEM, ...diferenca },
  resto: null, bloqueio: null, avisos: [], ...extra,
});
function montar(t: Troca, ativa = false) {
  let a: import('react-test-renderer').ReactTestRenderer | undefined;
  Renderer.act(() => { a = Renderer.create(<CartaoDoCandidato nome="Batata" icone={null} selos={['TACO']} troca={t} ativa={ativa} />); });
  return a!;
}
const nosDeTexto = (a: import('react-test-renderer').ReactTestRenderer) => a.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string');
const corDoChip = (a: import('react-test-renderer').ReactTestRenderer, curto: string) => nosDeTexto(a).find((n) => String(n.props.children).startsWith(`${curto} `))!.props.cor as string;
const setas = (a: import('react-test-renderer').ReactTestRenderer) => nosDeTexto(a).map((n) => n.props.children as string).filter((t) => t === '▲' || t === '▼');

describe('cor da diferença de macro', () => {
  it.each<[number, string, string[]]>([
    [-11, ESCURO.sucesso, ['▼']], [-10, ESCURO.texto, []], [0, ESCURO.texto, []], [10, ESCURO.texto, []], [11, ESCURO.perigo, ['▲']],
  ])('%s g', (g, cor, seta) => {
    const a = montar(troca({}, { proteina: g }));
    expect(corDoChip(a, 'P')).toBe(cor);
    expect(setas(a)).toEqual(seta);
    expect(corDoChip(a, 'C')).toBe(ESCURO.texto);
  });
});

describe('cartão do candidato', () => {
  it('diferença de 0,291 kcal diz "≈ mesmas calorias", sem casa decimal', () => {
    const textos = nosDeTexto(montar(troca({}, { kcal: 0.291 }))).map((n) => n.props.children as string);
    expect(textos).toContain('≈ mesmas calorias');
    expect(textos.join(' ')).not.toMatch(/0[,.]291/);
  });
  it('diferença de calorias a partir de 5 kcal sai inteira com o sinal', () => {
    expect(nosDeTexto(montar(troca({}, { kcal: -12.4 }))).map((n) => n.props.children as string)).toContain('−12 kcal');
  });
  it('cru e cozido viram um aviso só, âmbar', () => {
    const a = montar(troca({ avisos: ['Trocar cozido por cru muda o peso: confira a quantidade.'] }));
    const notas = a.root.findAll((n) => typeof n.type === 'string' && n.props.role === 'note');
    expect(notas).toHaveLength(1);
    expect(notas[0].findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => n.props.children)).toContain('Cru e cozido têm pesos diferentes. Confira a quantidade.');
    expect(notas[0].props.style[1].borderColor).toBe(ESCURO.atencao);
  });
  it('só o candidato ativo tem a borda de destaque', () => {
    const borda = (ativa: boolean) => (montar(troca(), ativa).toJSON() as unknown as { props: { style: { borderColor: string }[] } }).props.style[1].borderColor;
    expect([borda(true), borda(false)]).toEqual([ESCURO.texto, 'transparent']);
  });
  it('bloqueada, mostra o motivo e nenhum chip', () => {
    const a = montar(troca({ quantidade: null, bloqueio: 'Não dá para igualar a proteína com este alimento.' }));
    expect(nosDeTexto(a).map((n) => n.props.children)).toEqual(['Batata', 'Não dá para igualar a proteína com este alimento.']);
  });
});

describe('topo da troca', () => {
  it('o cartão de referência diz o item de hoje', () => {
    const item = { uid: 'i', nome: 'Arroz branco cozido', quantidade: 120, unidade: 'g', kcal: 154, proteina: 3.2, carboidrato: 33.6, gordura: 0.2 } as ItemDieta;
    let a: import('react-test-renderer').ReactTestRenderer | undefined;
    Renderer.act(() => { a = Renderer.create(<TopoDaTroca item={item} manter="kcal" aoMudar={jest.fn()} />); });
    const textos = a!.root.findAll((n) => typeof n.type === 'string' && typeof n.props.children === 'string').map((n) => n.props.children as string);
    expect(textos).toContain('No lugar de:');
    expect(textos).toContain('Arroz branco cozido');
    expect(textos).toContain('120 g · 154 kcal · P 3 · C 34 · G 0');
  });
});
