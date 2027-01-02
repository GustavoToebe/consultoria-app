/**
 * Refresh compartilhado do cliente HTTP: vários 401 ao mesmo tempo esperam um refresh só e cada requisição se repete
 * uma vez; refresh recusado encerra a sessão; erro de regra de negócio nunca renova nem repete. `fetch` é simulado e
 * cada teste carrega o módulo de novo (`jest.isolateModules`), porque o token e o refresh em andamento são do módulo.
 */
const mockLerRefresh = jest.fn<Promise<string | null>, []>();
jest.mock('../sessao/armazenamentoSeguro', () => ({
  lerRefresh: () => mockLerRefresh(),
  salvarRefresh: jest.fn(() => Promise.resolve()),
  apagarRefresh: jest.fn(() => Promise.resolve()),
}));

type Cliente = typeof import('./cliente');

const API = 'http://api.teste/api';
const SESSAO_NOVA = { accessToken: 'acesso-novo', refreshToken: 'refresh-novo' };

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
}

const erro401 = (codigo: string) => json(401, { status: 401, message: 'Sessão expirada.', codigo, fieldErrors: null });

function carregarCliente(): Cliente {
  let cliente!: Cliente;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cliente = require('./cliente') as Cliente;
  });
  return cliente;
}

/** Caminhos chamados, na ordem, sem a base da API. */
function chamados(fetchSimulado: jest.Mock): string[] {
  return fetchSimulado.mock.calls.map((c) => String(c[0]).replace(API, ''));
}

