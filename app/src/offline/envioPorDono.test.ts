/**
 * Cada envio da fila é de uma pessoa: com o `Sincronizador`, o repositório e o cliente HTTP de verdade (só o `fetch` é
 * simulado), a troca de login no meio de um envio não leva o que é de um com a sessão do outro, e nada se perde.
 */
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockLerRefresh = jest.fn<Promise<string | null>, []>();
jest.mock('../sessao/armazenamentoSeguro', () => ({
  lerRefresh: () => mockLerRefresh(),
  salvarRefresh: jest.fn(() => Promise.resolve()),
  apagarRefresh: jest.fn(() => Promise.resolve()),
}));

const API = 'http://api.teste/api';

interface Pedido { caminho: string; token: string | undefined; dono: string | undefined; corpo: string; responder: (status: number, corpo: unknown) => void }

function carregar() {
  let cliente!: typeof import('../api/cliente');
  let envios!: typeof import('./enviosDoAluno');
  let repos!: typeof import('./repositorioLocal');
  let memoria!: typeof import('./armazenamento');
  jest.isolateModules(() => {
    /* eslint-disable @typescript-eslint/no-require-imports */
    cliente = require('../api/cliente');
    envios = require('./enviosDoAluno');
    repos = require('./repositorioLocal');
    memoria = require('./armazenamento');
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
  return { cliente, envios, repos, memoria };
}

const sessaoDe = (id: string) => ({ accessToken: `token-${id}`, refreshToken: `refresh-${id}`, usuario: { id } }) as never;

/** Resposta que aceita tudo o que veio no corpo. */
const aceita = (corpo: string) => ({
  resultados: ((JSON.parse(corpo || '{}') as { registros?: { id: string }[] }).registros ?? []).map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })),
});

