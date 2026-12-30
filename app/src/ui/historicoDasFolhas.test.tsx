import type { PortalDaFolhaValor } from './Folha';

/**
 * O módulo que mexe no `window.history` de verdade, com um navegador de mentira em que o `popstate` de um `history.go`
 * chega depois de um atraso (como no Chromium ocupado) e as voltas pedidas são feitas em fila, cada uma a partir de onde
 * a anterior parou. O estado do módulo é global: cada teste carrega uma cópia nova (`jest.resetModules`).
 */
type Estado = Record<string, unknown> | null;

function criarNavegador(atrasoDoPopstate: number) {
  // A entrada da tela anterior e a da tela com a Folha (o `id` é o do expo-router).
  const entradas: Estado[] = [{ id: 'anterior' }, { id: 'tela' }];
  let atual = 1;
  const ouvintes: (() => void)[] = [];
  const history = {
    get state() { return entradas[atual]; },
    pushState(estado: Estado) { entradas.splice(atual + 1); entradas.push(estado); atual += 1; },
    replaceState(estado: Estado) { entradas[atual] = estado; },
    go(delta: number) {
      setTimeout(() => {
        const alvo = atual + delta;
        if (alvo < 0 || alvo >= entradas.length) return;
        atual = alvo;
        ouvintes.forEach((ouvir) => ouvir());
      }, atrasoDoPopstate);
    },
  };
  const janela = {
    history,
    addEventListener: (tipo: string, ouvir: () => void) => { if (tipo === 'popstate') ouvintes.push(ouvir); },
    removeEventListener: () => undefined,
  };
  return { janela, atual: () => entradas[atual] };
}

function carregar(atrasoDoPopstate: number) {
  // Módulos recém-carregados (`jest.resetModules` no `beforeEach`): o estado do histórico das Folhas é global.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'web');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react') as typeof import('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const historico = require('./historicoDasFolhas') as typeof import('./historicoDasFolhas');
  // Depois dos `require`: carregar o react-native mexe no `window` global.
  const navegador = criarNavegador(atrasoDoPopstate);
  (globalThis as { window?: unknown }).window = navegador.janela;
  const fechou = jest.fn();
  function FolhaFalsa() {
    historico.useFolhaNoHistorico(fechou, {} as PortalDaFolhaValor);
    return null;
  }
  // Editor com alteração pendente: ocupa a entrada da guarda e pergunta no voltar (`perguntou`).
  const perguntou = jest.fn();
  function GuardaFalsa() {
    historico.useGuardaNoHistorico(true, perguntou);
    return null;
  }
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  const passar = (ms: number) => Renderer.act(() => { jest.advanceTimersByTime(ms); });
  return {
    perguntou,
    historico,
    navegador,
    fechou,
    passar,
    montar: (folhas: number, comGuarda = false) => {
      const filhos = [
        ...(comGuarda ? [React.createElement(GuardaFalsa, { key: 'guarda' })] : []),
        ...Array.from({ length: folhas }, (_, i) => React.createElement(FolhaFalsa, { key: i })),
      ];
      Renderer.act(() => {
        if (raiz) raiz.update(React.createElement(React.Fragment, null, filhos));
        else raiz = Renderer.create(React.createElement(React.Fragment, null, filhos));
      });
    },
  };
}

const janelaOriginal = (globalThis as { window?: unknown }).window;

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  (globalThis as { window?: unknown }).window = janelaOriginal;
});