describe('cliente HTTP: refresh compartilhado', () => {
  let fetchSimulado: jest.Mock;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('dois 401 ao mesmo tempo fazem um refresh só e cada requisição se repete uma vez', async () => {
    const vistos = new Map<string, number>();
    fetchSimulado.mockImplementation((url: string) => {
      const caminho = String(url).replace(API, '');
      if (caminho === '/auth/refresh') return Promise.resolve(json(200, SESSAO_NOVA));
      const vez = (vistos.get(caminho) ?? 0) + 1;
      vistos.set(caminho, vez);
      return Promise.resolve(vez === 1 ? erro401('TOKEN_EXPIRADO') : json(200, { ok: caminho }));
    });
    const { requisicao, aoEncerrar } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    const [a, b] = await Promise.all([requisicao<{ ok: string }>('/aluno/a'), requisicao<{ ok: string }>('/aluno/b')]);

    expect(a).toEqual({ ok: '/aluno/a' });
    expect(b).toEqual({ ok: '/aluno/b' });
    const caminhos = chamados(fetchSimulado);
    expect(caminhos.filter((c) => c === '/auth/refresh')).toHaveLength(1);
    expect(caminhos.filter((c) => c === '/aluno/a')).toHaveLength(2);
    expect(caminhos.filter((c) => c === '/aluno/b')).toHaveLength(2);
    expect(encerrada).not.toHaveBeenCalled();
  });

  it('a repetição leva o token novo', async () => {
    let primeira = true;
    fetchSimulado.mockImplementation((url: string, init: RequestInit) => {
      if (String(url).endsWith('/auth/refresh')) return Promise.resolve(json(200, SESSAO_NOVA));
      if (primeira) {
        primeira = false;
        return Promise.resolve(erro401('TOKEN_EXPIRADO'));
      }
      return Promise.resolve(json(200, { autorizacao: (init.headers as Record<string, string>).Authorization }));
    });
    const { requisicao } = carregarCliente();

    await expect(requisicao('/aluno/painel')).resolves.toEqual({ autorizacao: 'Bearer acesso-novo' });
  });

  it('refresh recusado encerra a sessão e a requisição falha com 401', async () => {
    fetchSimulado.mockImplementation((url: string) =>
      Promise.resolve(String(url).endsWith('/auth/refresh') ? json(401, { status: 401, message: 'Sessão encerrada.', codigo: 'REFRESH_INVALIDO' }) : erro401('TOKEN_EXPIRADO')));
    const { requisicao, aoEncerrar, ErroApi } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    await expect(requisicao('/aluno/painel')).rejects.toBeInstanceOf(ErroApi);
    expect(encerrada).toHaveBeenCalledTimes(1);
    expect(chamados(fetchSimulado)).toEqual(['/aluno/painel', '/auth/refresh']);
  });

  it('sem conexão no refresh a sessão não é encerrada', async () => {
    fetchSimulado.mockImplementation((url: string) =>
      String(url).endsWith('/auth/refresh') ? Promise.reject(new Error('rede')) : Promise.resolve(erro401('TOKEN_EXPIRADO')));
    const { requisicao, aoEncerrar } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    await expect(requisicao('/aluno/painel')).rejects.toMatchObject({ status: 0, codigo: 'SEM_CONEXAO' });
    expect(encerrada).not.toHaveBeenCalled();
  });

  it('renovação em 429 ou 5xx não encerra a sessão: vira "sem conexão" com a mensagem do servidor', async () => {
    for (const status of [429, 503]) {
      fetchSimulado.mockReset();
      fetchSimulado.mockImplementation((url: string) =>
        String(url).endsWith('/auth/refresh')
          ? Promise.resolve(json(status, { status, message: 'Muitas tentativas.', codigo: 'LIMITE', fieldErrors: null }))
          : Promise.resolve(erro401('TOKEN_EXPIRADO')));
      const { requisicao, renovarSessao, aoEncerrar } = carregarCliente();
      const encerrada = jest.fn();
      aoEncerrar(encerrada);

      await expect(renovarSessao()).rejects.toMatchObject({ status: 0, semConexao: true, message: 'Muitas tentativas.' });
      await expect(requisicao('/aluno/painel')).rejects.toMatchObject({ status: 0 });
      expect(encerrada).not.toHaveBeenCalled();
    }
  });

  it('CONFLITO_EDICAO não renova a sessão nem repete', async () => {
    fetchSimulado.mockResolvedValue(erro401('CONFLITO_EDICAO'));
    const { requisicao, aoEncerrar } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    await expect(requisicao('/planos/treino/1', { metodo: 'PUT', corpo: {} })).rejects.toMatchObject({ codigo: 'CONFLITO_EDICAO' });
    expect(chamados(fetchSimulado)).toEqual(['/planos/treino/1']);
    expect(encerrada).not.toHaveBeenCalled();
  });

  it('403 de regra do plano (mobilidade fora do plano) não renova a sessão, não repete e não a encerra', async () => {
    fetchSimulado.mockResolvedValue(json(403, { status: 403, message: 'Funcionalidade fora do plano.', codigo: 'FUNCIONALIDADE_FORA_DO_PLANO', fieldErrors: null }));
    const { requisicao, aoEncerrar } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    await expect(requisicao('/aluno/mobilidade/registros', { metodo: 'POST', corpo: { registros: [] } })).rejects.toMatchObject({
      status: 403,
      codigo: 'FUNCIONALIDADE_FORA_DO_PLANO',
    });
    expect(chamados(fetchSimulado)).toEqual(['/aluno/mobilidade/registros']);
    expect(encerrada).not.toHaveBeenCalled();
  });

  it('código de verificação errado (401) não renova a sessão nem a encerra', async () => {
    fetchSimulado.mockResolvedValue(erro401('MFA_CODIGO_INVALIDO'));
    const { requisicao, aoEncerrar } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);

    await expect(requisicao('/eu/mfa/ativar', { metodo: 'POST', corpo: {} })).rejects.toMatchObject({ codigo: 'MFA_CODIGO_INVALIDO' });
    expect(chamados(fetchSimulado)).toEqual(['/eu/mfa/ativar']);
    expect(encerrada).not.toHaveBeenCalled();
  });

  it('renovação que devolve outra pessoa (outra conta entrou em outra aba) encerra a sessão sem repetir', async () => {
    fetchSimulado.mockImplementation((url: string) =>
      Promise.resolve(String(url).endsWith('/auth/refresh')
        ? json(200, { ...SESSAO_NOVA, usuario: { id: 'treinador-1' } })
        : erro401('TOKEN_EXPIRADO')));
    const { requisicao, aoEncerrar, definirUsuarioDaSessao, recusadaPorTrocaDeUsuario } = carregarCliente();
    const encerrada = jest.fn();
    aoEncerrar(encerrada);
    definirUsuarioDaSessao('aluno-1');

    await expect(requisicao('/aluno/dieta')).rejects.toMatchObject({ status: 401 });
    expect(encerrada).toHaveBeenCalledTimes(1);
    expect(chamados(fetchSimulado)).toEqual(['/aluno/dieta', '/auth/refresh']);
    expect(recusadaPorTrocaDeUsuario()).toBe(true);
    expect(recusadaPorTrocaDeUsuario()).toBe(false);
  });

  it('renovação da mesma pessoa segue normal', async () => {
    let primeira = true;
    fetchSimulado.mockImplementation((url: string) => {
      if (String(url).endsWith('/auth/refresh')) return Promise.resolve(json(200, { ...SESSAO_NOVA, usuario: { id: 'aluno-1' } }));
      if (primeira) {
        primeira = false;
        return Promise.resolve(erro401('TOKEN_EXPIRADO'));
      }
      return Promise.resolve(json(200, { ok: true }));
    });
    const { requisicao, definirUsuarioDaSessao, recusadaPorTrocaDeUsuario } = carregarCliente();
    definirUsuarioDaSessao('aluno-1');

    await expect(requisicao('/aluno/dieta')).resolves.toEqual({ ok: true });
    expect(recusadaPorTrocaDeUsuario()).toBe(false);
  });

  it('409 de conflito de edição chega sem repetição', async () => {
    fetchSimulado.mockResolvedValue(json(409, { status: 409, message: 'Outra aba alterou.', codigo: 'CONFLITO_EDICAO' }));
    const { requisicao } = carregarCliente();

    await expect(requisicao('/planos/treino/1', { metodo: 'PUT', corpo: {} })).rejects.toMatchObject({ status: 409, codigo: 'CONFLITO_EDICAO' });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  it('429 do login com Retry-After diz os minutos no lugar do "aguarde"', async () => {
    fetchSimulado.mockResolvedValue(new Response(
      JSON.stringify({ status: 429, message: 'Muitas tentativas de acesso. Aguarde e tente novamente.', codigo: 'LOGIN_LIMITADO' }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '300' } },
    ));
    const { requisicao } = carregarCliente();

    await expect(requisicao('/auth/login', { metodo: 'POST', corpo: {}, semRenovar: true }))
      .rejects.toMatchObject({ status: 429, codigo: 'LOGIN_LIMITADO', message: 'Muitas tentativas de acesso. Tente de novo em 5 minutos.' });
  });
});

