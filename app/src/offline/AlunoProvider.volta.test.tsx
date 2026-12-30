import { AppState } from 'react-native';
import type { ReactTestRenderer } from 'react-test-renderer';

import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { AlunoProvider, INTERVALO_ENTRE_DOWNLOADS_MS, useAluno } from './AlunoProvider';
import { emMemoria } from './armazenamento';
import { RepositorioChaveValor, type RepositorioLocal } from './repositorioLocal';

/**
 * O treinador publica com o app do aluno aberto (29/12): voltar para o app ou a internet voltar baixa o plano de novo,
 * mesmo sem nada na fila. API, sessão, rede e lembretes simulados; o repositório é o de verdade (chave-valor em memória).
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockSessaoFixa = { offline: false, retornoHabilitado: false, atualizarMarca: () => undefined, aoSair: () => () => undefined };
jest.mock('../sessao/SessaoProvider', () => ({ useSessao: () => mockSessaoFixa }));

const mockPainel = jest.fn<Promise<unknown>, []>();
const mockMobilidade = jest.fn<Promise<unknown>, []>();
jest.mock('../api/rotas', () => ({
  painelAluno: () => mockPainel(),
  mobilidadeAluno: () => mockMobilidade(),
  historicoAluno: () => Promise.resolve([]),
  demonstracoesDoAluno: () => Promise.resolve([]),
  planosDaPastaAluno: () => Promise.reject(new Error('não usado')),
  registrosMobilidadeDoAluno: () => Promise.resolve([]),
}));
jest.mock('../aluno/atualizacao/lembretes', () => ({
  iniciarLembretesAtualizacao: () => undefined,
  reagendarLembretesAtualizacao: () => Promise.resolve(),
}));
jest.mock('./limparDadosDoAluno', () => ({ limparDadosDoAluno: () => Promise.resolve() }));
let mockRede: (estado: { isConnected: boolean }) => void = () => undefined;
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: (ouvinte: (estado: { isConnected: boolean }) => void) => { mockRede = ouvinte; return () => undefined; } },
}));
jest.mock('../ui/vibrar', () => ({ vibrar: { leve: () => undefined, sucesso: () => undefined } }));

let mockRepositorio: RepositorioLocal;
jest.mock('./abrirRepositorio', () => ({ abrirRepositorio: () => mockRepositorio }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

let ultimo!: ReturnType<typeof useAluno>;
const guardar = (valor: ReturnType<typeof useAluno>) => {
  ultimo = valor;
};
function Sonda({ aoRender }: { aoRender: typeof guardar }) {
  aoRender(useAluno());
  return null;
}

async function assentar(vezes = 8) {
  for (let i = 0; i < vezes; i++) {
    await Renderer.act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

let montado: ReactTestRenderer | null = null;
let agora = 0;
let voltarAoApp: () => Promise<void>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  agora = Date.now();
  jest.spyOn(Date, 'now').mockImplementation(() => agora);
  const ouvintes: ((estado: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, ouvinte) => {
    ouvintes.push(ouvinte as (estado: string) => void);
    return { remove: () => undefined } as never;
  });
  voltarAoApp = async () => {
    await Renderer.act(async () => ouvintes.forEach((o) => o('active')));
    await assentar();
  };
  mockPainel.mockReset().mockRejectedValue(new Error('sem pacote no teste'));
  mockMobilidade.mockReset().mockRejectedValue(new Error('sem mobilidade no teste'));
  mockRepositorio = new RepositorioChaveValor(emMemoria(), 'u1', () => 'id');
});

afterEach(async () => {
  await Renderer.act(async () => {
    montado?.unmount();
    montado = null;
  });
  jest.restoreAllMocks();
});

async function montar() {
  await Renderer.act(async () => {
    montado = Renderer.create(
      <AlunoProvider usuarioId="u1">
        <Sonda aoRender={guardar} />
      </AlunoProvider>,
    );
  });
  await assentar();
}

const PAINEL = { marca: { nome: 'Teste' }, configuracao: { tipoTrabalho: 'WS', arredondamentoKg: 1 }, treino: null, dieta: null, ultimasCargas: {} };

describe('AlunoProvider: o plano publicado com o app aberto', () => {
  it('voltar para o app baixa de novo; idas e voltas seguidas não repetem; o aviso usa o mesmo intervalo', async () => {
    mockPainel.mockResolvedValue(PAINEL);
    await montar();
    expect(mockPainel).toHaveBeenCalledTimes(1);

    await voltarAoApp();
    await voltarAoApp();
    await Renderer.act(() => ultimo.atualizarPlano());
    expect(mockPainel).toHaveBeenCalledTimes(1);

    agora += INTERVALO_ENTRE_DOWNLOADS_MS;
    mockPainel.mockResolvedValue({ ...PAINEL, marca: { nome: 'Publicado' } });
    await voltarAoApp();
    await voltarAoApp();
    expect(mockPainel).toHaveBeenCalledTimes(2);
    expect(ultimo.pacote?.pacote.marca.nome).toBe('Publicado');
  });

  it('a internet que volta baixa na hora depois de uma falha, sem apagar o que estava no aparelho', async () => {
    mockPainel.mockResolvedValue(PAINEL);
    await montar();
    agora += INTERVALO_ENTRE_DOWNLOADS_MS;
    mockPainel.mockRejectedValue(new Error('sem internet'));
    await voltarAoApp();
    expect(ultimo.pacote?.pacote.marca.nome).toBe('Teste');

    mockPainel.mockResolvedValue({ ...PAINEL, marca: { nome: 'Publicado' } });
    await Renderer.act(async () => {
      mockRede({ isConnected: false });
      mockRede({ isConnected: true });
    });
    await assentar();
    expect(ultimo.pacote?.pacote.marca.nome).toBe('Publicado');
  });

  it('plano novo que o app não lê não apaga o anterior: ele continua e a tela é avisada', async () => {
    mockPainel.mockResolvedValue(PAINEL);
    await montar();
    agora += INTERVALO_ENTRE_DOWNLOADS_MS;
    mockPainel.mockResolvedValue({ ...PAINEL, treino: { versaoId: 'v2', inicio: null, conteudo: { sessoes: 'formato novo' } } });
    await voltarAoApp();
    expect(ultimo.pacote?.pacote.marca.nome).toBe('Teste');
    expect(ultimo.pacote?.pacote.treino).toBeNull();
    expect(ultimo.pacoteRecusado).toBe(true);
  });

  it('publicado durante o treino: a mobilidade nova entra e o treino em andamento não troca', async () => {
    const plano = (v: string) => ({ ...PAINEL, treino: { versaoId: v, inicio: null, conteudo: { sessoes: [] } } });
    mockPainel.mockResolvedValue(plano('v1'));
    await montar();
    // Peso digitado conta como treino em andamento (`treinandoNaVersao`).
    await Renderer.act(async () => ultimo.salvarRascunhoDaSerie(
      { planoVersaoId: 'v1', exercicioUid: 'e1', exercicioId: 'x1', serieUid: 'a', data: hojeDoCiclo() },
      { carga: 40, contexto: { sessaoUid: 's1', sessaoNome: 'Peito', exercicioNome: 'Supino', numero: 1, semCarga: false, preparacao: false, trabalho: true } },
    ));
    await assentar();
    expect(ultimo.mobilidade).toBeNull();

    agora += INTERVALO_ENTRE_DOWNLOADS_MS;
    mockPainel.mockResolvedValue(plano('v2'));
    mockMobilidade.mockResolvedValue({ mobilidade: { id: 'm1', conteudo: { exercicios: [] } }, pastaConcluidaEm: null, pastaAtual: true });
    await voltarAoApp();
    expect(ultimo.mobilidade?.id).toBe('m1');
    expect(ultimo.pacote?.pacote.treino?.versaoId).toBe('v1');
  });
});
