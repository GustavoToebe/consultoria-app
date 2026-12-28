import { useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { salvarRascunho } from '../../api/rotas';
import { adquirirLockDeEdicao } from '../../desktop/gerenciadorDeJanelas';
import { lerRascunhoDesktop } from '../../offline/repositorioDesktop';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { buscarPlanoNaSessao } from './cacheDosPlanos';
import { usePlanoEditor } from './usePlanoEditor';

/**
 * Computador compartilhado: o banco local vive só na memória e o Rust recusa atualizar enquanto houver rascunho que não
 * está `sincronizado`. O que foi salvo no servidor, desfeito ou descartado tem de deixar a linha encerrada.
 */
type Linha = { id: string; tipo: string; recursoId: string; revisaoOriginal: string | null; payloadJson: string; estado?: string };
let mockLinha: Linha | null = null;
let mockCompartilhado = false;

jest.mock('../../plataforma/ambiente', () => ({ ehDesktop: () => true }));
jest.mock('../../desktop/gerenciadorDeJanelas', () => ({
  adquirirLockDeEdicao: jest.fn(async () => ({ adquirido: true })),
  liberarLockDeEdicao: jest.fn(async () => undefined),
  propagarAtualizacaoDeDados: jest.fn(async () => undefined),
  focarJanela: jest.fn(),
}));
jest.mock('../../offline/repositorioDesktop', () => ({
  bancoSoNaMemoria: async () => mockCompartilhado,
  lerRascunhoDesktop: jest.fn(async () => mockLinha),
  salvarRascunhoDesktop: jest.fn(async (entrada: Linha) => {
    mockLinha = { estado: 'salvo_local', ...entrada };
  }),
}));
jest.mock('../../ui/GuardaDeSaida', () => ({ useGuardaDeSaida: jest.fn() }));
jest.mock('../../api/cliente', () => ({ ErroApi: class ErroApi extends Error {} }));
jest.mock('../../api/rotas', () => ({ salvarRascunho: jest.fn() }));
const mockDetalhe = (versao: number, texto: string) => ({
  plano: { id: 'p1', titulo: 'Treino A', inicio: null, fim: null, versao, pastaId: null },
  versoes: [],
  rascunho: { texto },
});
jest.mock('./cacheDosPlanos', () => ({
  buscarPlanoNaSessao: jest.fn(async () => mockDetalhe(1, 'do servidor')),
  planoNaSessao: () => undefined,
  guardarPlanoSalvo: jest.fn(),
  revalidacaoEntra: () => true,
}));

type Editor = ReturnType<typeof usePlanoEditor<{ texto: string }>>;
let editor: Editor;
let montado: ReactTestRenderer;
const normalizar = (c: unknown) => c as { texto: string };
function Sonda() {
  const lido = usePlanoEditor('treino', 'p1', normalizar);
  useLayoutEffect(() => { editor = lido; });
  return null;
}

const avancar = (ms = 0) => act(() => jest.advanceTimersByTimeAsync(ms));
const editar = (texto: string) => act(async () => editor.alterarConteudo(() => ({ texto })));

describe('usePlanoEditor no desktop: a linha do autosave', () => {
  const global = globalThis as Record<string, unknown>;
  const janelaOriginal = global.window;

  beforeEach(async () => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    global.window = { dispatchEvent: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() };
    jest.useFakeTimers();
    mockLinha = null;
    mockCompartilhado = false;
    jest.mocked(adquirirLockDeEdicao).mockImplementation(async () => ({ adquirido: true }) as never);
  });
  afterEach(() => {
    act(() => montado.unmount());
    jest.useRealTimers();
    global.window = janelaOriginal;
  });

  async function abrir() {
    act(() => { montado = create(<Sonda />); });
    await avancar();
  }

  it('servidor confirmou o salvar: fica sincronizado', async () => {
    await abrir();
    await editar('novo');
    await avancar(1_300);
    expect(mockLinha?.estado).toBe('salvo_local');
    jest.mocked(salvarRascunho).mockResolvedValue(mockDetalhe(2, 'novo') as never);
    await act(async () => { await editor.salvar(); });
    await avancar();
    expect(mockLinha?.estado).toBe('sincronizado');
    expect(editor.rascunhoLocal).toBeNull();
  });

  it('desfez até o que o servidor tem: fica sincronizado', async () => {
    await abrir();
    await editar('novo');
    await avancar(1_300);
    await act(async () => editor.desfazer());
    await avancar();
    expect(mockLinha?.estado).toBe('sincronizado');
  });

  it('editou de novo enquanto a linha era encerrada: ela segue como não enviada e o autosave grava a edição nova', async () => {
    await abrir();
    await editar('novo');
    await avancar(1_300);
    // Segura toda leitura da linha até a edição nova chegar.
    const presas: (() => void)[] = [];
    const segurar = () => new Promise<never>((r) => { presas.push(() => r(mockLinha as never)); });
    jest.mocked(lerRascunhoDesktop).mockImplementation(segurar);
    jest.mocked(salvarRascunho).mockResolvedValue(mockDetalhe(2, 'novo') as never);
    await act(async () => { await editor.salvar(); });
    await editar('mais novo ainda');
    expect(presas.length).toBeGreaterThan(0);
    jest.mocked(lerRascunhoDesktop).mockImplementation(async () => mockLinha as never);
    await act(async () => presas.forEach((soltar) => soltar()));
    await avancar();
    expect(mockLinha?.estado).toBe('salvo_local');
    await avancar(1_300);
    expect(mockLinha?.estado).toBe('salvo_local');
    expect(mockLinha?.payloadJson).toContain('mais novo ainda');
  });

  const linhaDaVersao = (versaoBase: number): Linha => ({
    id: 'plano:treino:p1', tipo: 'plano_treino', recursoId: 'p1', revisaoOriginal: String(versaoBase), estado: 'salvo_local',
    payloadJson: JSON.stringify({ titulo: 'Treino A', inicio: '', fim: '', conteudo: { texto: 'perdido' }, versaoBase, salvoEm: '' }),
  });
  const semLock = () => jest.mocked(adquirirLockDeEdicao).mockImplementation(async () => ({ adquirido: false, janelaDona: 'ovt-aux-1' }) as never);
  /** O `descartar` que o editor entregou à guarda na última renderização. */
  const descartarDaGuarda = () => jest.mocked(useGuardaDeSaida).mock.lastCall?.[3]?.descartar;

  it('versão nova chegou do servidor: o rascunho recuperado deixa de ser oferecido e não sobrescreve', async () => {
    mockLinha = linhaDaVersao(1);
    await abrir();
    expect(editor.rascunhoLocal).not.toBeNull();
    jest.mocked(buscarPlanoNaSessao).mockResolvedValueOnce(mockDetalhe(2, 'do assistente') as never);
    await act(async () => editor.recarregar());
    await avancar();
    expect(editor.rascunhoLocal).toBeNull();
    await act(async () => editor.restaurarRascunhoLocal());
    expect(editor.estado?.conteudo).toEqual({ texto: 'do assistente' });
  });

  it('janela sem o lock não encerra o rascunho da dona, nem ao salvar nem o de versão antiga', async () => {
    semLock();
    mockLinha = linhaDaVersao(0);
    await abrir();
    expect(mockLinha?.estado).toBe('salvo_local');
    await editar('desta janela');
    jest.mocked(salvarRascunho).mockResolvedValue(mockDetalhe(2, 'desta janela') as never);
    await act(async () => { await editor.salvar(); });
    await avancar();
    expect(mockLinha?.estado).toBe('salvo_local');
  });

  it('rascunho de versão que já passou é encerrado ao carregar; de versão maior que a da tela, não', async () => {
    mockLinha = linhaDaVersao(0);
    await abrir();
    expect(mockLinha?.estado).toBe('sincronizado');
    act(() => montado.unmount());

    mockLinha = linhaDaVersao(2);
    await abrir();
    expect(mockLinha?.estado).toBe('salvo_local');
  });

  it.each([
    ['computador compartilhado: "Sair sem salvar" encerra o rascunho', true, 'sincronizado'],
    ['computador comum: "Sair sem salvar" guarda o rascunho para recuperar', false, 'salvo_local'],
  ])('%s', async (_, compartilhado, esperado) => {
    mockCompartilhado = compartilhado;
    await abrir();
    await editar('novo');
    await avancar(1_300);
    await act(async () => descartarDaGuarda()?.());
    await avancar(1_300);
    expect(mockLinha?.estado).toBe(esperado);
  });

  it('"Descartar" o rascunho recuperado: fica sincronizado e não é oferecido de novo', async () => {
    const payloadJson = JSON.stringify({ titulo: 'Treino A', inicio: '', fim: '', conteudo: { texto: 'perdido' }, versaoBase: 1, salvoEm: '' });
    mockLinha = { id: 'plano:treino:p1', tipo: 'plano_treino', recursoId: 'p1', revisaoOriginal: '1', payloadJson, estado: 'salvo_local' };
    await abrir();
    expect(editor.rascunhoLocal).not.toBeNull();
    await act(async () => editor.descartarRascunhoLocal());
    await avancar();
    expect(mockLinha).toMatchObject({ estado: 'sincronizado', payloadJson });

    act(() => montado.unmount());
    await abrir();
    expect(editor.rascunhoLocal).toBeNull();
  });
});
