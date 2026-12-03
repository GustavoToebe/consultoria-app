/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, rir, rpe, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { SimplesRirOpcional, textoDoRirDaLinha } from './SimplesRirOpcional';

/** "RIR (opcional)" do modo Simples: o mesmo RIR em todas as séries; "—" e "Tirar o RIR" tiram de todas. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('../../ui/Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
jest.mock('../../ui/Folha', () => ({
  LARGURA_FOLHA: 600,
  Folha: ({ children, rodape }: { children?: unknown; rodape?: unknown }) => require('react').createElement(require('react-native').View, null, children, rodape),
}));
jest.mock('../../ui/Botao', () => ({
  Botao: ({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) => require('react').createElement(require('react-native').Pressable, { accessibilityLabel: rotulo, onPress: aoTocar }),
}));
jest.mock('./CamposBasicos', () => ({
  ErroDoCampo: ({ mensagem }: { mensagem?: string | null }) => (mensagem ? require('react').createElement(require('react-native').Text, null, `erro ${mensagem}`) : null),
}));
jest.mock('./CargaERirDaSerie', () => ({
  EscolhaDoRir: (p: object) => require('react').createElement(require('react-native').View, { testID: 'escolha do rir', escolha: p }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

function montar(e: ExercicioPlano) {
  const mudancas: ExercicioPlano[] = [];
  let fechou = 0;
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<SimplesRirOpcional exercicio={e} config={CONFIGURACAO_PADRAO} aoMudar={(x) => mudancas.push(x)} aoFechar={() => { fechou += 1; }} />);
  });
  const escolha = () => raiz.root.findByProps({ testID: 'escolha do rir' }).props.escolha as { valor: number | null; aoMudar: (v: number | null) => void };
  const tocar = (rotulo: string) => Renderer.act(() => raiz.root.findByProps({ accessibilityLabel: rotulo }).props.onPress());
  const botoes = () => raiz.root.findAll((n) => typeof n.props.accessibilityLabel === 'string' && typeof n.props.onPress === 'function').map((n) => n.props.accessibilityLabel as string);
  return { mudancas, escolha, tocar, botoes, fechou: () => fechou };
}

const tres = (extra = {}) => exercicio('ex', { nome: 'Supino', series: [serie('s1', extra), serie('s2', extra), serie('s3', extra)] });

describe('SimplesRirOpcional', () => {
  it('o RIR escolhido vai para todas as séries e a folha fecha', () => {
    const m = montar(tres());
    expect(m.escolha().valor).toBeNull();
    expect(m.botoes()).not.toContain('Tirar o RIR de todas as séries');
    Renderer.act(() => m.escolha().aoMudar(0));
    m.tocar('Aplicar RIR');
    expect(m.mudancas[0].series.map((s) => s.esforco)).toEqual([rir(0), rir(0), rir(0)]);
    expect(m.fechou()).toBe(1);
  });

  it('"—" aplicado e "Tirar o RIR" tiram o RIR de todas', () => {
    const a = montar(tres({ esforco: rir(2) }));
    expect(a.escolha().valor).toBe(2);
    Renderer.act(() => a.escolha().aoMudar(null));
    a.tocar('Aplicar RIR');
    expect(a.mudancas[0].series.every((s) => s.esforco === null)).toBe(true);

    const b = montar(tres({ esforco: rir(2) }));
    b.tocar('Tirar o RIR de todas as séries');
    expect(b.mudancas[0].series.every((s) => s.esforco === null)).toBe(true);
    expect(b.fechou()).toBe(1);
  });

  it('o mesmo valor não grava nada; sem séries, o RIR cria a primeira', () => {
    const m = montar(tres({ esforco: rir(3) }));
    m.tocar('Aplicar RIR');
    expect(m.mudancas).toHaveLength(0);
    expect(m.fechou()).toBe(1);

    const vazio = montar(exercicio('n', { nome: 'Remada', series: [] }));
    Renderer.act(() => vazio.escolha().aoMudar(1));
    vazio.tocar('Aplicar RIR');
    expect(vazio.mudancas[0].series.map((s) => s.esforco?.rir)).toEqual([1]);
  });

  it('exercício avançado (RPE) não grava nada', () => {
    const m = montar(tres({ esforco: rpe(8) }));
    Renderer.act(() => m.escolha().aoMudar(1));
    m.tocar('Aplicar RIR');
    expect(m.mudancas).toHaveLength(0);
  });

  it('o texto da linha: "0 (Falha)" e o número', () => {
    expect(textoDoRirDaLinha(0)).toBe('0 (Falha)');
    expect(textoDoRirDaLinha(4)).toBe('4');
  });
});
