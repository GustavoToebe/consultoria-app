/* eslint-disable @typescript-eslint/no-require-imports */
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Sessao } from '../api/tipos';
import type { MidiaPendente } from '../dominio/midiaDoTreino';
import { ConcluirTreino } from './ConcluirTreino';

/** A lista do dia põe o `ConcluirTreino` no topo e no rodapé: a fila de mídia com falha aparece só no ponto com `comFilaDeMidia`. */
jest.mock('lucide-react-native', () =>
  new Proxy({}, { get: (_alvo, nome) => (nome === '__esModule' ? true : (props: object) => require('react').createElement('Icone', { nome, ...props })) }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
// Os nomes da troca livre (`useSessaoDoDia` → `nomesDaTrocaLivre`) ficam no AsyncStorage, que não existe no Jest.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../ui/useMovimentoReduzido', () => ({ useMovimentoReduzido: () => true }));
jest.mock('../ui/Texto', () => ({ Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children) }));
jest.mock('../ui/PainelConfirmacao', () => ({ PainelConfirmacao: () => null }));
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ retornoHabilitado: true }) }));
jest.mock('../tema/TemaProvider', () => {
  const t = require('../tema/tokens');
  return { useTema: () => ({ cores: t.ESCURO, fatorTexto: 1 }) };
});
let mockMidias: Pick<MidiaPendente, 'id' | 'sessaoConcluidaId' | 'tipo' | 'estado' | 'motivo'>[] = [];
jest.mock('../offline/AlunoProvider', () => ({
  useAluno: () => ({
    sessaoConcluidaDe: () => ({ concluida: true, resultado: null, duracaoSegundos: null, vistoEm: null }),
    sessoesConcluidasNoAparelho: [{ id: 'conclusao-1', planoVersaoId: 'v1', sessaoUid: 's1', data: '2026-11-30' }],
    midias: mockMidias,
    reabrirTreino: jest.fn(),
    reenviarMidia: jest.fn(),
    removerMidia: jest.fn(),
  }),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const sessao = { uid: 's1', nome: 'Treino A', exercicios: [] } as unknown as Sessao;
const props = { versaoId: 'v1', sessao, data: '2026-11-30', hoje: '2026-11-30', metodologia: null, feita: () => false };

function montarTopoERodape(midias: typeof mockMidias) {
  mockMidias = midias;
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<>
      <ConcluirTreino {...props} tipo="secundario" comFilaDeMidia />
      <ConcluirTreino {...props} tipo="primario" />
    </>);
  });
  return r;
}
const vezes = (r: ReactTestRenderer, texto: string) => r.root.findAll((n) => n.type === Text && n.props.children === texto).length;

it('com uma foto que falhou, o aviso aparece uma vez só (no ponto com a fila), não no topo e no rodapé', () => {
  const r = montarTopoERodape([{ id: 'm1', sessaoConcluidaId: 'conclusao-1', tipo: 'FOTO', estado: 'falhou', motivo: null }]);
  expect(vezes(r, 'Treino concluído')).toBe(2);
  expect(vezes(r, 'Foto 1 · Não enviou')).toBe(1);
  expect(vezes(r, '1 foto não foi enviada.')).toBe(1);
});

it('`semVerResumo` (a divisão já mostra "Ver resumo" como principal) tira só o "Ver resumo"; o "Reabrir" fica', () => {
  mockMidias = [];
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<>
      <ConcluirTreino {...props} tipo="secundario" semVerResumo />
      <ConcluirTreino {...props} tipo="primario" />
    </>);
  });
  expect(vezes(r, 'Treino concluído')).toBe(2);
  expect(vezes(r, 'Ver resumo')).toBe(1);
  expect(vezes(r, 'Reabrir')).toBe(2);
});

it('sem falha (nada na fila ou tudo enviado) o bloco de mídia some', () => {
  expect(vezes(montarTopoERodape([]), 'Foto 1 · Não enviou')).toBe(0);
  const enviada = montarTopoERodape([{ id: 'm1', sessaoConcluidaId: 'conclusao-1', tipo: 'FOTO', estado: 'enviada', motivo: null }]);
  expect(vezes(enviada, 'Foto 1 · Não enviou')).toBe(0);
  expect(vezes(enviada, '1 foto não foi enviada.')).toBe(0);
});
