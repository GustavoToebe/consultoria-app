import {
  ErroPonteDesktop,
  InfoAmbienteDesktop,
  invocarComandoDesktop,
  ouvirEventoDesktop,
} from './ponteDesktop';

describe('plataforma/ponteDesktop', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;

  afterEach(() => {
    globalObj.window = originalWindow;
  });

  it('lança erro amigável ao invocar comando fora do ambiente desktop', async () => {
    globalObj.window = {};

    await expect(invocarComandoDesktop('ping_desktop')).rejects.toMatchObject({
      codigo: 'FORA_DO_DESKTOP',
      mensagem: 'Este recurso está disponível apenas no aplicativo desktop do Overtraining.',
    });
  });

  it('invoca comando via __TAURI_INTERNALS__.invoke com argumentos tipados', async () => {
    const infoEsperada: InfoAmbienteDesktop = {
      versaoApp: '0.1.0',
      sistemaOperacional: 'windows',
      arquitetura: 'x86_64',
      ambiente: 'dev',
      urlApi: 'http://localhost:8088/api',
      emDesenvolvimento: true,
    };

    const invoke = jest.fn().mockResolvedValue(infoEsperada);
    globalObj.window = { __TAURI_INTERNALS__: { invoke } };

    const resposta = await invocarComandoDesktop<InfoAmbienteDesktop>('obter_info_ambiente', {
      detalhado: true,
    });

    expect(invoke).toHaveBeenCalledWith('obter_info_ambiente', { detalhado: true });
    expect(resposta).toEqual(infoEsperada);
  });

  it('normaliza erro estruturado devolvido pelo backend Rust', async () => {
    const invoke = jest.fn().mockRejectedValue({
      codigo: 'URL_API_NAO_PERMITIDA',
      mensagem: 'Endereço da API não permitido.',
    });
    globalObj.window = { __TAURI_INTERNALS__: { invoke } };

    await expect(invocarComandoDesktop('obter_info_ambiente')).rejects.toBeInstanceOf(
      ErroPonteDesktop,
    );
    await expect(invocarComandoDesktop('obter_info_ambiente')).rejects.toMatchObject({
      codigo: 'URL_API_NAO_PERMITIDA',
      mensagem: 'Endereço da API não permitido.',
    });
  });

  it('retorna função de limpeza segura em ouvirEventoDesktop fora do desktop', async () => {
    globalObj.window = {};

    const cancelar = await ouvirEventoDesktop<string>('atualizacao', jest.fn());
    expect(typeof cancelar).toBe('function');
    expect(() => cancelar()).not.toThrow();
  });

  it('registra, entrega payload e remove ouvinte de evento no Tauri 2', async () => {
    let callbackRegistrado: ((resposta: unknown) => void) | undefined;
    const unregisterCallback = jest.fn();
    const invoke = jest
      .fn()
      .mockResolvedValueOnce(42)
      .mockResolvedValueOnce(undefined);

    globalObj.window = {
      __TAURI_INTERNALS__: {
        invoke,
        transformCallback: jest.fn((cb: (resposta: unknown) => void) => {
          callbackRegistrado = cb;
          return 7;
        }),
        unregisterCallback,
      },
    };

    const recebido = jest.fn();
    const cancelar = await ouvirEventoDesktop<{ status: string }>('sync:estado', recebido);

    expect(invoke).toHaveBeenCalledWith('plugin:event|listen', {
      event: 'sync:estado',
      target: { kind: 'Any' },
      handler: 7,
    });

    callbackRegistrado?.({ event: 'sync:estado', id: 42, payload: { status: 'ok' } });
    expect(recebido).toHaveBeenCalledWith({ status: 'ok' });

    cancelar();
    expect(unregisterCallback).toHaveBeenCalledWith(7);
    expect(invoke).toHaveBeenCalledWith('plugin:event|unlisten', {
      event: 'sync:estado',
      eventId: 42,
    });
  });

  it('ouve com o label da janela: o `emit_to` de outra (aba transferida) não chega aqui', async () => {
    const invoke = jest.fn().mockResolvedValue(1);
    globalObj.window = {
      __TAURI_INTERNALS__: { invoke, transformCallback: () => 7, metadata: { currentWindow: { label: 'ovt-aux-1' } } },
    };

    await ouvirEventoDesktop('overtraining:aba-recebida', jest.fn());

    expect(invoke).toHaveBeenCalledWith('plugin:event|listen', {
      event: 'overtraining:aba-recebida',
      target: { kind: 'WebviewWindow', label: 'ovt-aux-1' },
      handler: 7,
    });
  });
});