describe('cliente HTTP: ciclo desligado na plataforma', () => {
  let fetchSimulado: jest.Mock;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('503 CICLO_INDISPONIVEL_NO_APP avisa a sessão e relança o mesmo erro', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'O acompanhamento do ciclo não está disponível.', codigo: 'CICLO_INDISPONIVEL_NO_APP', fieldErrors: null }));
    const { requisicao, aoCicloDesligado, ErroApi } = carregarCliente();
    const desligado = jest.fn();
    aoCicloDesligado(desligado);

    const erro = await requisicao('/aluno/ciclo').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 503, codigo: 'CICLO_INDISPONIVEL_NO_APP' });
    expect(desligado).toHaveBeenCalledTimes(1);
    expect(chamados(fetchSimulado)).toEqual(['/aluno/ciclo']);
  });

  it('vale também para gravação do ciclo', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'CICLO_INDISPONIVEL_NO_APP', fieldErrors: null }));
    const { requisicao, aoCicloDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoCicloDesligado(desligado);

    await expect(requisicao('/aluno/ciclo/registros', { metodo: 'POST', corpo: {} })).rejects.toMatchObject({ status: 503 });
    expect(desligado).toHaveBeenCalledTimes(1);
  });

  it('outros erros não avisam: 409 CICLO_INDISPONIVEL (sexo), 503 de outro código e 500', async () => {
    const { requisicao, aoCicloDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoCicloDesligado(desligado);
    const casos: [number, string][] = [[409, 'CICLO_INDISPONIVEL'], [503, 'FINANCEIRO_INDISPONIVEL'], [500, 'CICLO_INDISPONIVEL_NO_APP']];
    for (const [status, codigo] of casos) {
      fetchSimulado.mockResolvedValue(json(status, { status, message: 'x', codigo, fieldErrors: null }));
      await expect(requisicao('/aluno/ciclo')).rejects.toMatchObject({ status, codigo });
    }
    expect(desligado).not.toHaveBeenCalled();
  });

  it('sem callback registrado (ou removido) o erro só é relançado', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'CICLO_INDISPONIVEL_NO_APP', fieldErrors: null }));
    const { requisicao, aoCicloDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoCicloDesligado(desligado);
    aoCicloDesligado(null);

    await expect(requisicao('/aluno/ciclo')).rejects.toMatchObject({ codigo: 'CICLO_INDISPONIVEL_NO_APP' });
    expect(desligado).not.toHaveBeenCalled();
  });
});

describe('cliente HTTP: "Concluir treino" desligado na plataforma', () => {
  let fetchSimulado: jest.Mock;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('503 RETORNO_INDISPONIVEL no envio das conclusões avisa a sessão e relança o mesmo erro', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'Recurso indisponível.', codigo: 'RETORNO_INDISPONIVEL', fieldErrors: null }));
    const { requisicao, aoRetornoDesligado, aoCicloDesligado, ErroApi } = carregarCliente();
    const desligado = jest.fn();
    const cicloDesligado = jest.fn();
    aoRetornoDesligado(desligado);
    aoCicloDesligado(cicloDesligado);

    const erro = await requisicao('/aluno/sessoes-concluidas', { metodo: 'POST', corpo: { registros: [] } }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 503, codigo: 'RETORNO_INDISPONIVEL' });
    expect(desligado).toHaveBeenCalledTimes(1);
    expect(cicloDesligado).not.toHaveBeenCalled();
    expect(chamados(fetchSimulado)).toEqual(['/aluno/sessoes-concluidas']);
  });

  it('vale para qualquer rota, também a de leitura', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'RETORNO_INDISPONIVEL', fieldErrors: null }));
    const { requisicao, aoRetornoDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoRetornoDesligado(desligado);

    await expect(requisicao('/aluno/sessoes-concluidas?de=2026-10-01&ate=2026-10-31')).rejects.toMatchObject({ status: 503 });
    expect(desligado).toHaveBeenCalledTimes(1);
  });

  it('outros erros não avisam: 503 do ciclo, 503 de outro código, 409 e 500', async () => {
    const { requisicao, aoRetornoDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoRetornoDesligado(desligado);
    const casos: [number, string][] = [[503, 'CICLO_INDISPONIVEL_NO_APP'], [503, 'FINANCEIRO_INDISPONIVEL'], [409, 'RETORNO_INDISPONIVEL'], [500, 'RETORNO_INDISPONIVEL']];
    for (const [status, codigo] of casos) {
      fetchSimulado.mockResolvedValue(json(status, { status, message: 'x', codigo, fieldErrors: null }));
      await expect(requisicao('/aluno/sessoes-concluidas')).rejects.toMatchObject({ status, codigo });
    }
    expect(desligado).not.toHaveBeenCalled();
  });

  it('sem callback registrado (ou removido) o erro só é relançado', async () => {
    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'RETORNO_INDISPONIVEL', fieldErrors: null }));
    const { requisicao, aoRetornoDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoRetornoDesligado(desligado);
    aoRetornoDesligado(null);

    await expect(requisicao('/aluno/sessoes-concluidas')).rejects.toMatchObject({ codigo: 'RETORNO_INDISPONIVEL' });
    expect(desligado).not.toHaveBeenCalled();
  });
});

