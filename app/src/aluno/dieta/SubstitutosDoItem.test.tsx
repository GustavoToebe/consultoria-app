import type { SubstitutoDieta } from '../../api/tipos';
import { SubstitutosDoItem } from './SubstitutosDoItem';

/** "Pode trocar por N opções" na dieta do aluno: o título da lista vem antes das opções e a kcal do substituto só aparece quando o modo de exibição mostra kcal. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 1, item: 1 }, fatorTexto: 1, preferencias: { animacoes: false } }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const COM_KCAL: SubstitutoDieta = { alimentoId: 'macarrao', nome: 'Macarrão', quantidade: 110, unidade: 'g', kcal: 154 };
const ANTIGO: SubstitutoDieta = { alimentoId: 'batata', nome: 'Batata', quantidade: 200, unidade: 'g' };

let arvores: import('react-test-renderer').ReactTestRenderer[] = [];
afterEach(() => {
  Renderer.act(() => arvores.forEach((a) => a.unmount()));
  arvores = [];
});

function folhas(no: unknown): string {
  if (no == null) return '';
  if (typeof no === 'string') return no;
  if (Array.isArray(no)) return no.map(folhas).join('');
  return folhas((no as { children?: unknown }).children);
}

async function montar(substitutos: SubstitutoDieta[] | undefined, comKcal: boolean) {
  let arvore!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => {
    arvore = Renderer.create(<SubstitutosDoItem substitutos={substitutos} nome="Arroz" comKcal={comKcal} />);
  });
  arvores.push(arvore);
  const abrir = () => Renderer.act(async () => arvore.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function')[0]!.props.onPress());
  /** Só o texto visível: o `numerico` quebra os números em `Text` aninhados, então junta as folhas. */
  const texto = () => folhas(arvore.toJSON());
  return { arvore, abrir, texto };
}

describe('SubstitutosDoItem', () => {
  it('fechado, só o botão com a contagem; aberto, o título antes das opções, cada uma com nome e quantidade', async () => {
    const t = await montar([COM_KCAL, ANTIGO], false);
    expect(t.texto()).toBe('Pode trocar por 2 opções');
    const botao = t.arvore.root.findAll((n) => n.props.accessibilityRole === 'button')[0]!;
    // O nome acessível contém o texto visível (WCAG 2.5.3).
    expect(botao.props.accessibilityLabel).toBe('Pode trocar por 2 opções: Arroz');
    await t.abrir();
    expect(t.texto()).toBe('Pode trocar por 2 opçõesUse um deles no lugar, na quantidade indicadaMacarrão110 gBatata200 g');
  });

  it('uma opção só: "1 opção"', async () => {
    expect((await montar([COM_KCAL], false)).texto()).toBe('Pode trocar por 1 opção');
  });

  it('sem quantidade gravada: "—", nunca um valor inventado', async () => {
    const t = await montar([{ ...ANTIGO, quantidade: null }], false);
    await t.abrir();
    expect(t.texto()).toContain('Batata—');
  });

  it('com kcal visível e gravada: a kcal ao lado da quantidade', async () => {
    const t = await montar([COM_KCAL], true);
    await t.abrir();
    expect(t.texto()).toContain('Macarrão110 g154 kcal');
  });

  it('modo sem kcal: só a quantidade, sem "kcal" na lista', async () => {
    const t = await montar([COM_KCAL], false);
    await t.abrir();
    expect(t.texto()).toContain('Macarrão110 g');
    expect(t.texto()).not.toContain('kcal');
  });

  it('substituto antigo, sem o campo kcal: só a quantidade, mesmo com kcal visível', async () => {
    const t = await montar([ANTIGO], true);
    await t.abrir();
    expect(t.texto()).toContain('Batata200 g');
    expect(t.texto()).not.toContain('kcal');
  });

  it('sem substitutos: nada renderiza', async () => {
    expect((await montar(undefined, true)).arvore.toJSON()).toBeNull();
    expect((await montar([], true)).arvore.toJSON()).toBeNull();
  });
});