describe('Folha no histórico do navegador (web)', () => {
  it('fechar a Folha volta só a entrada dela', () => {
    const { navegador, montar, passar } = carregar(5);
    montar(1);
    passar(0);
    expect(navegador.atual()).toEqual({ id: 'tela', folhaNivel: 1 });
    montar(0);
    passar(2_000);
    expect(navegador.atual()).toEqual({ id: 'tela' });
  });

  it('com o navegador lento (o popstate chega depois do tempo de espera), fechar a Folha não volta uma tela a mais', () => {
    const { navegador, montar, passar } = carregar(1_000);
    montar(1);
    passar(0);
    montar(0);
    passar(5_000);
    // Antes, a espera se soltava em 400 ms, o acerto via a entrada da Folha ainda lá e pedia outra volta: as duas juntas
    // tiravam a pessoa da tela (no e2e, para o about:blank).
    expect(navegador.atual()).toEqual({ id: 'tela' });
  });

  it('Folha aberta enquanto a volta lenta não chegou ganha a entrada dela depois que a volta chega', () => {
    const { navegador, fechou, montar, passar } = carregar(1_000);
    montar(1);
    passar(0);
    montar(0);
    passar(500);
    montar(1);
    passar(0);
    // A volta ainda vai chegar: empilhar agora faria ela desfazer a entrada nova.
    expect(navegador.atual()).toEqual({ id: 'tela', folhaNivel: 1 });
    passar(5_000);
    expect(navegador.atual()).toEqual({ id: 'tela', folhaNivel: 1 });
    // Nenhuma volta a mais chegou depois para fechar a Folha nova sem a pessoa pedir.
    expect(fechou).not.toHaveBeenCalled();
    // E o voltar seguinte fecha a Folha sem sair da tela.
    montar(0);
    passar(5_000);
    expect(navegador.atual()).toEqual({ id: 'tela' });
  });
});

describe('folha que abre junto com a tela', () => {
  it('fica na tela nova, mesmo registrada antes de a rota entrar no histórico: o voltar não pula uma tela a mais', () => {
    const { montar, navegador, passar } = carregar(10);
    montar(1); // o efeito da Folha corre antes de o expo-router empilhar a rota
    navegador.janela.history.pushState({ id: 'nova' });
    passar(0);
    expect(navegador.atual()).toEqual({ id: 'nova', folhaNivel: 1 });
    montar(0);
    passar(5_000);
    expect(navegador.atual()).toEqual({ id: 'nova' });
    navegador.janela.history.go(-1);
    passar(5_000);
    expect(navegador.atual()).toEqual({ id: 'tela' });
  });
});

describe('depoisDeFecharAsFolhas (navegar com o resultado de uma escolha feita na Folha)', () => {
  it('com a Folha fechando, só roda depois que a entrada dela voltou', () => {
    const { historico, navegador, montar, passar } = carregar(50);
    montar(1);
    passar(0);
    montar(0);
    const depois = jest.fn();
    historico.depoisDeFecharAsFolhas(depois);
    expect(depois).not.toHaveBeenCalled();
    passar(0);
    expect(depois).not.toHaveBeenCalled(); // a volta já foi pedida, o popstate ainda não chegou
    passar(100);
    expect(navegador.atual()).toEqual({ id: 'tela' });
    expect(depois).toHaveBeenCalledTimes(1);
    passar(5_000);
    expect(depois).toHaveBeenCalledTimes(1);
  });

  it('sem Folha aberta nem volta a caminho, roda na hora', () => {
    const { historico } = carregar(5);
    const depois = jest.fn();
    historico.depoisDeFecharAsFolhas(depois);
    expect(depois).toHaveBeenCalledTimes(1);
  });

  it('fora da web não espera nada, mesmo com Folha aberta', () => {
    const { historico, montar, passar } = carregar(5);
    montar(1);
    passar(0);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'ios');
    const depois = jest.fn();
    historico.depoisDeFecharAsFolhas(depois);
    expect(depois).toHaveBeenCalledTimes(1);
  });
});

