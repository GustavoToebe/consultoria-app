/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano } from '../../api/tipos';
import { exercicio, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { SimplesCargaOpcional } from './SimplesCargaOpcional';

/** "Carga (opcional)" do modo Simples: a carga vai para todas as séries; vazio não mexe na que já está. */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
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
jest.mock('./CargaERirDaSerie', () => ({
  CampoDaCargaFixa: (p: object) => require('react').createElement(require('react-native').View, { testID: 'campo da carga', campo: p }),
}));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

function montar(e: ExercicioPlano) {
  const mudancas: ExercicioPlano[] = [];
  let fechou = 0;
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => {
    raiz = Renderer.create(<SimplesCargaOpcional exercicio={e} config={CONFIGURACAO_PADRAO} aoMudar={(x) => mudancas.push(x)} aoFechar={() => { fechou += 1; }} />);
  });
  const campo = () => raiz.root.findByProps({ testID: 'campo da carga' }).props.campo as { valor: number | null; aoMudar: (kg: number | null) => void; erro?: string | null };
  const aplicar = () => Renderer.act(() => raiz.root.findByProps({ accessibilityLabel: 'Aplicar carga' }).props.onPress());
  return { raiz, mudancas, campo, aplicar, fechou: () => fechou };
}

const fixa = (kg: number) => ({ modo: 'CARGA_FIXA' as const, percentualMin: null, percentualMax: null, valorKg: kg });

describe('SimplesCargaOpcional', () => {
  it('a carga digitada vai para todas as séries e a folha fecha', () => {
    const m = montar(exercicio('ex', { series: [serie('s1'), serie('s2')] }));
    Renderer.act(() => m.campo().aoMudar(60));
    m.aplicar();
    expect(m.mudancas[0].series.map((s) => s.carga)).toEqual([fixa(60), fixa(60)]);
    expect(m.fechou()).toBe(1);
  });

  it('vazio: a carga fixa que já estava fica como está (nada é gravado)', () => {
    const m = montar(exercicio('ex', { series: [serie('s1', { carga: fixa(40) }), serie('s2', { carga: fixa(40) })] }));
    expect(m.campo().valor).toBe(40);
    Renderer.act(() => m.campo().aoMudar(null));
    m.aplicar();
    expect(m.mudancas).toHaveLength(0);
    expect(m.fechou()).toBe(1);
  });

  it('carga fora da regra: o erro no campo e a folha continua aberta', () => {
    const m = montar(exercicio('ex', { series: [serie('s1')] }));
    Renderer.act(() => m.campo().aoMudar(-5));
    m.aplicar();
    expect(m.mudancas).toHaveLength(0);
    expect(m.campo().erro).toBeTruthy();
    expect(m.fechou()).toBe(0);
  });
});
