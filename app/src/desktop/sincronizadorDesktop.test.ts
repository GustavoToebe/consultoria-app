import type { ItemFilaDesktop, ResumoFilaDesktop } from '../offline/repositorioDesktop';
import * as ambiente from '../plataforma/ambiente';
import * as ponteDesktop from '../plataforma/ponteDesktop';
import {
  contarPendenciasResumo,
  descartarItemFilaDesktop,
  sincronizarFilaDesktop,
  traduzirResumoParaEstadoBarra,
} from './sincronizadorDesktop';

function criarItemFila(parcial: Partial<ItemFilaDesktop> = {}): ItemFilaDesktop {
  return {
    id: 'fila-1',
    chaveIdempotencia: 'idem-plano-1',
    metodo: 'PUT',
    caminhoApi: '/treinador/planos/plano-1',
    revisaoOriginal: 'rev-1',
    payloadJson: '{"nome":"Treino A","series":4}',
    estado: 'pendente',
    tentativas: 0,
    erroSanitizado: null,
    rascunhoId: 'rasc-1',
    criadoEm: 1_800_000_000,
    atualizadoEm: 1_800_000_000,
    ...parcial,
  };
}

function criarResumo(parcial: Partial<ResumoFilaDesktop> = {}): ResumoFilaDesktop {
  return {
    pendentes: 0,
    sincronizando: 0,
    conflitos: 0,
    erros: 0,
    estadoGeral: 'sincronizado',
    ...parcial,
  };
}

