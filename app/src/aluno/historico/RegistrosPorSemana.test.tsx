import type { DiaDeTreino, SerieFeita } from '../../api/tipos';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { RegistrosPorSemana } from './RegistrosPorSemana';

/**
 * "Por dia" do aluno: o tipo da série chega como código (WARM_UP, FEEDER, WORKING, BACK_OFF) e a tela mostra o nome da
 * metodologia, como o histórico do exercício (capturas de 04/12: "WARM_UP 1 × 15 · 36 kg").
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, bordas: { bloco: 2, item: 2 }, marca: '#E11D48', sobreMarca: '#FFFFFF', fatorTexto: 1, preferencias: { animacoes: false } }),
}));
jest.mock('../../treinador/BlocoDaDivisao', () => ({ useCorDaDivisao: () => '#0F766E' }));
jest.mock('../../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

const textos = (r: import('react-test-renderer').ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.props.children === 'string' || Array.isArray(n.props.children)).map((n) => [n.props.children].flat().join(''));

const serie = (tipo: string, carga: number, repeticoes: number): SerieFeita => ({
  id: `${tipo}-${carga}`, serieUid: tipo, tipo, trabalho: tipo === 'WORKING', carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
});

const dias: DiaDeTreino[] = [{
  data: '2026-12-04',
  sessoes: [{
    sessaoUid: 'a', sessao: 'Treino A - Peito', planoVersaoId: 'v1',
    exercicios: [{
      exercicioUid: 'e1', exercicioId: null, nome: 'Supino reto',
      series: [serie('WARM_UP', 36, 15), serie('FEEDER', 60, 6), serie('WORKING', 80, 8), serie('WORKING', 80, 8), serie('BACK_OFF', 70, 10)],
    }],
  }],
}];

describe('RegistrosPorSemana: o código da série não aparece', () => {
  it('mostra o nome da metodologia (Aquecimento, FS, WS, Back off), nunca WARM_UP, FEEDER, WORKING nem BACK_OFF', async () => {
    let r!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => {
      r = Renderer.create(
        <RegistrosPorSemana dias={dias} nomeDaSessao={(s) => s.sessao} letras={new Map([['treino a - peito', 'A']])} periodo={{ de: '2026-11-30', ate: '2026-12-06' }} hoje="2026-12-04" metodologia={CONFIGURACAO_PADRAO} />,
      );
    });
    const tudo = textos(r).join(' | ');
    expect(tudo).toContain('Aquecimento 1 × 15 · 36 kg');
    expect(tudo).toContain('FS 1 × 6 · 60 kg');
    expect(tudo).toContain('WS 2 × 8 · 80 kg');
    expect(tudo).toContain('Back off 1 × 10 · 70 kg');
    expect(tudo).not.toMatch(/WARM_UP|FEEDER|WORKING|BACK_OFF|TOP_SET/);
    Renderer.act(() => r.unmount());
  });
});
