/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { RegistroDoVolume } from '../dominio/treinoAoVivo';
import { exercicio, serie } from '../dominio/exemplosDeTreino.apoioTeste';
import { coresComBordasReforcadas, coresComContraste } from '../dominio/preferencias';
import { contraste, PALETAS } from '../tema/tokens';
import { ResumoAoVivo } from './ResumoAoVivo';

/**
 * Resumo ao vivo (pedido 1 de 30/11): Duração pelo horário de início (nunca contador), Volume = carga × reps das séries
 * marcadas na unidade de quem vê (sem os exercícios sem carga e o cardio) e Séries = todas as marcadas (D9).
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../ui/DicaDeTexto', () => ({ DicaDeTexto: ({ rotulo }: { rotulo: string }) => require('react').createElement('Dica', { rotulo }) }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children, style }: { children?: unknown; style?: unknown }) => require('react').createElement(require('react-native').Text, { style }, children) }));
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }) }));
let mockRetorno = true;
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ retornoHabilitado: mockRetorno }) }));
let mockUnidade: 'kg' | 'lb' = 'kg';
jest.mock('../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => mockUnidade }));
let mockInicio: string | null = null;
let mockConcluida: { concluida: boolean; duracaoSegundos: number | null } | null = null;
let mockPacote: unknown = null;
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => ({ inicioDoTreino: () => mockInicio, sessaoConcluidaDe: () => mockConcluida, pacote: mockPacote }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => {
  jest.useRealTimers();
  mockRetorno = true;
  mockUnidade = 'kg';
  mockInicio = null;
  mockConcluida = null;
  mockPacote = null;
});

const sessao = {
  uid: 's1',
  exercicios: [
    exercicio('supino', { series: [serie('a'), serie('b')] }),
    exercicio('flexao', { unidade: 'nenhuma', series: [serie('c')] }),
    exercicio('esteira', { modalidade: 'CARDIO', unidade: 'nenhuma', series: [serie('d', { cardio: { duracaoMin: 10 } })] }),
  ],
};
const feito = (carga: number | null, repeticoes: number | null): RegistroDoVolume => ({ carga, repeticoes, concluida: true, etapas: null });

function montar(registros: Record<string, RegistroDoVolume>, hoje = '2026-11-30') {
  let r!: ReactTestRenderer;
  const elemento = (regs: Record<string, RegistroDoVolume>) => <ResumoAoVivo versaoId="v" sessao={sessao} data="2026-11-30" hoje={hoje} registroDe={(uid) => regs[uid]} />;
  act(() => { r = create(elemento(registros)); });
  return { r, trocar: (novos: Record<string, RegistroDoVolume>) => act(() => r.update(elemento(novos))) };
}
const falado = (r: ReactTestRenderer) => r.root.findAll((n) => typeof n.type === 'string' && n.props.accessible).map((n) => n.props.accessibilityLabel as string);

it('volume e séries mudam ao marcar, editar e desmarcar; sem carga e cardio contam série mas não volume', () => {
  const { r, trocar } = montar({});
  expect(falado(r)).toEqual(['Duração do treino: ainda não começou', 'Volume: sem carga registrada', '0 séries feitas']);
  trocar({ a: feito(60, 10) });
  expect(falado(r)).toContain('Volume: 600 kg');
  expect(falado(r)).toContain('1 série feita');
  // Carga editada numa série já feita (o registro é regravado) e as séries sem carga e de cardio marcadas.
  trocar({ a: feito(62.5, 10), b: feito(60, 8), c: feito(null, 12), d: feito(null, null) });
  expect(falado(r)).toContain('Volume: 1.105 kg');
  expect(falado(r)).toContain('4 séries feitas');
  trocar({ a: { ...feito(62.5, 10), concluida: false } });
  expect(falado(r)).toContain('Volume: sem carga registrada');
  expect(falado(r)).toContain('0 séries feitas');
});

it('feeder e aquecimento ficam fora do volume pela metodologia da versão do treino (08/12), mas contam como série feita', () => {
  mockPacote = { pacote: { configuracao: { arredondamentoKg: 0.5, tipoTrabalho: 'WS' }, treino: { versaoId: 'v', conteudo: {} } } };
  const com = { uid: 's1', exercicios: [exercicio('agacho', { series: [serie('f', { tipo: 'FEEDER' }), serie('w', { tipo: 'WARM_UP' }), serie('t', { tipo: 'WORKING' })] })] };
  let r!: ReactTestRenderer;
  act(() => { r = create(<ResumoAoVivo versaoId="v" sessao={com} data="2026-11-30" hoje="2026-11-30" registroDe={(uid) => ({ f: feito(null, 10), w: feito(20, 12), t: feito(80, 8) })[uid]} />); });
  expect(falado(r)).toContain('Volume: 640 kg');
  expect(falado(r)).toContain('3 séries feitas');
});

it('em libras, o total convertido uma vez (a carga do registro é sempre kg)', () => {
  mockUnidade = 'lb';
  const { r } = montar({ a: feito(100, 10) });
  expect(falado(r)).toContain('Volume: 2.204,6 lb');
});

it('a duração é agora − início: anda com o relógio e não depende de quantos tiques passaram', () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-30T12:00:00-03:00'));
  mockInicio = new Date('2026-11-30T11:58:00-03:00').toISOString();
  const { r } = montar({});
  expect(r.root.findAllByType(require('react-native').Text).map((t) => t.props.children)).toContain('2:00');
  // Em segundo plano o intervalo não roda: ao voltar, o primeiro tique já dá o número certo.
  jest.setSystemTime(new Date('2026-11-30T13:03:05-03:00'));
  act(() => { jest.advanceTimersByTime(1000); });
  expect(falado(r)).toContain('Duração do treino: 1 hora e 5 minutos');
  expect(r.root.findAllByType(require('react-native').Text).map((t) => t.props.children)).toContain('1:05:06');
});

it('concluído mostra a duração declarada; chave desligada não mostra nada', () => {
  mockInicio = '2026-11-30T14:00:00.000Z';
  mockConcluida = { concluida: true, duracaoSegundos: 3000 };
  const { r } = montar({});
  expect(falado(r)).toContain('Duração do treino: 50 minutos');
  mockRetorno = false;
  const desligada = montar({});
  expect(desligada.r.toJSON()).toBeNull();
});

it('o ⓘ explica a conta do volume com nome próprio', () => {
  const { r } = montar({});
  expect(r.root.findByType('Dica' as never).props.rotulo).toBe('Como o volume é contado');
});

it('a duração na cor de ação passa 4,5:1 sobre o fundo e o painel em todos os temas (a faixa fica fora do cartão)', () => {
  for (const p of Object.values(PALETAS)) {
    for (const alto of [false, true]) {
      const cores = coresComBordasReforcadas(coresComContraste(p.cores, alto ? 'ALTO' : 'PADRAO', p.modo === 'ESCURO'), false);
      expect(contraste(cores.acao, cores.fundo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.acao, cores.painel)).toBeGreaterThanOrEqual(4.5);
    }
  }
});
