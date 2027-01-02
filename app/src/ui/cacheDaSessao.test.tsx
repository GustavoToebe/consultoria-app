/* eslint-disable @typescript-eslint/no-require-imports */
import {
  buscarDaSessao, buscarNaRede, donoDaSessao, envelhecerDaSessao, gravarNaSessao, idadeNaSessao, lerDaSessao, limparCacheDaSessao, preCarregar, useCarregarDaSessao,
} from './cacheDaSessao';

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

/** O aviso aos ouvintes sai numa tarefa à parte (`setTimeout 0`): espera ela passar. */
const proximaTarefa = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => limparCacheDaSessao());

describe('cache da sessão', () => {
  it('validade 0 vai à rede mesmo com o dado guardado e guarda a resposta nova', async () => {
    gravarNaSessao('lista', ['antiga']);
    const buscar = jest.fn().mockResolvedValue(['nova']);
    await expect(buscarDaSessao('lista', buscar, 0)).resolves.toEqual(['nova']);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(lerDaSessao('lista')).toEqual(['nova']);
  });

  it('dentro da validade devolve o guardado sem ir à rede; preCarregar também não busca', async () => {
    gravarNaSessao('lista', ['guardada']);
    const buscar = jest.fn().mockResolvedValue(['nova']);
    await expect(buscarDaSessao('lista', buscar, 60_000)).resolves.toEqual(['guardada']);
    preCarregar('lista', buscar, 60_000);
    expect(buscar).not.toHaveBeenCalled();
  });

  it('dois pedidos da mesma chave em voo viram um só', async () => {
    const buscar = jest.fn().mockResolvedValue(1);
    await Promise.all([buscarNaRede('c', buscar), buscarNaRede('c', buscar)]);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it('a resposta que estava em voo quando a conta saiu não volta para o cache', async () => {
    let responder!: (v: string[]) => void;
    const pedido = buscarNaRede('alunos', () => new Promise<string[]>((r) => { responder = r; }));
    limparCacheDaSessao();
    responder(['de outra conta']);
    await pedido;
    expect(lerDaSessao('alunos')).toBeUndefined();
  });

  it('outra conta (entrar como) começa do zero; a mesma conta mantém', () => {
    donoDaSessao('u1');
    gravarNaSessao('contadoresDoMenu:u1', { atualizacoesParaRevisar: 3, inscricoesNovas: 1 });
    donoDaSessao('u1');
    expect(lerDaSessao('contadoresDoMenu:u1')).toBeDefined();
    donoDaSessao('u2');
    expect(lerDaSessao('contadoresDoMenu:u1')).toBeUndefined();
  });
});

describe('envelhecerDaSessao (chegar de novo à ficha)', () => {
  it('vence só as chaves do filtro guardadas há mais que o limite e mantém o valor', () => {
    gravarNaSessao('peso:a1', ['velho'], Date.now() - 10_000);
    gravarNaSessao('peso:a2', ['outro aluno'], Date.now() - 10_000);
    gravarNaSessao('cuidados:a1', ['de agora']);
    envelhecerDaSessao((c) => c.includes('a1'), 3_000);
    expect(idadeNaSessao('peso:a1')).toBeGreaterThan(60_000);
    expect(lerDaSessao('peso:a1')).toEqual(['velho']);
    expect(idadeNaSessao('peso:a2')).toBeLessThan(60_000);
    expect(idadeNaSessao('cuidados:a1')).toBeLessThan(3_000);
  });
});

describe('useCarregarDaSessao (voltar à lista)', () => {
  // Desmonta antes da limpeza do próximo caso: o aviso dela (numa tarefa à parte) não chega a uma lista esquecida montada.
  const montadas: import('react-test-renderer').ReactTestRenderer[] = [];
  afterEach(() => Renderer.act(() => { montadas.splice(0).forEach((m) => m.unmount()); }));
  type Lido = { dados: string[] | undefined; carregando: boolean };
  function Lista({ buscar, aoLer }: { buscar: () => Promise<string[]>; aoLer: (l: Lido) => void }) {
    const { dados, carregando } = useCarregarDaSessao('lista', buscar, { validade: 0 });
    aoLer({ dados, carregando });
    return null;
  }

  it('com cache mostra o de antes na hora, sem "carregando", e troca pelo revalidado', async () => {
    gravarNaSessao('lista', ['antiga']);
    const lidos: Lido[] = [];
    const buscar = jest.fn().mockResolvedValue(['nova']);
    await Renderer.act(async () => {
      montadas.push(Renderer.create(<Lista buscar={buscar} aoLer={(l) => lidos.push(l)} />));
      await proximaTarefa();
    });
    expect(lidos[0]).toEqual({ dados: ['antiga'], carregando: false });
    expect(lidos.every((l) => !l.carregando)).toBe(true);
    expect(lidos.at(-1)?.dados).toEqual(['nova']);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it('sem cache começa carregando (o esqueleto da primeira vez)', async () => {
    const lidos: Lido[] = [];
    await Renderer.act(async () => {
      montadas.push(Renderer.create(<Lista buscar={() => Promise.resolve(['nova'])} aoLer={(l) => lidos.push(l)} />));
      await proximaTarefa();
    });
    expect(lidos[0]).toEqual({ dados: undefined, carregando: true });
    expect(lidos.at(-1)).toEqual({ dados: ['nova'], carregando: false });
  });

  it('recarregar vai à rede mesmo dentro da validade (depois de salvar) e grava o novo', async () => {
    gravarNaSessao('dentro', ['guardada']);
    const buscar = jest.fn().mockResolvedValue(['do servidor']);
    let recarregar = () => undefined as void;
    let dados: string[] | undefined;
    function Cartao() {
      const c = useCarregarDaSessao<string[]>('dentro', buscar, { validade: 60_000 });
      recarregar = c.recarregar;
      dados = c.dados;
      return null;
    }
    await Renderer.act(async () => { montadas.push(Renderer.create(<Cartao />)); await proximaTarefa(); });
    expect(buscar).not.toHaveBeenCalled();
    expect(dados).toEqual(['guardada']);
    await Renderer.act(async () => { recarregar(); await proximaTarefa(); });
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(dados).toEqual(['do servidor']);
    expect(lerDaSessao('dentro')).toEqual(['do servidor']);
  });

  it('usar: false é o useCarregar puro (o cartão no app do aluno): nem lê nem grava o cache', async () => {
    gravarNaSessao('aluno', ['de outra conta']);
    let dados: string[] | undefined;
    function Cartao() {
      dados = useCarregarDaSessao<string[]>('aluno', () => Promise.resolve(['minha']), { usar: false }).dados;
      return null;
    }
    await Renderer.act(async () => { montadas.push(Renderer.create(<Cartao />)); await proximaTarefa(); });
    expect(dados).toEqual(['minha']);
    expect(lerDaSessao('aluno')).toEqual(['de outra conta']);
  });
});