describe('cliente HTTP: vitrine desligada (503 VITRINE_INDISPONIVEL)', () => {
  let fetchSimulado: jest.Mock;
  beforeEach(() => {
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('avisa a sessão uma vez e relança o mesmo erro; os outros 503 e a loja não avisam', async () => {
    const { requisicao, aoVitrineDesligada } = carregarCliente();
    const desligada = jest.fn();
    aoVitrineDesligada(desligada);

    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'VITRINE_INDISPONIVEL', fieldErrors: null }));
    await expect(requisicao('/aluno/vitrine')).rejects.toMatchObject({ status: 503, codigo: 'VITRINE_INDISPONIVEL' });
    expect(desligada).toHaveBeenCalledTimes(1);

    for (const [status, codigo] of [[503, 'LOJA_INDISPONIVEL'], [503, 'FINANCEIRO_INDISPONIVEL'], [409, 'VITRINE_LIMITE'], [500, 'VITRINE_INDISPONIVEL']] as [number, string][]) {
      fetchSimulado.mockResolvedValue(json(status, { status, message: 'x', codigo, fieldErrors: null }));
      await expect(requisicao('/vitrine/itens')).rejects.toMatchObject({ status, codigo });
    }
    expect(desligada).toHaveBeenCalledTimes(1);
  });
});

