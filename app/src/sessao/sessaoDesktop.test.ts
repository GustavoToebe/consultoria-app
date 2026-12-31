import type * as ClienteModulo from '../api/cliente';
import type * as ArmazenamentoWebModulo from './armazenamentoSeguro.web';

type Cliente = typeof ClienteModulo;
type ArmazenamentoWeb = typeof ArmazenamentoWebModulo;

interface TauriMock {
  invoke: jest.Mock;
  transformCallback: jest.Mock;
  unregisterCallback: jest.Mock;
  emitirEvento: (evento: string, payload: unknown) => void;
}

function criarTauriMock(): TauriMock {
  const callbacks = new Map<number, (bruto: unknown) => void>();
  const eventoPorHandler = new Map<string, number[]>();
  let proximoId = 1;

  const transformCallback = jest.fn((cb: (bruto: unknown) => void) => {
    const id = proximoId++;
    callbacks.set(id, cb);
    return id;
  });

  const unregisterCallback = jest.fn((id: number) => {
    callbacks.delete(id);
  });

  const invoke = jest.fn((comando: string, args?: Record<string, unknown>) => {
    if (comando === 'plugin:event|listen') {
      const nome = String(args?.event ?? '');
      const handler = Number(args?.handler ?? 0);
      const lista = eventoPorHandler.get(nome) ?? [];
      lista.push(handler);
      eventoPorHandler.set(nome, lista);
      return Promise.resolve(handler);
    }
    if (comando === 'plugin:event|unlisten') {
      return Promise.resolve(undefined);
    }
    return Promise.resolve(undefined);
  });

  return {
    invoke,
    transformCallback,
    unregisterCallback,
    emitirEvento: (evento: string, payload: unknown) => {
      const handlers = eventoPorHandler.get(evento) ?? [];
      for (const id of handlers) {
        callbacks.get(id)?.({ event: evento, id, payload });
      }
    },
  };
}

function carregarClienteComPlataforma(os: 'web' | 'android'): Cliente {
  let cliente!: Cliente;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Platform } = require('react-native') as typeof import('react-native');
    jest.replaceProperty(Platform, 'OS', os);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cliente = require('../api/cliente') as Cliente;
  });
  return cliente;
}

function carregarArmazenamentoWeb(): ArmazenamentoWeb {
  let modulo!: ArmazenamentoWeb;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('./armazenamentoSeguro.web') as ArmazenamentoWeb;
  });
  return modulo;
}

