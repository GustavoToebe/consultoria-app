import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';

import type { Sessao } from '../../api/tipos';
import type { SerieEmFoco } from '../../dominio/treinoForaDoApp';
import { ProvedorDoTreinoEmAndamento, useContinuarTreino, useTreinoEmAndamentoAtual, type ValorDoTreinoEmAndamento } from './TreinoEmAndamento';

import { router } from 'expo-router';

let mockCaminho = '/aluno';
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => mockCaminho }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: jest.fn() }) }));
jest.mock('../useSessaoDoDia', () => ({
  caminhoDaSessao: (s: string, d: string, e?: string) => `/aluno/sessao/${s}${e ? `/${e}` : ''}?data=${d}`,
}));
jest.mock('../../sessao/SessaoProvider', () => ({ useSessao: () => ({ retornoHabilitado: true }) }));
jest.mock('../../dominio/formatos', () => ({ hojeIso: () => '2026-12-04' }));
let mockInicios: Record<string, string> = {};
jest.mock('../../offline/AlunoProvider', () => ({
  useAluno: () => ({
    pacote: { pacote: { treino: { versaoId: 'v1', conteudo: { sessoes: [{ uid: 's1', nome: 'A', exercicios: [
      { uid: 'e1', nome: 'Supino', series: [{ uid: 'a1' }, { uid: 'a2' }] },
      { uid: 'e2', nome: 'Remada', series: [{ uid: 'b1' }] },
    ] }] } } } },
    registros: [], iniciosDoTreino: mockInicios, sessaoConcluidaDe: () => null, descartarAndamento: jest.fn(),
  }),
}));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

const PUBLICADA: SerieEmFoco = { sessaoUid: 's1', data: '2026-12-04', exercicioUid: 'e2', exercicioNome: 'Remada', serieNumero: 1, totalDeSeries: 1, carga: '40 kg', repeticoes: '10' };
const espiado: { atual: ValorDoTreinoEmAndamento | null } = { atual: null };
// O valor do contexto sai da tela por um efeito (nada de escrever fora do componente durante a renderização).
function Espiao() {
  const v = useTreinoEmAndamentoAtual();
  useEffect(() => { espiado.atual = v; });
  return null;
}
const valorAtual = () => espiado.atual!;
const montar = () => { act(() => { create(<ProvedorDoTreinoEmAndamento><Espiao /></ProvedorDoTreinoEmAndamento>); }); };

describe('ProvedorDoTreinoEmAndamento: série em foco', () => {
  beforeEach(() => { mockInicios = { 'v1|s1|2026-12-04': new Date().toISOString() }; });

  it('sem publicação (app reaberto) cai na reserva: a primeira série por fazer, sem carga', () => {
    montar();
    expect(valorAtual().serieEmFoco).toMatchObject({ exercicioUid: 'e1', serieNumero: 1, totalDeSeries: 2, carga: null, repeticoes: null });
  });

  it('usa o que a tela do exercício publicou e volta à reserva com null', () => {
    montar();
    act(() => valorAtual().publicarSerieEmFoco(PUBLICADA));
    expect(valorAtual().serieEmFoco).toEqual(PUBLICADA);
    act(() => valorAtual().publicarSerieEmFoco(null));
    expect(valorAtual().serieEmFoco).toMatchObject({ exercicioUid: 'e1', carga: null });
  });

  it('publicação de outro treino ou dia não vale', () => {
    montar();
    act(() => valorAtual().publicarSerieEmFoco({ ...PUBLICADA, data: '2026-12-03' }));
    expect(valorAtual().serieEmFoco).toMatchObject({ exercicioUid: 'e1', carga: null });
  });

  it('publicar o mesmo conteúdo não muda a referência', () => {
    montar();
    act(() => valorAtual().publicarSerieEmFoco(PUBLICADA));
    const antes = valorAtual().serieEmFoco;
    act(() => valorAtual().publicarSerieEmFoco({ ...PUBLICADA }));
    expect(valorAtual().serieEmFoco).toBe(antes);
  });

  it('sem treino em andamento não há série em foco', () => {
    mockInicios = {};
    montar();
    expect(valorAtual().andamento).toBeNull();
    act(() => valorAtual().publicarSerieEmFoco(PUBLICADA));
    expect(valorAtual().serieEmFoco).toBeNull();
  });
});

describe('ProvedorDoTreinoEmAndamento: voltar ao treino', () => {
  beforeEach(() => {
    mockInicios = { 'v1|s1|2026-12-04': new Date().toISOString() };
    jest.mocked(router.push).mockClear();
  });

  it('de outra tela, abre o exercício', () => {
    mockCaminho = '/aluno';
    montar();
    act(() => valorAtual().voltarAoTreino('e2'));
    expect(router.push).toHaveBeenCalledWith('/aluno/sessao/s1/e2?data=2026-12-04');
  });

  it('já no exercício (toque na notificação com ele aberto), não empilha a mesma tela', () => {
    mockCaminho = '/aluno/sessao/s1/e2';
    montar();
    act(() => valorAtual().voltarAoTreino('e2'));
    expect(router.push).not.toHaveBeenCalled();
    act(() => valorAtual().voltarAoTreino('e1'));
    expect(router.push).toHaveBeenCalledWith('/aluno/sessao/s1/e1?data=2026-12-04');
  });
});

describe('useContinuarTreino: o "Continuar treino" do Início', () => {
  const continuar: { atual: ReturnType<typeof useContinuarTreino> | null } = { atual: null };
  function Cartao() {
    const v = useContinuarTreino('v1', '2026-12-04');
    useEffect(() => { continuar.atual = v; });
    return null;
  }
  const SESSAO = { uid: 's1', nome: 'A', exercicios: [
    { uid: 'e1', nome: 'Supino', series: [{ uid: 'a1' }, { uid: 'a2' }] }, { uid: 'e2', nome: 'Remada', series: [{ uid: 'b1' }] },
  ] } as unknown as Sessao;
  beforeEach(() => {
    mockInicios = { 'v1|s1|2026-12-04': new Date().toISOString() };
    mockCaminho = '/aluno';
    jest.mocked(router.push).mockClear();
  });

  it('abre direto o exercício em que o aluno estava', () => {
    act(() => { create(<ProvedorDoTreinoEmAndamento><Espiao /><Cartao /></ProvedorDoTreinoEmAndamento>); });
    act(() => valorAtual().marcarExercicio('s1', '2026-12-04', 'e2'));
    act(() => continuar.atual!(SESSAO));
    expect(router.push).toHaveBeenCalledWith('/aluno/sessao/s1/e2?data=2026-12-04');
  });

  it('sem o provedor do treino em andamento, abre a lista do dia', () => {
    act(() => { create(<Cartao />); });
    act(() => continuar.atual!(SESSAO));
    expect(router.push).toHaveBeenCalledWith('/aluno/sessao/s1?data=2026-12-04');
  });
});