describe('cliente HTTP: lista de consultorias desligada (503 MARKETPLACE_INDISPONIVEL)', () => {
  let fetchSimulado: jest.Mock;
  beforeEach(() => {
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('avisa a sessão uma vez e relança o mesmo erro; os outros 503 não avisam', async () => {
    const { requisicao, aoMarketplaceDesligado } = carregarCliente();
    const desligado = jest.fn();
    aoMarketplaceDesligado(desligado);

    fetchSimulado.mockResolvedValue(json(503, { status: 503, message: 'x', codigo: 'MARKETPLACE_INDISPONIVEL', fieldErrors: null }));
    await expect(requisicao('/vitrine/configuracao')).rejects.toMatchObject({ status: 503, codigo: 'MARKETPLACE_INDISPONIVEL' });
    expect(desligado).toHaveBeenCalledTimes(1);

    for (const [status, codigo] of [[503, 'LOJA_INDISPONIVEL'], [503, 'VITRINE_INDISPONIVEL'], [409, 'MARKETPLACE_INDISPONIVEL'], [500, 'MARKETPLACE_INDISPONIVEL']] as [number, string][]) {
      fetchSimulado.mockResolvedValue(json(status, { status, message: 'x', codigo, fieldErrors: null }));
      await expect(requisicao('/vitrine/itens')).rejects.toMatchObject({ status, codigo });
    }
    expect(desligado).toHaveBeenCalledTimes(1);
  });
});

describe('cliente HTTP: imagem protegida', () => {
  let fetchSimulado: jest.Mock;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it('pede imagem aceitando JSON de erro e devolve o Blob, com o token só para a própria API', async () => {
    fetchSimulado.mockResolvedValue(new Response(new Blob(['bytes'], { type: 'image/jpeg' }), { status: 200, headers: { 'Content-Type': 'image/jpeg' } }));
    const { requisicao, guardarSessao } = carregarCliente();
    await guardarSessao({ accessToken: 'acesso', refreshToken: 'r' } as never);
    const imagem = await requisicao<Blob>('/aluno/fotos/abc', { binario: true });
    expect(imagem.size).toBeGreaterThan(0);
    const cabecalhos = fetchSimulado.mock.calls[0][1].headers as Record<string, string>;
    expect(cabecalhos.Accept).toBe('image/jpeg, application/zip, application/json');
    expect(cabecalhos.Authorization).toBe('Bearer acesso');
  });

  it('erro de uma rota de imagem continua vindo como ErroApi, sem tentar ler imagem', async () => {
    fetchSimulado.mockResolvedValue(json(404, { status: 404, message: 'Foto não encontrada.', codigo: 'NAO_ENCONTRADO', fieldErrors: null }));
    const { requisicao, ErroApi } = carregarCliente();
    await expect(requisicao('/aluno/fotos/x', { binario: true })).rejects.toBeInstanceOf(ErroApi);
  });
});

describe('cliente HTTP: renovação entre abas (Web Locks)', () => {
  const descritorNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const descritorLocation = typeof window === 'undefined' ? undefined : Object.getOwnPropertyDescriptor(window, 'location');
  let fetchSimulado: jest.Mock;

  /** Gerente de travas simulado: uma fila por nome, como o `navigator.locks` do navegador (compartilhado entre as abas). */
  function travasSimuladas() {
    const filas = new Map<string, Promise<unknown>>();
    return {
      request: <T,>(nome: string, tarefa: () => Promise<T>): Promise<T> => {
        const anterior = filas.get(nome) ?? Promise.resolve();
        const atual = anterior.then(tarefa, tarefa);
        filas.set(nome, atual.catch(() => undefined));
        return atual;
      },
    };
  }

  function definirNavigator(valor: unknown) {
    Object.defineProperty(globalThis, 'navigator', { value: valor, configurable: true, writable: true });
  }

  /** Cada "aba" é uma cópia isolada do módulo (token e refresh em andamento próprios), na plataforma pedida. */
  function carregarAba(os: 'web' | 'android'): Cliente {
    let cliente!: Cliente;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Platform } = require('react-native') as typeof import('react-native');
      jest.replaceProperty(Platform, 'OS', os);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cliente = require('./cliente') as Cliente;
    });
    return cliente;
  }

  /** `fetch` em que cada `/auth/refresh` fica pendente até o teste liberar; devolve os liberadores, na ordem de chegada. */
  function refreshesManuais() {
    const liberar: (() => void)[] = [];
    fetchSimulado.mockImplementation((url: string) => {
      const caminho = String(url).replace(API, '');
      if (caminho === '/auth/refresh') {
        return new Promise<Response>((resolve) => liberar.push(() => resolve(json(200, SESSAO_NOVA))));
      }
      return Promise.resolve(json(200, {}));
    });
    return liberar;
  }

  const darVez = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const refreshesIniciados = () => chamados(fetchSimulado).filter((c) => c === '/auth/refresh').length;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
    // Na web a base das URLs relativas é a origem da página.
    if (typeof window !== 'undefined') Object.defineProperty(window, 'location', { value: { origin: 'http://app.teste' }, configurable: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (descritorNavigator) Object.defineProperty(globalThis, 'navigator', descritorNavigator);
    else delete (globalThis as { navigator?: unknown }).navigator;
    if (typeof window !== 'undefined') {
      if (descritorLocation) Object.defineProperty(window, 'location', descritorLocation);
      else delete (window as { location?: unknown }).location;
    }
  });

  it('na web, a renovação de outra aba só começa depois que a primeira termina', async () => {
    definirNavigator({ locks: travasSimuladas() });
    const liberar = refreshesManuais();
    const abaA = carregarAba('web');
    const abaB = carregarAba('web');

    const a = abaA.renovarSessao();
    const b = abaB.renovarSessao();
    await darVez();
    expect(refreshesIniciados()).toBe(1);

    liberar[0]();
    await a;
    await darVez();
    // A segunda só saiu depois de a primeira resolver (e de gravar o cookie novo).
    expect(refreshesIniciados()).toBe(2);
    expect(liberar).toHaveLength(2);

    liberar[1]();
    await expect(b).resolves.toMatchObject({ accessToken: 'acesso-novo' });
  });

  it('na mesma aba, chamadas simultâneas continuam esperando o mesmo refresh', async () => {
    definirNavigator({ locks: travasSimuladas() });
    const liberar = refreshesManuais();
    const aba = carregarAba('web');

    const chamadas = [aba.renovarSessao(), aba.renovarSessao(), aba.renovarSessao()];
    await darVez();
    liberar[0]();
    await Promise.all(chamadas);

    expect(refreshesIniciados()).toBe(1);
  });

  it('a trava é liberada quando o refresh falha: a próxima aba renova mesmo assim', async () => {
    definirNavigator({ locks: travasSimuladas() });
    let tentativa = 0;
    fetchSimulado.mockImplementation((url: string) => {
      if (!String(url).endsWith('/auth/refresh')) return Promise.resolve(json(200, {}));
      tentativa += 1;
      return Promise.resolve(tentativa === 1 ? json(503, { message: 'Indisponível.' }) : json(200, SESSAO_NOVA));
    });
    const abaA = carregarAba('web');
    const abaB = carregarAba('web');

    const a = abaA.renovarSessao();
    const b = abaB.renovarSessao();

    await expect(a).rejects.toBeDefined();
    await expect(b).resolves.toMatchObject({ accessToken: 'acesso-novo' });
  });

  it('sem navigator.locks na web, segue como antes: as abas renovam sem esperar umas pelas outras', async () => {
    definirNavigator({});
    const liberar = refreshesManuais();
    const abaA = carregarAba('web');
    const abaB = carregarAba('web');

    const a = abaA.renovarSessao();
    const b = abaB.renovarSessao();
    await darVez();
    expect(refreshesIniciados()).toBe(2);

    liberar.forEach((l) => l());
    await Promise.all([a, b]);
  });

  it('no celular não usa trava, mesmo que exista navigator.locks', async () => {
    const travas = { request: jest.fn() };
    definirNavigator({ locks: travas });
    fetchSimulado.mockImplementation(() => Promise.resolve(json(200, SESSAO_NOVA)));
    const aba = carregarAba('android');

    await expect(aba.renovarSessao()).resolves.toMatchObject({ accessToken: 'acesso-novo' });
    expect(travas.request).not.toHaveBeenCalled();
  });
});