describe('sessão desktop (Tauri 2) vs web pura', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const windowOriginal = globalObj.window;
  const fetchOriginal = global.fetch;

  afterEach(() => {
    globalObj.window = windowOriginal;
    global.fetch = fetchOriginal;
    jest.restoreAllMocks();
  });

  it('na web pura (sem __TAURI_INTERNALS__), preserva fetch com cookies e no-ops de armazenamentoSeguro.web', async () => {
    globalObj.window = { location: { origin: 'https://overtraining.app', port: '', hostname: 'overtraining.app', protocol: 'https:' } };
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    global.fetch = fetchMock as unknown as typeof fetch;

    const cliente = carregarClienteComPlataforma('web');
    const armazenamento = carregarArmazenamentoWeb();

    await expect(armazenamento.temSessaoSalva()).resolves.toBe(false);
    await expect(armazenamento.lerRefresh()).resolves.toBeNull();
    await expect(armazenamento.limparRefresh()).resolves.toBeUndefined();

    const resposta = await cliente.requisicao<{ ok: boolean }>('/eu');
    expect(resposta).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
    expect((init.headers as Record<string, string>)['X-Treinos-Cliente']).toBe('web');
  });

  it('no desktop, roteia requisições pelo comando Rust sessao_requisicao_api sem chamar fetch nem XSRF', async () => {
    const tauri = criarTauriMock();
    tauri.invoke.mockImplementation((comando: string, args?: Record<string, unknown>) => {
      if (comando === 'plugin:event|listen') {
        return Promise.resolve(1);
      }
      if (comando === 'sessao_requisicao_api') {
        return Promise.resolve({
          status: 200,
          ok: true,
          contentType: 'application/json',
          corpoJson: { nome: 'Treinador Desktop' },
          sessaoEncerrada: false,
          trocaDeUsuario: false,
        });
      }
      return Promise.resolve(args);
    });
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const cliente = carregarClienteComPlataforma('web');
    const resultado = await cliente.requisicao<{ nome: string }>('/eu');

    expect(resultado).toEqual({ nome: 'Treinador Desktop' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(tauri.invoke).toHaveBeenCalledWith(
      'sessao_requisicao_api',
      expect.objectContaining({
        entrada: expect.objectContaining({
          caminho: '/eu',
          metodo: 'GET',
        }),
      }),
    );

    cliente.desconectarOuvinteSessaoDesktop();
  });

  it('no desktop, preserva tratamentos de erro 403 ACESSO_PAUSADO, 403 CONTRATO_PENDENTE, 503 e erro de rede', async () => {
    const tauri = criarTauriMock();
    const respostas = [
      {
        status: 403,
        ok: false,
        contentType: 'application/json',
        corpoJson: { status: 403, codigo: 'ACESSO_PAUSADO_POR_ATRASO', message: 'Acesso pausado.' },
        sessaoEncerrada: false,
        trocaDeUsuario: false,
      },
      {
        status: 403,
        ok: false,
        contentType: 'application/json',
        corpoJson: { status: 403, codigo: 'CONTRATO_PENDENTE', message: 'Contrato pendente.' },
        sessaoEncerrada: false,
        trocaDeUsuario: false,
      },
      {
        status: 503,
        ok: false,
        contentType: 'application/json',
        corpoJson: { status: 503, codigo: 'CICLO_INDISPONIVEL_NO_APP', message: 'Desligado.' },
        sessaoEncerrada: false,
        trocaDeUsuario: false,
      },
      {
        status: 0,
        ok: false,
        sessaoEncerrada: false,
        trocaDeUsuario: false,
        erroRedeCodigo: 'SEM_CONEXAO',
        erroRedeMensagem: 'Sem conexão com o servidor.',
      },
    ];
    let indice = 0;
    tauri.invoke.mockImplementation((comando: string) => {
      if (comando === 'plugin:event|listen') return Promise.resolve(1);
      if (comando === 'sessao_requisicao_api') return Promise.resolve(respostas[indice++]);
      return Promise.resolve(undefined);
    });
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const cliente = carregarClienteComPlataforma('web');
    const pausado = jest.fn();
    const contrato = jest.fn();
    const ciclo = jest.fn();
    cliente.aoAcessoPausado(pausado);
    cliente.aoContratoPendente(contrato);
    cliente.aoCicloDesligado(ciclo);

    await expect(cliente.requisicao('/aluno/painel')).rejects.toMatchObject({
      status: 403,
      codigo: 'ACESSO_PAUSADO_POR_ATRASO',
    });
    expect(pausado).toHaveBeenCalledTimes(1);

    await expect(cliente.requisicao('/aluno/painel')).rejects.toMatchObject({
      status: 403,
      codigo: 'CONTRATO_PENDENTE',
    });
    expect(contrato).toHaveBeenCalledTimes(1);

    await expect(cliente.requisicao('/aluno/ciclo')).rejects.toMatchObject({
      status: 503,
      codigo: 'CICLO_INDISPONIVEL_NO_APP',
    });
    expect(ciclo).toHaveBeenCalledTimes(1);

    await expect(cliente.requisicao('/eu')).rejects.toMatchObject({
      status: 0,
      semConexao: true,
      codigo: 'SEM_CONEXAO',
    });

    cliente.desconectarOuvinteSessaoDesktop();
  });

  it('no desktop, sair() e /auth/logout acionam sessao_encerrar no Rust e limpam o cofre', async () => {
    const tauri = criarTauriMock();
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const cliente = carregarClienteComPlataforma('web');
    await cliente.sair('sair');

    expect(tauri.invoke).toHaveBeenCalledWith('sessao_encerrar', {
      entrada: { motivo: 'sair', revogarRemoto: true },
    });

    tauri.invoke.mockClear();
    await cliente.requisicao<void>('/auth/logout', { metodo: 'POST', semRenovar: true });
    expect(tauri.invoke).toHaveBeenCalledWith('sessao_encerrar', {
      entrada: { motivo: 'sair', revogarRemoto: true },
    });

    cliente.desconectarOuvinteSessaoDesktop();
  });

  it('propaga evento desktop://sessao-alterada (revogação/logout de outra janela) para aoEncerrar', async () => {
    const tauri = criarTauriMock();
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const cliente = carregarClienteComPlataforma('web');
    const encerrada = jest.fn();
    cliente.aoEncerrar(encerrada);

    // Aguarda registro assíncrono do ouvinte `plugin:event|listen`.
    await Promise.resolve();
    await Promise.resolve();

    // Renovação não encerra sessão.
    tauri.emitirEvento('desktop://sessao-alterada', { tipo: 'renovada' });
    expect(encerrada).not.toHaveBeenCalled();

    // Revogação/encerramento de outra janela derruba imediatamente esta janela.
    tauri.emitirEvento('desktop://sessao-alterada', {
      tipo: 'encerrada',
      motivo: 'sessao_revogada',
    });
    expect(encerrada).toHaveBeenCalledTimes(1);

    // Troca de usuário marca recusaPorTrocaDeUsuario.
    tauri.emitirEvento('desktop://sessao-alterada', {
      tipo: 'encerrada',
      motivo: 'troca_de_usuario',
    });
    expect(encerrada).toHaveBeenCalledTimes(2);
    expect(cliente.recusadaPorTrocaDeUsuario()).toBe(true);
    expect(cliente.recusadaPorTrocaDeUsuario()).toBe(false);

    cliente.desconectarOuvinteSessaoDesktop();
  });

  it('armazenamentoSeguro.web no desktop consulta sessao_estado, retorna marcador seguro e delega limpeza ao Rust', async () => {
    const tauri = criarTauriMock();
    tauri.invoke.mockImplementation((comando: string) => {
      if (comando === 'sessao_estado') {
        return Promise.resolve({
          autenticado: false,
          ambiente: 'dev',
          usuarioId: 'treinador-1',
          consultoriaId: 'consultoria-1',
          temRefreshNoCofre: true,
        });
      }
      return Promise.resolve(undefined);
    });
    globalObj.window = {
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const armazenamento = carregarArmazenamentoWeb();

    await expect(armazenamento.temSessaoSalva()).resolves.toBe(true);
    await expect(armazenamento.lerRefresh()).resolves.toBe(armazenamento.MARCADOR_REFRESH_DESKTOP);

    await armazenamento.limparRefresh();
    expect(tauri.invoke).toHaveBeenCalledWith('sessao_encerrar', {
      entrada: { motivo: 'limpeza_local', revogarRemoto: false },
    });
  });

  it('renovarSessao no desktop delega para sessao_renovar no Rust', async () => {
    const tauri = criarTauriMock();
    tauri.invoke.mockImplementation((comando: string) => {
      if (comando === 'plugin:event|listen') return Promise.resolve(1);
      if (comando === 'sessao_renovar') {
        return Promise.resolve({
          situacao: 'renovada',
          sessao: {
            accessToken: '',
            expiresIn: 900,
            usuario: { id: 'treinador-1', nome: 'Treinador', email: 't@teste.com', papel: 'TREINADOR' },
            marca: { id: 'c-1', nome: 'Marca' },
          },
        });
      }
      return Promise.resolve(undefined);
    });
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const cliente = carregarClienteComPlataforma('web');
    const sessao = await cliente.renovarSessao();

    expect(sessao?.usuario.id).toBe('treinador-1');
    expect(sessao?.refreshToken).toBeUndefined();
    expect(tauri.invoke).toHaveBeenCalledWith('sessao_renovar', { usuarioEsperado: null });

    cliente.desconectarOuvinteSessaoDesktop();
  });

  it('diz quando o fim é definitivo: acesso retirado (resposta ou evento) e "Sair" em outra janela', async () => {
    const tauri = criarTauriMock();
    // Delega ao mock original: é ele que registra o ouvinte do evento.
    const original = tauri.invoke.getMockImplementation()!;
    tauri.invoke.mockImplementation((comando: string, args?: Record<string, unknown>) =>
      comando === 'sessao_renovar'
        ? Promise.resolve({ situacao: 'encerrada', acessoRetirado: true })
        : original(comando, args),
    );
    globalObj.window = {
      location: { origin: 'tauri://localhost', port: '', hostname: 'localhost', protocol: 'tauri:' },
      __TAURI_INTERNALS__: {
        invoke: tauri.invoke,
        transformCallback: tauri.transformCallback,
        unregisterCallback: tauri.unregisterCallback,
      },
    };

    const cliente = carregarClienteComPlataforma('web');
    const encerrada = jest.fn();
    cliente.aoEncerrar(encerrada);
    await Promise.resolve();
    await Promise.resolve();
    const novaSessao = () =>
      cliente.guardarSessao({ accessToken: '', usuario: { id: 'u-1' } } as Parameters<typeof cliente.guardarSessao>[0]);

    tauri.emitirEvento('desktop://sessao-alterada', { tipo: 'encerrada', motivo: 'sessao_revogada' });
    expect(cliente.fimDefinitivoDaSessao()).toBeNull();
    await expect(cliente.renovarSessao()).resolves.toBeNull();
    expect(cliente.fimDefinitivoDaSessao()).toBe('retirado');

    await novaSessao();
    expect(cliente.fimDefinitivoDaSessao()).toBeNull();
    tauri.emitirEvento('desktop://sessao-alterada', { tipo: 'encerrada', motivo: 'sair' });
    expect(cliente.fimDefinitivoDaSessao()).toBe('saiu');

    await novaSessao();
    tauri.emitirEvento('desktop://sessao-alterada', { tipo: 'encerrada', motivo: 'acesso_retirado' });
    expect(cliente.fimDefinitivoDaSessao()).toBe('retirado');
    expect(encerrada).toHaveBeenCalledTimes(3);

    cliente.desconectarOuvinteSessaoDesktop();
  });
});
