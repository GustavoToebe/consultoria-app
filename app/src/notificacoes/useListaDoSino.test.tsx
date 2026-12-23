import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';

import type { ItemDoSino } from '../api/tipos';
import { linhasDosAvisos, type LinhaDoSino } from '../dominio/notificacoes';
import { useListaDoSino } from './useListaDoSino';

const mockApi = { marcar: jest.fn(), desmarcar: jest.fn(), todas: jest.fn() };
let mockItens: ItemDoSino[] = [];
jest.mock('../api/rotas', () => ({
  listarNotificacoes: async () => ({ itens: mockItens }),
  marcarNotificacaoLida: (id: string) => mockApi.marcar(id),
  desmarcarNotificacaoLida: (id: string) => mockApi.desmarcar(id),
  marcarTodasNotificacoesLidas: () => mockApi.todas(),
}));
const mockSino = { online: true, descontar: jest.fn(), recontar: jest.fn() };
jest.mock('./sino', () => ({ useSino: () => mockSino }));
const mockNovidades = { naoVistas: [{ id: 'n1' }, { id: 'n2' }], marcarVistas: jest.fn(), desmarcarVistas: jest.fn() };
jest.mock('../novidades/estadoDasNovidades', () => ({ useNovidades: () => mockNovidades }));
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => ({ usuario: { id: 'u1', papel: 'TREINADOR' } }) }));
const mockAvisar = jest.fn();
jest.mock('../ui/Aviso', () => ({ useAviso: () => ({ avisar: mockAvisar }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let atual!: ReturnType<typeof useListaDoSino>;
function Sonda({ aoDesenhar }: { aoDesenhar: (l: typeof atual) => void }) {
  const lista = useListaDoSino(true);
  useEffect(() => aoDesenhar(lista));
  return null;
}
const montar = async () => { await act(async () => { create(<Sonda aoDesenhar={(l) => { atual = l; }} />); }); };
const lidas = () => atual.avisos.map((a) => a.lida);
const linha = (i: number) => linhasDosAvisos(atual.avisos)[i];
const novidade = (extra: Partial<LinhaDoSino>): LinhaDoSino => ({
  id: 'n1', tipo: 'NOVIDADE', titulo: 'N', texto: '', dia: '2026-12-22', quando: '', lida: false, ids: ['n1'], naoLidas: ['n1'], abre: 'novidade', destino: null, ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockApi.marcar.mockResolvedValue(undefined);
  mockApi.desmarcar.mockResolvedValue(undefined);
  mockApi.todas.mockResolvedValue(undefined);
  mockNovidades.desmarcarVistas.mockResolvedValue(undefined);
  mockItens = ['a', 'b'].map((id) => ({
    id, origem: 'NOTIFICACAO', tipo: 'EXAME_ENVIADO', titulo: 'Exame', texto: 'Texto.', corpo: null, destino: null, urgente: false, criadaEm: '2026-12-01T15:00:00Z', lida: false,
  }));
});

it('a linha de vários marca e desmarca cada aviso, com o número do sino acompanhando', async () => {
  await montar();
  await act(async () => { atual.marcar(linha(0)); });
  expect(mockApi.marcar.mock.calls).toEqual([['a'], ['b']]);
  expect(mockSino.descontar).toHaveBeenLastCalledWith(2);
  expect(lidas()).toEqual([true, true]);
  await act(async () => { atual.desmarcar(linha(0)); });
  expect(mockApi.desmarcar.mock.calls).toEqual([['a'], ['b']]);
  expect(mockSino.descontar).toHaveBeenLastCalledWith(-2);
  expect(lidas()).toEqual([false, false]);
});

it('o que a API recusa volta ao que era, com aviso', async () => {
  await montar();
  mockApi.marcar.mockImplementation(async (id: string) => { if (id === 'b') throw new Error('sem rede'); });
  await act(async () => { atual.marcar(linha(0)); });
  expect(lidas()).toEqual([true, false]);
  expect(mockAvisar).toHaveBeenCalledTimes(1);
  expect(mockSino.recontar).toHaveBeenCalled();
});

it('"Marcar todas" mexe só na aba pedida', async () => {
  await montar();
  await act(async () => { atual.marcarTodas('novidades'); });
  expect(mockNovidades.marcarVistas).toHaveBeenCalledWith(['n1', 'n2']);
  expect(mockApi.todas).not.toHaveBeenCalled();
  expect(lidas()).toEqual([false, false]);
  mockNovidades.marcarVistas.mockClear();
  await act(async () => { atual.marcarTodas('para-voce'); });
  expect(mockApi.todas).toHaveBeenCalledTimes(1);
  expect(mockNovidades.marcarVistas).not.toHaveBeenCalled();
  expect(lidas()).toEqual([true, true]);
  // Depois de todas, uma pode voltar sozinha.
  await act(async () => { atual.desmarcar({ ...linha(0), ids: ['a'] }); });
  expect(lidas()).toEqual([false, true]);
});

it('novidade vai ao estado das novidades, e a falha ao desmarcar avisa', async () => {
  await montar();
  await act(async () => { atual.marcar(novidade({})); });
  expect(mockNovidades.marcarVistas).toHaveBeenCalledWith(['n1']);
  mockNovidades.desmarcarVistas.mockRejectedValue(new Error('sem rede'));
  await act(async () => { atual.desmarcar(novidade({ lida: true, naoLidas: [] })); });
  expect(mockNovidades.desmarcarVistas).toHaveBeenCalledWith(['n1']);
  expect(mockAvisar).toHaveBeenCalledTimes(1);
  expect(mockApi.marcar).not.toHaveBeenCalled();
});