const mockRede = { isConnected: true, isInternetReachable: true as boolean | null };
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: () => Promise.resolve(mockRede) } }));

describe('cliente HTTP: repetir na troca de versão da API', () => {
  let fetchSimulado: jest.Mock;
  type Troca = typeof import('./repetirNaTroca');

  /** Cliente e o estado da faixa da mesma cópia isolada (o contador da troca é do módulo). */
  function carregar(): Cliente & Pick<Troca, 'emTroca'> {
    let par!: Cliente & Pick<Troca, 'emTroca'>;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const cliente = require('./cliente') as Cliente;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { emTroca } = require('./repetirNaTroca') as Troca;
      par = { ...cliente, emTroca };
    });
    return par;
  }

  const proxy502 = () => new Response(null, { status: 502 });
  /** As respostas na ordem; a última se repete. */
  const respostas = (...lista: (() => Response | Promise<never>)[]) => {
    let vez = 0;
    fetchSimulado.mockImplementation(() => {
      const r = lista[Math.min(vez++, lista.length - 1)]();
      return r instanceof Response ? Promise.resolve(r) : r;
    });
  };
  const semRede = () => Promise.reject(new TypeError('Failed to fetch'));

  beforeEach(() => {
    jest.useFakeTimers();
    // Sorteio da espera no meio (fator 1,0): as contagens por tempo ficam exatas.
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    mockRede.isConnected = true;
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('502 do proxy num GET: repete com espera, a faixa liga depois de 3 s e desliga quando a API volta', async () => {
    respostas(proxy502, proxy502, proxy502, proxy502, () => json(200, { ok: true }));
    const { requisicao, emTroca } = carregar();
    const pedido = requisicao('/alunos');

    await jest.advanceTimersByTimeAsync(2_999);
    expect(emTroca()).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(emTroca()).toBe(true);
    await jest.advanceTimersByTimeAsync(15_000);

    await expect(pedido).resolves.toEqual({ ok: true });
    expect(fetchSimulado).toHaveBeenCalledTimes(5);
    expect(emTroca()).toBe(false);
  });

  it('reenvia o mesmo corpo no salvar', async () => {
    respostas(proxy502, () => new Response('<html>Bad Gateway</html>', { status: 503, headers: { 'Content-Type': 'text/html' } }), () => json(200, { salvo: true }));
    const { requisicao } = carregar();
    const pedido = requisicao('/planos-treino/1', { metodo: 'PUT', corpo: { titulo: 'Treino A', versao: 3 } });
    await jest.advanceTimersByTimeAsync(5_000);

    await expect(pedido).resolves.toEqual({ salvo: true });
    const corpos = fetchSimulado.mock.calls.map((c) => c[1].body);
    expect(corpos).toHaveLength(3);
    expect(new Set(corpos)).toEqual(new Set([JSON.stringify({ titulo: 'Treino A', versao: 3 })]));
  });

  it('409, 504 e 503 com JSON da API não repetem', async () => {
    const { requisicao } = carregar();
    for (const [status, codigo] of [[409, 'CONFLITO_EDICAO'], [504, null], [503, 'RETORNO_INDISPONIVEL']] as [number, string | null][]) {
      fetchSimulado.mockReset();
      fetchSimulado.mockResolvedValue(status === 504 ? new Response(null, { status }) : json(status, { status, message: 'x', codigo, fieldErrors: null }));
      await expect(requisicao('/planos-treino/1', { metodo: 'PUT', corpo: {} })).rejects.toMatchObject({ status });
      expect(fetchSimulado).toHaveBeenCalledTimes(1);
    }
  });

  it('falha de rede: POST sem chave e PUT não repetem; POST com pedidoId e GET repetem', async () => {
    const { requisicao } = carregar();
    respostas(semRede);
    await expect(requisicao('/alunos', { metodo: 'POST', corpo: { nome: 'Fulano' } })).rejects.toMatchObject({ status: 0, codigo: 'SEM_CONEXAO' });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
    fetchSimulado.mockClear();
    await expect(requisicao('/planos-treino/1', { metodo: 'PUT', corpo: { titulo: 'A' } })).rejects.toMatchObject({ status: 0 });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);

    fetchSimulado.mockReset();
    respostas(semRede, () => json(201, { criadas: 1 }));
    const avulsa = requisicao('/financeiro/cobrancas-avulsas', { metodo: 'POST', corpo: { pedidoId: 'p-1', valorCentavos: 100 } });
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(avulsa).resolves.toEqual({ criadas: 1 });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);

    fetchSimulado.mockReset();
    respostas(semRede, () => json(200, []));
    const lista = requisicao('/alunos');
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(lista).resolves.toEqual([]);
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it('POST sem chave: 502 não repete (pode ter sido repassado); 503 sem JSON repete; com pedidoId, 502 repete', async () => {
    const { requisicao } = carregar();
    respostas(proxy502);
    await expect(requisicao('/alunos', { metodo: 'POST', corpo: { nome: 'Fulano' } })).rejects.toMatchObject({ status: 502 });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);

    fetchSimulado.mockReset();
    respostas(() => new Response(null, { status: 503 }), () => json(201, { id: 'x' }));
    const criar = requisicao('/alunos', { metodo: 'POST', corpo: { nome: 'Fulano' } });
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(criar).resolves.toEqual({ id: 'x' });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);

    fetchSimulado.mockReset();
    respostas(proxy502, () => json(201, { criadas: 1 }));
    const avulsa = requisicao('/financeiro/cobrancas-avulsas', { metodo: 'POST', corpo: { pedidoId: 'p-1', valorCentavos: 100 } });
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(avulsa).resolves.toEqual({ criadas: 1 });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it('prazo do próprio cliente esgotado (15 s) não repete, nem em GET nem em PUT', async () => {
    fetchSimulado.mockImplementation((_url: string, init: RequestInit) => new Promise((_ok, falhar) => {
      init.signal?.addEventListener('abort', () => falhar(new Error('abortado')));
    }));
    const { requisicao } = carregar();
    for (const opcoes of [{}, { metodo: 'PUT' as const, corpo: { titulo: 'A' } }]) {
      fetchSimulado.mockClear();
      const pedido = requisicao('/planos-treino/1', opcoes);
      const resultado = expect(pedido).rejects.toMatchObject({ status: 0, codigo: 'SEM_CONEXAO' });
      await jest.advanceTimersByTimeAsync(15_000);
      await resultado;
      await jest.advanceTimersByTimeAsync(30_000);
      expect(fetchSimulado).toHaveBeenCalledTimes(1);
    }
  });

  it('refresh, health e rotas de sessão não repetem; rota pública repete', async () => {
    const { requisicao, renovarSessao } = carregar();
    respostas(proxy502);
    await expect(renovarSessao()).rejects.toMatchObject({ status: 0 });
    expect(chamados(fetchSimulado)).toEqual(['/auth/refresh']);

    fetchSimulado.mockClear();
    await expect(requisicao('/auth/logout', { metodo: 'POST', semRenovar: true })).rejects.toMatchObject({ status: 502 });
    await expect(requisicao('/alunos', { semRepetir: true })).rejects.toMatchObject({ status: 502 });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);

    fetchSimulado.mockReset();
    respostas(proxy502, () => json(200, { codigo: 'x' }));
    const publica = requisicao('/publico/loja/x', { semRenovar: true });
    await jest.advanceTimersByTimeAsync(1_000);
    await expect(publica).resolves.toEqual({ codigo: 'x' });
    expect(fetchSimulado).toHaveBeenCalledTimes(2);
  });

  it('sessão limpa no meio da espera ("Sair"): desiste sem enviar de novo e a faixa some', async () => {
    respostas(proxy502);
    const { requisicao, limparSessaoLocal, emTroca } = carregar();
    const pedido = requisicao('/alunos');
    const resultado = expect(pedido).rejects.toMatchObject({ status: 0, codigo: 'SEM_CONEXAO' });
    await jest.advanceTimersByTimeAsync(3_500);
    expect(emTroca()).toBe(true);
    const antes = fetchSimulado.mock.calls.length;
    await limparSessaoLocal();
    await jest.advanceTimersByTimeAsync(10_000);
    await resultado;
    expect(fetchSimulado).toHaveBeenCalledTimes(antes);
    expect(emTroca()).toBe(false);
  });

  it('troca de usuário no meio da espera: o pedido de A nunca sai com o token de B', async () => {
    respostas(proxy502);
    const { requisicao, guardarSessao, definirUsuarioDaSessao } = carregar();
    const login = (id: string) => ({ accessToken: `token-${id}`, usuario: { id: `usuario-${id}` } }) as Parameters<typeof guardarSessao>[0];
    await guardarSessao(login('A'));
    definirUsuarioDaSessao('usuario-A');
    const pedido = requisicao('/alunos');
    const resultado = expect(pedido).rejects.toMatchObject({ status: 0 });
    await jest.advanceTimersByTimeAsync(1_500);
    // Entre gravar o token de B e saber quem é (o `GET /eu`, que também pode estar repetindo) o pedido de A já não sai.
    await guardarSessao(login('B'));
    await jest.advanceTimersByTimeAsync(5_000);
    definirUsuarioDaSessao('usuario-B');
    await jest.advanceTimersByTimeAsync(10_000);
    await resultado;
    const tokens = fetchSimulado.mock.calls.map((c) => (c[1].headers as Record<string, string>).Authorization);
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.every((t) => t === 'Bearer token-A')).toBe(true);
  });

  it('aparelho sem rede não espera: falha na hora, como antes', async () => {
    mockRede.isConnected = false;
    respostas(semRede);
    const { requisicao } = carregar();
    await expect(requisicao('/aluno/painel')).rejects.toMatchObject({ status: 0 });
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  it('depois de 2 min repetindo mostra o erro normal e a faixa some', async () => {
    respostas(proxy502);
    const { requisicao, emTroca } = carregar();
    const pedido = requisicao('/alunos');
    const resultado = expect(pedido).rejects.toMatchObject({ status: 502 });

    await jest.advanceTimersByTimeAsync(119_000);
    expect(emTroca()).toBe(true);
    await jest.advanceTimersByTimeAsync(1_000);
    await resultado;
    expect(emTroca()).toBe(false);
    // 0, 1, 3, 7, 15 s e depois a cada 8 s até 2 min.
    expect(fetchSimulado).toHaveBeenCalledTimes(19);
  });
});