describe('desktop/sincronizadorDesktop', () => {
  const globalObj = globalThis as Record<string, unknown>;
  const originalNavigator = globalObj.navigator;

  beforeEach(() => {
    jest.restoreAllMocks();
    globalObj.navigator = { onLine: true };
  });

  afterEach(() => {
    globalObj.navigator = originalNavigator;
    jest.restoreAllMocks();
  });

  describe('traduzirResumoParaEstadoBarra', () => {
    it('nunca retorna sincronizado enquanto houver pendências, erros, sincronizando ou conflitos', () => {
      expect(
        traduzirResumoParaEstadoBarra(
          criarResumo({ pendentes: 2, estadoGeral: 'salvo_localmente' }),
          true,
        ),
      ).toBe('salvo_localmente');

      expect(
        traduzirResumoParaEstadoBarra(
          criarResumo({ erros: 1, estadoGeral: 'salvo_localmente' }),
          true,
        ),
      ).toBe('salvo_localmente');

      expect(
        traduzirResumoParaEstadoBarra(
          criarResumo({ sincronizando: 1, estadoGeral: 'sincronizando' }),
          true,
        ),
      ).toBe('sincronizando');

      expect(
        traduzirResumoParaEstadoBarra(
          criarResumo({ conflitos: 1, estadoGeral: 'precisa_revisao' }),
          true,
        ),
      ).toBe('precisa_revisao');

      expect(
        traduzirResumoParaEstadoBarra(
          criarResumo({ pendentes: 1, conflitos: 1, estadoGeral: 'precisa_revisao' }),
          false,
        ),
      ).toBe('precisa_revisao');
    });

    it('retorna salvo_localmente quando offline mesmo sem itens pendentes', () => {
      expect(traduzirResumoParaEstadoBarra(criarResumo(), false)).toBe('salvo_localmente');
    });

    it('retorna sincronizado somente quando online e com todos os contadores zerados', () => {
      const limpo = criarResumo();
      expect(traduzirResumoParaEstadoBarra(limpo, true)).toBe('sincronizado');
      expect(contarPendenciasResumo(limpo)).toBe(0);
    });
  });

  it('fora do desktop não invoca comandos Rust e retorna null', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(false);
    const spyInvocar = jest.spyOn(ponteDesktop, 'invocarComandoDesktop');

    const resultado = await sincronizarFilaDesktop();
    expect(resultado).toBeNull();
    expect(spyInvocar).not.toHaveBeenCalled();
  });

  it('ao voltar online com pendências NÃO vira sincronizado antes da confirmação 2xx do servidor', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);

    const fila = [criarItemFila()];
    let resolverApi!: (valor: unknown) => void;
    const promessaApi = new Promise((resolve) => {
      resolverApi = resolve;
    });

    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        if (comando === 'banco_fila_listar') {
          return fila.map((i) => ({ ...i }));
        }
        if (comando === 'banco_fila_atualizar_estado') {
          const { id, novoEstado } = args as { id: string; novoEstado: string };
          const idx = fila.findIndex((i) => i.id === id);
          if (idx >= 0) {
            if (novoEstado === 'concluido') {
              fila.splice(idx, 1);
            } else {
              fila[idx] = { ...fila[idx], estado: novoEstado as ItemFilaDesktop['estado'] };
            }
          }
          return criarResumo({
            pendentes: fila.filter((i) => i.estado === 'pendente').length,
            sincronizando: fila.filter((i) => i.estado === 'sincronizando').length,
            conflitos: fila.filter((i) => i.estado === 'conflito').length,
            erros: fila.filter((i) => i.estado === 'erro').length,
            estadoGeral:
              fila.length === 0
                ? 'sincronizado'
                : fila.some((i) => i.estado === 'sincronizando')
                  ? 'sincronizando'
                  : 'salvo_localmente',
          });
        }
        if (comando === 'sessao_requisicao_api') {
          return promessaApi;
        }
        if (comando === 'banco_fila_resumo') {
          return criarResumo({
            pendentes: fila.filter((i) => i.estado === 'pendente').length,
            sincronizando: fila.filter((i) => i.estado === 'sincronizando').length,
            conflitos: fila.filter((i) => i.estado === 'conflito').length,
            erros: fila.filter((i) => i.estado === 'erro').length,
            estadoGeral: fila.length === 0 ? 'sincronizado' : 'salvo_localmente',
          });
        }
        throw new Error(`Comando inesperado: ${comando}`);
      });

    // Inicia sincronização; chamada simultânea (single-flight) deve compartilhar a mesma promessa
    const exec1 = sincronizarFilaDesktop();
    const exec2 = sincronizarFilaDesktop();

    // Avança microtasks até a requisição HTTP ficar em voo
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    // Antes da resposta 2xx do servidor: item está em 'sincronizando', jamais 'sincronizado'
    expect(fila).toHaveLength(1);
    expect(fila[0].estado).toBe('sincronizando');
    expect(
      traduzirResumoParaEstadoBarra(
        criarResumo({ sincronizando: 1, estadoGeral: 'sincronizando' }),
        true,
      ),
    ).toBe('sincronizando');

    // Confirma que Idempotency-Key e payload original foram enviados apenas uma vez (single-flight)
    const chamadasApi = spyInvocar.mock.calls.filter(([cmd]) => cmd === 'sessao_requisicao_api');
    expect(chamadasApi).toHaveLength(1);
    expect(chamadasApi[0][1]).toEqual({
      entrada: expect.objectContaining({
        caminho: '/treinador/planos/plano-1',
        metodo: 'PUT',
        corpoJson: { nome: 'Treino A', series: 4 },
        chaveIdempotencia: 'idem-plano-1',
        cabecalhos: { 'Idempotency-Key': 'idem-plano-1' },
      }),
    });

    // Agora o servidor confirma com 200 OK
    resolverApi({
      status: 200,
      ok: true,
      corpoJson: { ok: true },
      sessaoEncerrada: false,
      trocaDeUsuario: false,
    });

    const [resumo1, resumo2] = await Promise.all([exec1, exec2]);
    expect(resumo1).toEqual(resumo2);
    expect(resumo1).toEqual(criarResumo());
    expect(traduzirResumoParaEstadoBarra(resumo1!, true)).toBe('sincronizado');
    expect(spyInvocar).toHaveBeenCalledWith(
      'banco_fila_atualizar_estado',
      expect.objectContaining({
        id: 'fila-1',
        novoEstado: 'concluido',
        removerConcluido: true,
        rascunhoId: 'rasc-1',
      }),
    );
  });

  it('em conflito 409 CONFLITO_EDICAO marca conflito/precisa_revisao sem sobrescrever o servidor', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);

    const fila = [criarItemFila()];
    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        if (comando === 'banco_fila_listar') return fila.map((i) => ({ ...i }));
        if (comando === 'banco_fila_atualizar_estado') {
          const { id, novoEstado, erroSanitizado } = args as {
            id: string;
            novoEstado: ItemFilaDesktop['estado'];
            erroSanitizado: string | null;
          };
          const item = fila.find((i) => i.id === id);
          if (item) {
            item.estado = novoEstado;
            item.erroSanitizado = erroSanitizado;
          }
          return criarResumo({
            conflitos: fila.filter((i) => i.estado === 'conflito').length,
            estadoGeral: fila.some((i) => i.estado === 'conflito')
              ? 'precisa_revisao'
              : 'sincronizando',
          });
        }
        if (comando === 'sessao_requisicao_api') {
          return {
            status: 409,
            ok: false,
            corpoJson: { codigo: 'CONFLITO_EDICAO', message: 'Versão antiga' },
            sessaoEncerrada: false,
            trocaDeUsuario: false,
          };
        }
        if (comando === 'banco_fila_resumo') {
          return criarResumo({ conflitos: 1, estadoGeral: 'precisa_revisao' });
        }
        throw new Error(`Comando inesperado: ${comando}`);
      });

    const resumo = await sincronizarFilaDesktop();

    expect(resumo).toEqual(criarResumo({ conflitos: 1, estadoGeral: 'precisa_revisao' }));
    expect(traduzirResumoParaEstadoBarra(resumo!, true)).toBe('precisa_revisao');
    expect(fila[0].estado).toBe('conflito');
    expect(spyInvocar).toHaveBeenCalledWith(
      'banco_fila_atualizar_estado',
      expect.objectContaining({
        id: 'fila-1',
        novoEstado: 'conflito',
        incrementarTentativas: true,
        rascunhoId: 'rasc-1',
      }),
    );
  });

  it('em falha de rede (status 0 ou 5xx) mantém item como erro recuperável e barra em salvo_localmente', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);

    const fila = [
      criarItemFila({ id: 'fila-1' }),
      criarItemFila({ id: 'fila-2', chaveIdempotencia: 'idem-2' }),
    ];

    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        if (comando === 'banco_fila_listar') return fila.map((i) => ({ ...i }));
        if (comando === 'banco_fila_atualizar_estado') {
          const { id, novoEstado, erroSanitizado } = args as {
            id: string;
            novoEstado: ItemFilaDesktop['estado'];
            erroSanitizado: string | null;
          };
          const item = fila.find((i) => i.id === id);
          if (item) {
            item.estado = novoEstado;
            item.erroSanitizado = erroSanitizado;
          }
          return criarResumo({
            pendentes: fila.filter((i) => i.estado === 'pendente').length,
            erros: fila.filter((i) => i.estado === 'erro').length,
            estadoGeral: 'salvo_localmente',
          });
        }
        if (comando === 'sessao_requisicao_api') {
          return {
            status: 0,
            ok: false,
            sessaoEncerrada: false,
            trocaDeUsuario: false,
            erroRedeCodigo: 'SEM_CONEXAO',
            erroRedeMensagem: 'Sem conexão.',
          };
        }
        if (comando === 'banco_fila_resumo') {
          return criarResumo({
            pendentes: 1,
            erros: 1,
            estadoGeral: 'salvo_localmente',
          });
        }
        throw new Error(`Comando inesperado: ${comando}`);
      });

    const resumo = await sincronizarFilaDesktop();

    expect(resumo).toEqual(criarResumo({ pendentes: 1, erros: 1, estadoGeral: 'salvo_localmente' }));
    expect(traduzirResumoParaEstadoBarra(resumo!, true)).toBe('salvo_localmente');
    // Encerra o ciclo imediatamente no primeiro erro de rede (não tenta o segundo item)
    const chamadasApi = spyInvocar.mock.calls.filter(([cmd]) => cmd === 'sessao_requisicao_api');
    expect(chamadasApi).toHaveLength(1);
    expect(fila[0].estado).toBe('erro');
    expect(fila[1].estado).toBe('pendente');
  });

  it('em 401/403 devolve item para pendente sem descartar dados e interrompe o ciclo', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);

    const fila = [criarItemFila({ id: 'fila-auth' })];
    jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        if (comando === 'banco_fila_listar') return fila.map((i) => ({ ...i }));
        if (comando === 'banco_fila_atualizar_estado') {
          const { id, novoEstado } = args as { id: string; novoEstado: ItemFilaDesktop['estado'] };
          const item = fila.find((i) => i.id === id);
          if (item) item.estado = novoEstado;
          return criarResumo({ pendentes: 1, estadoGeral: 'salvo_localmente' });
        }
        if (comando === 'sessao_requisicao_api') {
          return {
            status: 401,
            ok: false,
            sessaoEncerrada: true,
            trocaDeUsuario: false,
          };
        }
        if (comando === 'banco_fila_resumo') {
          return criarResumo({ pendentes: 1, estadoGeral: 'salvo_localmente' });
        }
        throw new Error(`Comando inesperado: ${comando}`);
      });

    const resumo = await sincronizarFilaDesktop();
    expect(fila[0].estado).toBe('pendente');
    expect(traduzirResumoParaEstadoBarra(resumo!, true)).toBe('salvo_localmente');
  });

  it('descartarItemFilaDesktop aciona banco_fila_atualizar_estado com novoEstado descartado', async () => {
    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockResolvedValue(criarResumo());

    const resumo = await descartarItemFilaDesktop({ id: 'fila-9', rascunhoId: 'rasc-9' });
    expect(resumo).toEqual(criarResumo());
    expect(spyInvocar).toHaveBeenCalledWith('banco_fila_atualizar_estado', {
      id: 'fila-9',
      novoEstado: 'descartado',
      erroSanitizado: null,
      incrementarTentativas: false,
      rascunhoId: 'rasc-9',
    });
  });

  it('C2: falha ao concluir item após 2xx registra aviso estruturado sem dados sensíveis e não fica preso em sincronizando', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);
    const spyWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const fila = [
      criarItemFila({
        id: 'fila-erro-concluir',
        payloadJson: '{"pesoKg":82.5,"dieta":"segredo"}',
      }),
    ];

    jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        if (comando === 'banco_fila_listar') return fila.map((i) => ({ ...i }));
        if (comando === 'banco_fila_atualizar_estado') {
          const { id, novoEstado } = args as { id: string; novoEstado: string };
          if (novoEstado === 'concluido') {
            throw new Error('SQLITE_BUSY');
          }
          const item = fila.find((i) => i.id === id);
          if (item) {
            item.estado = novoEstado as ItemFilaDesktop['estado'];
          }
          return criarResumo({
            sincronizando: fila.filter((i) => i.estado === 'sincronizando').length,
            erros: fila.filter((i) => i.estado === 'erro').length,
            estadoGeral: fila.some((i) => i.estado === 'sincronizando')
              ? 'sincronizando'
              : 'salvo_localmente',
          });
        }
        if (comando === 'sessao_requisicao_api') {
          return {
            status: 200,
            ok: true,
            corpoJson: { ok: true },
            sessaoEncerrada: false,
            trocaDeUsuario: false,
          };
        }
        if (comando === 'banco_fila_resumo') {
          // Simula banco ainda reportando sincronizando mesmo após tentativa de fallback
          return criarResumo({
            sincronizando: 1,
            erros: 0,
            estadoGeral: 'sincronizando',
          });
        }
        throw new Error(`Comando inesperado: ${comando}`);
      });

    const resumo = await sincronizarFilaDesktop();

    expect(spyWarn).toHaveBeenCalledWith(
      expect.stringContaining('Falha ao concluir item da fila local'),
      expect.objectContaining({
        evento: 'desktop_sync_falha_concluir_item',
        itemId: 'fila-erro-concluir',
      }),
    );
    // Garante que nenhum dado sensível do payload vazou para o log
    const textoLog = JSON.stringify(spyWarn.mock.calls);
    expect(textoLog).not.toContain('82.5');
    expect(textoLog).not.toContain('segredo');

    expect(resumo).not.toBeNull();
    expect(resumo!.sincronizando).toBe(0);
    expect(resumo!.erros).toBeGreaterThanOrEqual(1);
    expect(resumo!.estadoGeral).toBe('salvo_localmente');
    expect(traduzirResumoParaEstadoBarra(resumo!, true)).toBe('salvo_localmente');
  });
});