describe('depoisDeFecharAsFolhas com o navegador lento (o popstate passa das esperas de 400 ms e de 1 s)', () => {
  it('a escolha gravada no endereço fica: `depois` só corre quando a entrada da Folha já voltou', () => {
    const { historico, navegador, montar, passar } = carregar(1_500);
    montar(1);
    passar(0);
    montar(0);
    // O que a Agenda faz: grava o filtro no endereço (um `router.replace`, que no navegador é `replaceState`).
    const depois = jest.fn(() => { (globalThis as unknown as { window: Window }).window.history.replaceState({ id: 'tela', filtro: 'meus' }, ''); });
    historico.depoisDeFecharAsFolhas(depois);
    passar(1_200);
    // Antes, a espera de 400 ms (e a de 1 s) soltava `depois` aqui, em cima da entrada da Folha, e o popstate atrasado o desfazia.
    expect(depois).not.toHaveBeenCalled();
    passar(5_000);
    expect(depois).toHaveBeenCalledTimes(1);
    expect(navegador.atual()).toEqual({ id: 'tela', filtro: 'meus' });
  });

  it('se o popstate nunca vier, `depois` corre na espera máxima (nada fica preso)', () => {
    const { historico, montar, passar } = carregar(600_000);
    montar(1);
    passar(0);
    montar(0);
    const depois = jest.fn();
    historico.depoisDeFecharAsFolhas(depois);
    passar(4_000);
    expect(depois).not.toHaveBeenCalled();
    passar(2_000);
    expect(depois).toHaveBeenCalledTimes(1);
  });
});

describe('guarda do editor × Aplicar do painel de filtros (B3)', () => {
  /** O que o `BarraDeFiltros.aplicar` faz com o painel aberto sobre o editor: fecha a Folha e grava depois que o histórico assenta. */
  function aplicarComGuarda(atraso: number) {
    const c = carregar(atraso);
    c.montar(0, true);
    c.passar(0);
    c.montar(1, true);
    c.passar(0);
    expect(c.navegador.atual()).toEqual({ id: 'tela', folhaNivel: 2 });
    const ordem: string[] = [];
    c.montar(0, true); // Aplicar: a Folha do painel sai
    c.historico.depoisDeFecharAsFolhas(() => ordem.push('aplicar'));
    return { ...c, ordem };
  }

  it('Aplicar com a guarda de baixo: grava e a guarda continua no histórico (o voltar ainda pergunta)', () => {
    const { navegador, ordem, passar } = aplicarComGuarda(50);
    passar(5_000);
    expect(ordem).toEqual(['aplicar']);
    expect(navegador.atual()).toEqual({ id: 'tela', folhaNivel: 1 });
  });

  it.each([300, 3_000])('saída confirmada do editor antes de o Aplicar assentar (popstate em %i ms): o Aplicar não se perde nem sobra para depois da saída', (atraso) => {
    const { historico, ordem, passar } = aplicarComGuarda(atraso);
    passar(0); // a volta do Aplicar já saiu, o popstate ainda não chegou
    historico.devolverGuardaDoHistorico(() => ordem.push('sair'));
    passar(10_000);
    // Antes: `devolverGuardaDoHistorico` trocava o `aoChegar` e o Aplicar só corria no atraso de 1 s, depois de sair da tela
    // (o `router.setParams` cairia na rota nova), ou nunca (a trava `aplicando` da barra ficava presa).
    expect(ordem).toEqual(['aplicar', 'sair']);
  });

  it('se o Aplicar encadeado lançar erro, a saída confirmada do editor ainda acontece', () => {
    const c = carregar(300);
    c.montar(0, true);
    c.passar(0);
    c.montar(1, true);
    c.passar(0);
    const ordem: string[] = [];
    c.montar(0, true);
    c.historico.depoisDeFecharAsFolhas(() => { throw new Error('aplicar quebrou'); });
    c.passar(0);
    c.historico.devolverGuardaDoHistorico(() => ordem.push('sair'));
    try { c.passar(10_000); } catch { /* o erro do Aplicar sobe; a saída já correu */ }
    expect(ordem).toEqual(['sair']);
  });
});