describe('endereço da API no nativo', () => {
  const global_ = globalThis as unknown as { __DEV__: boolean };
  const devOriginal = global_.__DEV__;

  function apiUrl(env: string | undefined, dev: boolean): string {
    if (env === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = env;
    global_.__DEV__ = dev;
    let url!: string;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Platform } = require('react-native') as typeof import('react-native');
      jest.replaceProperty(Platform, 'OS', 'android');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      url = (require('./cliente') as Cliente).API_URL;
    });
    return url;
  }

  afterEach(() => {
    global_.__DEV__ = devOriginal;
    jest.restoreAllMocks();
  });

  it('usa a variável quando ela existe, sem a barra final', () => {
    expect(apiUrl('https://api.teste/api/', false)).toBe('https://api.teste/api');
  });

  it('build ou OTA sem a variável vai para a produção, nunca localhost', () => {
    expect(apiUrl(undefined, false)).toBe('https://overtraining.app/api');
  });

  it('em desenvolvimento sem a variável segue o host do Metro na porta 8088', () => {
    expect(apiUrl(undefined, true)).toMatch(/^http:\/\/.+:8088\/api$/);
  });
});

describe('envio grande demais (413)', () => {
  const doProxy = () => new Response(null, { status: 413 });

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
  });

  async function erroDe(caminho: string, resposta: Response, corpoBruto?: string) {
    global.fetch = jest.fn(() => Promise.resolve(resposta)) as unknown as typeof fetch;
    return carregarCliente().requisicao(caminho, { metodo: 'POST', corpoBruto }).catch((e: unknown) => e);
  }

  it('o 413 sem corpo (proxy) e o CORPO_EXCEDIDO (API) dizem o limite da rota', async () => {
    const laudo = 'O arquivo é grande demais. O limite é de 10 MB por arquivo e 20 MB somados na leitura do laudo.';
    for (const caminho of ['/alunos/a/exames/leituras', '/aluno/exames/e1/arquivos']) {
      expect(await erroDe(caminho, doProxy(), 'x')).toMatchObject({ status: 413, codigo: 'CORPO_EXCEDIDO', message: laudo });
    }
    expect(await erroDe('/alunos/a/liberacoes-medicas', doProxy(), 'x')).toMatchObject({ status: 413, message: 'O arquivo é grande demais. O limite é de 10 MB.' });
    expect(await erroDe('/aluno/fotos', json(413, { codigo: 'CORPO_EXCEDIDO', message: 'O conteúdo enviado é maior que o permitido.' }), 'x'))
      .toMatchObject({ message: 'O arquivo é grande demais. O limite é de 1 MB.' });
    expect(await erroDe('/aluno/a', doProxy())).toMatchObject({ message: 'O conteúdo é grande demais para enviar. O limite é de 1 MB.' });
  });

  it('413 com código próprio fica como a API mandou', async () => {
    const resposta = json(413, { codigo: 'EXAME_ARQUIVO_GRANDE', message: 'O arquivo passa de 10 MB.' });
    expect(await erroDe('/aluno/exames/e1/arquivos', resposta, 'x')).toMatchObject({ codigo: 'EXAME_ARQUIVO_GRANDE', message: 'O arquivo passa de 10 MB.' });
  });
});

