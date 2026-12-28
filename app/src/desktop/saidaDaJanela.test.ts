import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { marcarPendencia } from '../plataforma/pendenciasDaJanela';
import { avisarSaidaImpedida, avisoDaFaixa, edicaoBloqueada, useAtualizacaoDesktop, type RetratoAtualizacao } from './estadoDaAtualizacao';
import { fecharEstaJanela, ligarAtualizacao, sairDoOvertraining } from './prepararJanela';

/** "Sair", bandeja, X e Ctrl+W: nada fecha por cima de alteração não salva. Primeiro como auxiliar, depois principal. */
let mockPendente = false;
const mockPedir = jest.fn<void, [() => void]>();
jest.mock('../ui/GuardaDeSaida', () => ({
  guardaAtiva: () => ({
    pendentes: () => (mockPendente ? [{}] : []),
    confirmar: (acao: () => void) => (mockPendente ? mockPedir(acao) : acao()),
  }),
}));

describe('desktop: saída e fechamento de janela', () => {
  const global = globalThis as Record<string, unknown>;
  const { window: janelaOriginal, document: documentoOriginal } = global;
  const ouvintes: Record<string, (bruto: unknown) => void> = {};
  const chamadas: [string, unknown][] = [];
  let principal = false;
  let responderSaida: (titulos: string[]) => void;
  let retrato: RetratoAtualizacao;
  let desligar: () => void;

  const emitir = (evento: string, payload: unknown = null) => act(() => ouvintes[evento]({ event: evento, id: 1, payload }));
  const respostas = () => chamadas.filter(([c]) => c === 'atualizacao_janela_pronta').map(([, a]) => a);
  const chamou = (comando: string) => chamadas.some(([c]) => c === comando);
  const avancar = () => act(() => jest.advanceTimersByTimeAsync(200));
  function Sonda() {
    retrato = useAtualizacaoDesktop();
    return null;
  }

  async function ligar() {
    const callbacks: ((bruto: unknown) => void)[] = [];
    global.window = {
      __TAURI_INTERNALS__: {
        transformCallback: (cb: (bruto: unknown) => void) => callbacks.push(cb) - 1,
        invoke: (comando: string, args: { event: string; handler: number }) => {
          if (comando === 'plugin:event|listen') ouvintes[args.event] = callbacks[args.handler];
          else chamadas.push([comando, args]);
          if (comando === 'atualizacao_estado' && !principal) return Promise.reject(new Error('só a principal'));
          if (comando === 'sistema_encerrar_app') return new Promise<string[]>((r) => { responderSaida = r; });
          return Promise.resolve();
        },
      },
    };
    global.document = { querySelectorAll: () => [], addEventListener: jest.fn(), removeEventListener: jest.fn() };
    desligar = ligarAtualizacao();
    await act(() => jest.advanceTimersByTimeAsync(0));
    act(() => void create(createElement(Sonda)));
  }

  beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
  beforeEach(() => {
    jest.useFakeTimers();
    chamadas.length = 0;
    mockPendente = false;
    mockPedir.mockClear();
    avisarSaidaImpedida(null);
  });
  afterEach(() => {
    desligar();
    jest.useRealTimers();
    global.window = janelaOriginal;
    global.document = documentoOriginal;
  });

  it('auxiliar: X e Ctrl+W perguntam antes de fechar', async () => {
    await ligar();
    mockPendente = true;
    const fechar = jest.fn(async () => undefined);
    fecharEstaJanela(fechar);
    await avancar();
    expect(fechar).not.toHaveBeenCalled();
    act(() => mockPedir.mock.calls[0][0]());
    await avancar();
    expect(fechar).toHaveBeenCalled();
  });

  it('auxiliar: folha com rascunho, que a guarda não conhece, segura o fechamento e avisa', async () => {
    await ligar();
    const desmarcar = marcarPendencia();
    const fechar = jest.fn(async () => undefined);
    fecharEstaJanela(fechar);
    await avancar();
    expect(fechar).not.toHaveBeenCalled();
    expect(retrato.saidaImpedida).toEqual(['esta janela']);
    desmarcar();
  });

  it('auxiliar: conferência do X não solta a guarda na resposta ao Rust; o segundo clique em curso é ignorado', async () => {
    await ligar();
    mockPendente = true;
    const fechar = jest.fn(async () => undefined);
    fecharEstaJanela(fechar);
    fecharEstaJanela(fechar);
    // O "Sair" da bandeja chega com a conferência do X ainda correndo.
    emitir('overtraining:saida-preparar');
    await avancar();
    expect(respostas()).toEqual([{ pendencias: 1 }]);
    expect(mockPedir).toHaveBeenCalledTimes(1);
    // "Continuar editando" não avisa ninguém: o X volta a valer.
    fecharEstaJanela(fechar);
    await avancar();
    expect(mockPedir).toHaveBeenCalledTimes(2);
  });

  it('"Sair" demorando: "Fechando…" até o Rust dizer que não vai mais sair', async () => {
    await ligar();
    emitir('overtraining:saida-fechando', true);
    expect(avisoDaFaixa(retrato)?.texto).toBe('Fechando…');
    emitir('overtraining:saida-fechando', false);
    expect(avisoDaFaixa(retrato)).toBeNull();
  });

  it('principal: o X só oculta, sem pergunta', async () => {
    principal = true;
    await ligar();
    mockPendente = true;
    const fechar = jest.fn(async () => undefined);
    fecharEstaJanela(fechar);
    expect(fechar).toHaveBeenCalled();
    expect(mockPedir).not.toHaveBeenCalled();
  });

  it('bandeja com alteração aqui: pergunta, e a resposta à conferência do Rust não conta a guarda já respondida', async () => {
    await ligar();
    mockPendente = true;
    emitir('overtraining:saida-impedida', ['Overtraining']);
    await avancar();
    expect(chamou('sistema_encerrar_app')).toBe(false);
    act(() => mockPedir.mock.calls[0][0]());
    expect(chamou('sistema_encerrar_app')).toBe(true);

    emitir('overtraining:saida-preparar');
    await avancar();
    expect(respostas()).toEqual([{ pendencias: 0 }]);
    expect(edicaoBloqueada()).toBe(false);

    // Outra janela segurou: a faixa diz qual, e a guarda volta a contar.
    await act(async () => responderSaida(['Overtraining — Dieta']));
    expect(retrato.saidaImpedida).toEqual(['Overtraining — Dieta']);
    emitir('overtraining:saida-preparar');
    await avancar();
    expect(respostas()).toEqual([{ pendencias: 0 }, { pendencias: 1 }]);
  });

  it('folha com rascunho além do editor: não oferece descartar o editor, só avisa', async () => {
    await ligar();
    mockPendente = true;
    const desmarcar = marcarPendencia();
    emitir('overtraining:saida-impedida', ['Overtraining']);
    await avancar();
    expect(mockPedir).not.toHaveBeenCalled();
    expect(retrato.saidaImpedida).toEqual(['Overtraining']);
    desmarcar();
  });

  it('"Sair" com outra janela pendente além desta: não pergunta (nada se descarta) e diz quais', async () => {
    await ligar();
    mockPendente = true;
    act(() => sairDoOvertraining());
    expect(chamou('sistema_encerrar_app')).toBe(true);
    await act(async () => responderSaida(['Overtraining', 'Overtraining — Dieta']));
    expect(mockPedir).not.toHaveBeenCalled();
    expect(retrato.saidaImpedida).toEqual(['Overtraining', 'Overtraining — Dieta']);
  });

  it('bandeja com alteração em outra janela: só diz qual, sem perguntar nem pedir a saída de novo', async () => {
    await ligar();
    emitir('overtraining:saida-impedida', ['Overtraining — Treino']);
    expect(retrato.saidaImpedida).toEqual(['Overtraining — Treino']);
    expect(chamou('sistema_encerrar_app')).toBe(false);
  });
});