describe('envio por dono', () => {
  let pedidos: Pedido[];
  /** Pedido cujo caminho está aqui fica no ar até o teste responder; os outros são aceitos na hora. */
  let segurar: Set<string>;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockReset().mockResolvedValue(null);
    pedidos = [];
    segurar = new Set();
    global.fetch = jest.fn((url: string, init: RequestInit) => {
      const caminho = String(url).replace(API, '');
      const headers = init.headers as Record<string, string>;
      return new Promise<Response>((resolve) => {
        const responder = (status: number, corpo: unknown) =>
          resolve(new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } }));
        const pedido = { caminho, token: headers.Authorization, dono: headers['X-Dono-Do-Envio'], corpo: String(init.body ?? ''), responder };
        pedidos.push(pedido);
        if (!segurar.has(caminho)) responder(200, caminho.startsWith('/auth/') ? {} : aceita(pedido.corpo));
      });
    }) as unknown as typeof fetch;
  });

  let n = 0;
  async function preparar() {
    const m = carregar();
    const kv = m.memoria.emMemoria();
    const repositorio = () => new m.repos.RepositorioChaveValor(kv, 'aluno-a', () => `id-${++n}`);
    const daA = repositorio();
    await m.cliente.guardarSessao(sessaoDe('aluno-a'));
    await daA.registrar({
      planoVersaoId: 'v1', sessaoUid: 's1', exercicioUid: 'e1', serieUid: 'serie', exercicioId: 'x1', trabalho: false,
      data: '2026-12-30', carga: 20, repeticoes: 8, concluida: true, observacao: null, etapas: null, referenciaCarga: null, referenciaOrigem: null,
    });
    await daA.registrarAgua({ data: '2026-12-30', aguaMl: 500, registros: [] });
    const sincronizador = m.envios.criarSincronizador(daA, 'aluno-a', { ligada: () => false });
    return { ...m, kv, daA, repositorio, sincronizador };
  }

  const ate = async (condicao: () => boolean) => {
    for (let i = 0; i < 200 && !condicao(); i++) await new Promise((r) => setTimeout(r, 1));
    expect(condicao()).toBe(true);
  };

  /** Sai o aluno A e entra outra pessoa, como o `SessaoProvider` faz. */
  async function trocarPara(cliente: typeof import('../api/cliente'), id: string) {
    await cliente.limparSessaoLocal();
    cliente.definirUsuarioDaSessao(null);
    await cliente.guardarSessao(sessaoDe(id));
  }

  it.each(['aluno-b', 'treinador'])('envio lento, sai um aluno e entra %s: nada do aluno sai com o outro login', async (outro) => {
    const { cliente, daA, sincronizador } = await preparar();
    segurar.add('/aluno/execucoes/lote');
    const ciclo = sincronizador.sincronizar();
    await ate(() => pedidos.length === 1);

    await trocarPara(cliente, outro);
    pedidos[0]!.responder(200, aceita(pedidos[0]!.corpo));

    await expect(ciclo).resolves.toEqual({ tipo: 'semConexao' });
    expect(pedidos.map((p) => p.token)).toEqual(['Bearer token-aluno-a']);
    // A resposta que chegou depois da troca não é gravada: continua na fila do dono.
    expect((await daA.pendentes(10)).map((r) => r.situacao)).toEqual(['LOCAL']);
    expect((await daA.pendentesAgua(10)).map((r) => r.situacao)).toEqual(['LOCAL']);
  });

  it('"Sair" com o envio no ar: a fila fica guardada e sai quando o dono volta', async () => {
    const { cliente, daA, repositorio, envios, sincronizador, repos, kv } = await preparar();
    segurar.add('/aluno/execucoes/lote');
    const ciclo = sincronizador.sincronizar();
    await ate(() => pedidos.length === 1);

    // O que o "Sair" faz com a fila (`limparDadosDoAluno`), e então entra outra pessoa.
    await daA.reterSoAFila();
    await trocarPara(cliente, 'aluno-b');
    pedidos[0]!.responder(200, aceita(pedidos[0]!.corpo));
    await ciclo;
    expect(pedidos).toHaveLength(1);
    // B, no mesmo aparelho, não vê nem envia nada de A.
    const daB = new repos.RepositorioChaveValor(kv, 'aluno-b', () => 'id-b');
    expect([await daB.listar(), await daB.pendentes(10), await daB.pendentesAgua(10)]).toEqual([[], [], []]);
    await expect(envios.criarSincronizador(daB, 'aluno-b', { ligada: () => false }).sincronizar()).resolves.toEqual({ tipo: 'ok', enviados: 0 });
    expect(pedidos).toHaveLength(1);

    segurar.clear();
    await trocarPara(cliente, 'aluno-a');
    const deVolta = repositorio();
    await expect(envios.criarSincronizador(deVolta, 'aluno-a', { ligada: () => false }).sincronizar()).resolves.toEqual({ tipo: 'ok', enviados: 2 });
    expect(pedidos.slice(1).map((p) => [p.token, p.dono])).toEqual([['Bearer token-aluno-a', 'aluno-a'], ['Bearer token-aluno-a', 'aluno-a']]);
    expect(await deVolta.pendentes(10)).toEqual([]);
    // Uma vez só: o ciclo seguinte não reenvia.
    await expect(envios.criarSincronizador(deVolta, 'aluno-a', { ligada: () => false }).sincronizar()).resolves.toEqual({ tipo: 'ok', enviados: 0 });
    expect(pedidos).toHaveLength(3);
  });

  it('quando o dono entra de novo, o que ficou sai com o login dele', async () => {
    const { cliente, daA, sincronizador } = await preparar();
    await trocarPara(cliente, 'aluno-b');
    await expect(sincronizador.sincronizar()).resolves.toEqual({ tipo: 'semConexao' });
    expect(pedidos).toHaveLength(0);

    await trocarPara(cliente, 'aluno-a');
    await expect(sincronizador.sincronizar()).resolves.toEqual({ tipo: 'ok', enviados: 2 });
    expect(pedidos.map((p) => [p.caminho, p.token, p.dono])).toEqual([
      ['/aluno/execucoes/lote', 'Bearer token-aluno-a', 'aluno-a'],
      ['/aluno/agua', 'Bearer token-aluno-a', 'aluno-a'],
    ]);
    expect(await daA.pendentes(10)).toEqual([]);
  });

  it('aberto sem internet (só o perfil salvo): envia quando a sessão é do dono e nunca com a de outro', async () => {
    const { cliente, sincronizador, daA } = await preparar();
    await cliente.limparSessaoLocal();
    cliente.definirUsuarioDaSessao('aluno-a');
    // O cookie ou o refresh guardado agora é de outra pessoa.
    mockLerRefresh.mockResolvedValue('refresh-de-outro');
    segurar.add('/aluno/execucoes/lote').add('/auth/refresh');
    const ciclo = sincronizador.sincronizar();
    await ate(() => pedidos.length === 1);
    pedidos[0]!.responder(401, { status: 401, message: 'Sessão expirada.', codigo: 'TOKEN_EXPIRADO', fieldErrors: null });
    await ate(() => pedidos.length === 2);
    pedidos[1]!.responder(200, sessaoDe('aluno-b'));

    await ciclo;
    expect(pedidos.map((p) => p.caminho)).toEqual(['/aluno/execucoes/lote', '/auth/refresh']);
    expect((await daA.pendentes(10)).map((r) => r.situacao)).toEqual(['LOCAL']);
  });

  it('recusa do servidor por dono diferente não apaga nem marca o item', async () => {
    const { daA, sincronizador } = await preparar();
    segurar.add('/aluno/execucoes/lote');
    const ciclo = sincronizador.sincronizar();
    await ate(() => pedidos.length === 1);
    pedidos[0]!.responder(409, { status: 409, message: 'Este envio é de outra conta.', codigo: 'ENVIO_DE_OUTRA_CONTA', fieldErrors: null });

    await expect(ciclo).resolves.toEqual({ tipo: 'semConexao' });
    expect((await daA.pendentes(10)).map((r) => r.situacao)).toEqual(['LOCAL']);
  });

  const expirado = { status: 401, message: 'Sessão expirada.', codigo: 'TOKEN_EXPIRADO', fieldErrors: null };

  it('pedido comum no ar: o 401 que chega depois da troca não renova, não reenvia e não encerra a sessão nova', async () => {
    const { cliente } = await preparar();
    const encerrada = jest.fn();
    cliente.aoEncerrar(encerrada);
    mockLerRefresh.mockResolvedValue('refresh-aluno-b');
    segurar.add('/aluno/foto-perfil');
    const pedido = cliente.requisicao('/aluno/foto-perfil', { metodo: 'PUT', corpo: { marca: 'de-a' } });
    const falha = expect(pedido).rejects.toMatchObject({ status: 0 });
    await ate(() => pedidos.length === 1);

    await trocarPara(cliente, 'aluno-b');
    pedidos[0]!.responder(401, expirado);

    await falha;
    expect(pedidos).toHaveLength(1);
    expect(encerrada).not.toHaveBeenCalled();
  });

  it.each([['com o usuário definido', false], ['app abrindo, sem usuário definido', true]])(
    'o mesmo usuário (%s): o 401 renova e reenvia com o token novo',
    async (_nome, abrindo) => {
      const { cliente } = await preparar();
      if (abrindo) {
        await cliente.limparSessaoLocal();
        cliente.definirUsuarioDaSessao(null);
      }
      mockLerRefresh.mockResolvedValue('refresh-aluno-a');
      segurar.add('/aluno/painel').add('/auth/refresh');
      const pedido = cliente.requisicao('/aluno/painel');
      await ate(() => pedidos.length === 1);
      pedidos[0]!.responder(401, expirado);
      await ate(() => pedidos.length === 2);
      pedidos[1]!.responder(200, { accessToken: 'token-novo', refreshToken: 'r', usuario: { id: 'aluno-a' } });
      await ate(() => pedidos.length === 3);
      pedidos[2]!.responder(200, { ok: true });

      await expect(pedido).resolves.toEqual({ ok: true });
      expect(pedidos[2]!.token).toBe('Bearer token-novo');
    },
  );

  it.each([200, 401])('renovação que começou antes de sair (resposta %s) não mexe na sessão de quem entrou depois', async (status) => {
    const { cliente } = await preparar();
    mockLerRefresh.mockResolvedValue('refresh-aluno-a');
    segurar.add('/auth/refresh');
    const renovacao = cliente.renovarSessao();
    const falha = expect(renovacao).rejects.toMatchObject({ status: 0 });
    await ate(() => pedidos.length === 1);

    await trocarPara(cliente, 'aluno-b');
    pedidos[0]!.responder(status, status === 200 ? sessaoDe('aluno-a') : expirado);

    await falha;
    await cliente.requisicao('/aluno/painel');
    expect(pedidos[1]!.token).toBe('Bearer token-aluno-b');
  });
});