describe('portalDaFolhaDoTopo no celular', () => {
  it('devolve o portal da Folha aberta por último e some quando ela fecha', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'ios');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const historico = require('./historicoDasFolhas') as typeof import('./historicoDasFolhas');
    function FolhaFalsa({ nome }: { nome: string }) {
      historico.useFolhaNoHistorico(() => undefined, { nome, elemento: null });
      return null;
    }
    const folhas = (nomes: string[]) => React.createElement(React.Fragment, null, nomes.map((n) => React.createElement(FolhaFalsa, { key: n, nome: n })));
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(folhas(['a', 'b'])); });
    expect(historico.portalDaFolhaDoTopo()?.nome).toBe('b');
    Renderer.act(() => { raiz.update(folhas(['a'])); });
    expect(historico.portalDaFolhaDoTopo()?.nome).toBe('a');
    Renderer.act(() => { raiz.update(folhas([])); });
    expect(historico.portalDaFolhaDoTopo()).toBeUndefined();
  });

  it('no Android, a Folha que está fechando fica de fora: vale a de baixo, ou a raiz', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'android');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const historico = require('./historicoDasFolhas') as typeof import('./historicoDasFolhas');
    function FolhaFalsa({ nome }: { nome: string }) {
      historico.useFolhaNoHistorico(() => undefined, { nome, elemento: null });
      return null;
    }
    const folhas = (nomes: string[]) => React.createElement(React.Fragment, null, nomes.map((n) => React.createElement(FolhaFalsa, { key: n, nome: n })));
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(folhas(['pasta', 'novo-treino'])); });
    expect(historico.portalDaFolhaDoTopo()?.nome).toBe('novo-treino');
    historico.marcarFolhaDoTopoFechando();
    expect(historico.portalDaFolhaDoTopo()?.nome).toBe('pasta');
    Renderer.act(() => { raiz.update(folhas(['pasta'])); });
    expect(historico.portalDaFolhaDoTopo()?.nome).toBe('pasta');
    historico.marcarFolhaDoTopoFechando();
    expect(historico.portalDaFolhaDoTopo()).toBeUndefined();
    Renderer.act(() => { raiz.unmount(); });
  });

  it('a confirmação fora da Folha vai para o portal da do topo, e o voltar do Android fecha só a confirmação', () => {
    jest.useFakeTimers();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.replaceProperty((require('react-native') as typeof import('react-native')).Platform, 'OS', 'android');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const historico = require('./historicoDasFolhas') as typeof import('./historicoDasFolhas');
    const PORTAL = { nome: 'fotos', elemento: null };
    const cancelar = jest.fn();
    const portais: (string | undefined)[] = [];
    function FolhaFalsa() { historico.useFolhaNoHistorico(() => undefined, PORTAL); return null; }
    function Pergunta({ visivel }: { visivel: boolean }) {
      const portal = historico.usePortalDaFolhaDoTopo(visivel);
      historico.useConfirmacaoPorCima(visivel, portal?.nome, cancelar);
      portais.push(portal?.nome);
      return null;
    }
    const tela = (folha: boolean, visivel: boolean) => React.createElement(React.Fragment, null, folha ? React.createElement(FolhaFalsa) : null, React.createElement(Pergunta, { visivel }));
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => { raiz = Renderer.create(tela(true, false)); });
    expect(portais.at(-1)).toBeUndefined();
    expect(historico.cancelarConfirmacaoDoTopo()).toBe(false);

    // O X marca a Folha como fechando, mas ela pergunta e continua aberta: no instante seguinte volta a ser a do topo.
    Renderer.act(() => { historico.marcarFolhaDoTopoFechando(); raiz.update(tela(true, true)); });
    Renderer.act(() => { jest.runAllTimers(); });
    expect(portais.at(-1)).toBe('fotos');
    expect(historico.cancelarConfirmacaoDoTopo()).toBe(true);
    expect(cancelar).toHaveBeenCalledTimes(1);

    // A Folha fechou com a pergunta aberta: ela passa para a raiz e o voltar deixa de ser dela.
    Renderer.act(() => { raiz.update(tela(false, true)); });
    expect(portais.at(-1)).toBeUndefined();
    expect(historico.cancelarConfirmacaoDoTopo()).toBe(false);
    Renderer.act(() => { raiz.unmount(); });
    jest.useRealTimers();
  });
});
