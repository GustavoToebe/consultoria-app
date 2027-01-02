import { act, create } from 'react-test-renderer';

import { ErroApi } from '../../api/cliente';
import HistoricoAluno from '../../app/aluno/historico';

/**
 * A tela Histórico quando a internet vai e volta (30/12): o que ela busca de novo sozinha, e quantas vezes. Rotas e
 * avisos de resposta simulados (o histórico avisa antes de resolver, como o cliente); os cartões ficam de fora.
 */
const mockOuvintes = new Set<(saiuEm: number, ok: boolean) => void>();
jest.mock('../../api/cliente', () => ({
  ...jest.requireActual<object>('../../api/cliente'),
  aoResponderApi: (ouvinte: (saiuEm: number, ok: boolean) => void) => {
    mockOuvintes.add(ouvinte);
    return () => mockOuvintes.delete(ouvinte);
  },
}));

const depois = () => new Promise((r) => setTimeout(r, 1));
const mockHistorico = jest.fn(async () => {
  await depois();
  [...mockOuvintes].forEach((ouvinte) => ouvinte(Date.now(), true));
  return [];
});
const mockPastas = jest.fn(async (): Promise<never[]> => {
  await depois();
  throw new ErroApi(0, null, 'Sem conexão');
});
jest.mock('../../api/rotas', () => ({
  historicoAluno: () => mockHistorico(),
  pastasDoAluno: () => mockPastas(),
  conferirConexao: () => Promise.resolve(),
}));

let mockRegistros: object[] = [];
const mockAluno = { pacote: null, escolhida: null, falhas: [], tentarDeNovo: () => undefined, online: true };
jest.mock('../../offline/AlunoProvider', () => ({ useAluno: () => ({ ...mockAluno, registros: mockRegistros }) }));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-router',() => ({ router: { push: () => undefined }, useLocalSearchParams: () => ({}) }));
jest.mock('../useDiaDeHoje', () => ({ useHojeEmBrasilia: () => '2030-01-15' }));
jest.mock('../useContatoDoPdf', () => ({ useContatoDoPdf: () => null }));
jest.mock('../useSessaoDoDia', () => ({ caminhoDaSessao: () => '/' }));
jest.mock('../TelaDoAluno', () => ({ TelaDoAluno: ({ children }: { children: unknown }) => children }));
jest.mock('../../ui/Aviso', () => ({ useAviso: () => ({ avisar: () => undefined }) }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/Cabecalho', () => ({ Cabecalho: () => null }));
jest.mock('../../ui/BarraDeFiltros', () => ({ BarraDeFiltros: () => null, GrupoDoPainel: () => null }));
jest.mock('../../ui/Escolha', () => ({ Escolha: () => null }));
jest.mock('../../ui/Abas', () => ({ Abas: () => null }));
jest.mock('../../ui/RolagemComTopo', () => ({ useRolagem: () => ({ rolarAte: () => undefined }) }));
jest.mock('../../ui/AlvoDeRolagem', () => ({ AlvoDeRolagem: ({ children }: { children: unknown }) => children }));
jest.mock('../../ui/NoPlano', () => ({ NoPlano: () => null }));
jest.mock('../../ui/PrincipalComApoio', () => ({ PrincipalComApoio: () => null }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/Cartao', () => ({ Cartao: () => null }));
jest.mock('../../ui/Texto', () => ({ Texto: () => null }));
jest.mock('../../ui/Esqueleto', () => ({ Esqueleto: () => null }));
jest.mock('../../ui/Estados', () => ({ MensagemErro: () => null, Vazio: () => null }));
jest.mock('../../pdf/imprimir', () => ({ imprimir: () => undefined }));
jest.mock('../../pdf/logo', () => ({ logoComoDataUri: () => Promise.resolve(null) }));
jest.mock('../atualizacao/HistoricoAtualizacoes', () => ({ HistoricoAtualizacoes: () => null }));
jest.mock('../cardio/CartaoDosCardios', () => ({ CartaoDosCardios: () => null }));
jest.mock('../cardio/CartaoEvolucaoDoCardio', () => ({ CartaoEvolucaoDoCardio: () => null }));
jest.mock('./BarraDosRegistros', () => ({ BarraDosRegistros: () => null }));
jest.mock('./ColunasDoHistorico', () => ({ ColunasDoHistorico: () => null }));
jest.mock('./RegistrosPorSemana', () => ({ RegistrosPorSemana: () => null }));
jest.mock('./CorpoDoHistorico', () => ({ CorpoDoHistorico: () => null }));
jest.mock('../../treinador/CargasPorDivisao', () => ({ CargasPorDivisao: () => null }));
jest.mock('../../treinador/CartaoAvaliacaoFisica', () => ({ CartaoAvaliacaoFisica: () => null }));
jest.mock('../../treinador/CartaoPeso', () => ({ CartaoPeso: () => null }));
jest.mock('../../treinador/CartaoProgresso', () => ({ CartaoProgresso: () => null }));
jest.mock('../../fotos/CartaoFotos', () => ({ CartaoFotos: () => null }));

async function assentar() {
  for (let i = 0; i < 20; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
}

it('pastas sem conexão e histórico respondendo não viram laço; série que sai da fila busca o período de novo', async () => {
  const naFila = (uid: string) => ({ situacao: 'PENDENTE', concluida: true, data: '2030-01-15', exercicioUid: 'e', serieUid: uid });
  mockRegistros = [naFila('a'), naFila('b')];
  let tela!: ReturnType<typeof create>;
  await act(async () => { tela = create(<HistoricoAluno />); });
  await assentar();
  expect(mockPastas).toHaveBeenCalledTimes(1);
  expect(mockHistorico).toHaveBeenCalledTimes(1);

  mockRegistros = [naFila('b')];
  await act(async () => tela.update(<HistoricoAluno />));
  await assentar();
  expect(mockHistorico).toHaveBeenCalledTimes(2);
  expect(mockPastas).toHaveBeenCalledTimes(1);
  act(() => tela.unmount());
});
