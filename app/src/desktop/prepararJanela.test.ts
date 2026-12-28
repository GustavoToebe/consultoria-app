import { marcarPendencia } from '../plataforma/pendenciasDaJanela';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { edicaoBloqueada } from './estadoDaAtualizacao';
import { ligarAtualizacao } from './prepararJanela';

const mockPendentes = jest.fn((): unknown[] => []);
jest.mock('../ui/GuardaDeSaida', () => ({ guardaAtiva: () => ({ pendentes: mockPendentes }) }));

/** O Tauri de mentira: guarda os ouvintes e deixa o teste decidir quando cada gravação termina. */
describe('desktop/prepararJanela', () => {
  const global = globalThis as Record<string, unknown>;
  const { window: janelaOriginal, document: documentoOriginal, Element: elementoOriginal } = global;
  const ouvintes: Record<string, (bruto: unknown) => void> = {};
  const respostas: unknown[] = [];
  let terminarGravacao: () => void;
  let digitar: (e: unknown) => void;
  class Campo {
    isConnected = true;
    constructor(private emFolha: boolean) {}
    closest() { return this.emFolha ? {} : null; }
  }
  let desligar: () => void;

  const emitir = (evento: string, payload: unknown = null) => ouvintes[evento]({ event: evento, id: 1, payload });
  const fase = (f: string) => emitir('overtraining:atualizacao-estado', { fase: f, versaoAtual: '0.2.0', canal: 'estavel', instalarAoSair: false });
  const gravar = () => void invocarComandoDesktop('sessao_requisicao_api', { entrada: { metodo: 'PUT' } });

  beforeEach(async () => {
    jest.useFakeTimers();
    respostas.length = 0;
    mockPendentes.mockReturnValue([]);
    const callbacks: ((bruto: unknown) => void)[] = [];
    global.window = {
      __TAURI_INTERNALS__: {
        transformCallback: (cb: (bruto: unknown) => void) => callbacks.push(cb) - 1,
        invoke: (comando: string, args: { event: string; handler: number }) => {
          if (comando === 'plugin:event|listen') ouvintes[args.event] = callbacks[args.handler];
          if (comando === 'atualizacao_janela_pronta') respostas.push(args);
          if (comando === 'atualizacao_estado') return Promise.reject(new Error('só a principal'));
          if (comando === 'sessao_requisicao_api') return new Promise<void>((r) => { terminarGravacao = r; });
          return Promise.resolve();
        },
      },
    };
    global.document = { querySelectorAll: () => [], addEventListener: (_: string, f: (e: unknown) => void) => { digitar = f; }, removeEventListener: jest.fn() };
    global.Element = Campo;
    desligar = ligarAtualizacao();
    await jest.advanceTimersByTimeAsync(0);
  });

  afterEach(() => {
    fase('pronta');
    desligar();
    jest.useRealTimers();
    global.window = janelaOriginal;
    global.document = documentoOriginal;
    global.Element = elementoOriginal;
  });

  it('sem nada pendente responde 0 e segue bloqueada até a fase sair de preparando e instalando', async () => {
    emitir('overtraining:atualizacao-preparar');
    expect(edicaoBloqueada()).toBe(true);
    await jest.advanceTimersByTimeAsync(200);
    expect(respostas).toEqual([{ pendencias: 0 }]);
    await jest.advanceTimersByTimeAsync(9_000);
    expect(edicaoBloqueada()).toBe(true);
    fase('preparando');
    fase('instalando');
    expect(edicaoBloqueada()).toBe(true);
    fase('pronta');
    expect(edicaoBloqueada()).toBe(false);
  });

  it('só responde 0 depois que o salvamento em curso termina', async () => {
    gravar();
    emitir('overtraining:atualizacao-preparar');
    await jest.advanceTimersByTimeAsync(3_000);
    expect(respostas).toEqual([]);
    terminarGravacao();
    await jest.advanceTimersByTimeAsync(200);
    expect(respostas).toEqual([{ pendencias: 0 }]);
  });

  it('salvamento que não termina conta como pendência, antes dos 10 s do Rust', async () => {
    gravar();
    emitir('overtraining:atualizacao-preparar');
    await jest.advanceTimersByTimeAsync(8_500);
    expect(respostas).toEqual([{ pendencias: 1 }]);
    terminarGravacao();
    await jest.advanceTimersByTimeAsync(0);
  });

  it('soma editor, folha com rascunho e painel dividido', async () => {
    mockPendentes.mockReturnValue([{}]);
    const desmarcar = marcarPendencia();
    global.document = {
      ...(global.document as object),
      querySelectorAll: () => [
        { contentWindow: { __OVT_PREPARAR__: () => Promise.resolve(2) } },
        { contentWindow: {} },
        { get contentWindow() { throw new Error('outra origem'); } },
      ],
    };
    emitir('overtraining:atualizacao-preparar');
    await jest.advanceTimersByTimeAsync(200);
    expect(respostas).toEqual([{ pendencias: 4 }]);
    desmarcar();
  });

  it('texto digitado numa folha aberta conta; o de fora dela e o da folha que fechou, não', async () => {
    const naFolha = new Campo(true);
    digitar({ target: naFolha });
    digitar({ target: naFolha });
    digitar({ target: new Campo(false) });
    emitir('overtraining:atualizacao-preparar');
    await jest.advanceTimersByTimeAsync(200);
    naFolha.isConnected = false;
    emitir('overtraining:atualizacao-preparar');
    await jest.advanceTimersByTimeAsync(200);
    expect(respostas).toEqual([{ pendencias: 1 }, { pendencias: 0 }]);
  });

  it('dentro do painel dividido não fala com o Rust: só entrega a conta à janela de fora', async () => {
    desligar();
    const tauri = global.window as Record<string, unknown>;
    const painel: Record<string, unknown> = { ...tauri, parent: {} };
    global.window = painel;
    const desligarPainel = ligarAtualizacao();
    const conta = (painel.__OVT_PREPARAR__ as () => Promise<number>)();
    await jest.advanceTimersByTimeAsync(200);
    await expect(conta).resolves.toBe(0);
    expect(respostas).toEqual([]);
    desligarPainel();
    expect(painel.__OVT_PREPARAR__).toBeUndefined();
    global.window = tauri;
    desligar = ligarAtualizacao();
    await jest.advanceTimersByTimeAsync(0);
  });
});