describe('cliente HTTP: fim da sessão', () => {
  let fetchSimulado: jest.Mock;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = API;
    mockLerRefresh.mockResolvedValue('refresh-velho');
    fetchSimulado = jest.fn();
    global.fetch = fetchSimulado as unknown as typeof fetch;
  });

  it.each([
    ['ACESSO_RETIRADO', 'retirado'],
    ['SESSAO_EXPIRADA', null],
  ])('renovação recusada com %s fora do desktop: fim definitivo %s', async (codigo, fim) => {
    fetchSimulado.mockImplementation((url: string) =>
      Promise.resolve(String(url).endsWith('/auth/refresh') ? erro401(codigo) : erro401('TOKEN_EXPIRADO')));
    const { requisicao, fimDefinitivoDaSessao } = carregarCliente();

    await expect(requisicao('/aluno/painel')).rejects.toMatchObject({ status: 401 });

    expect(fimDefinitivoDaSessao()).toBe(fim);
  });

  it('a exclusão da conta que o servidor aceitou vale mesmo que a sessão acabe antes da resposta', async () => {
    let cliente!: Cliente;
    let rotas!: typeof import('./rotas');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      cliente = require('./cliente') as Cliente;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      rotas = require('./rotas') as typeof import('./rotas');
    });
    await cliente.guardarSessao({ accessToken: 'a', refreshToken: 'r', usuario: { id: 'aluno-1' } } as never);
    fetchSimulado.mockImplementation(async () => {
      cliente.definirUsuarioDaSessao(null);
      return new Response(null, { status: 204 });
    });

    await expect(rotas.excluirMinhaConta('senha', 'EXCLUIR')).resolves.toBeUndefined();
  });
});
