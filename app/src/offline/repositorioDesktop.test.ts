import { abrirRepositorio } from './abrirRepositorio.web';
import { asyncStorage } from './armazenamento';
import {
  abrirBancoContaDesktop,
  atualizarEstadoFilaDesktop,
  chaveValorDesktop,
  fecharBancoContaDesktop,
  listarRascunhosDesktop,
  obterResumoFilaDesktop,
  salvarRascunhoDesktop,
  verificarDesbloqueioOfflineDesktop,
} from './repositorioDesktop';
import * as ambiente from '../plataforma/ambiente';
import * as ponteDesktop from '../plataforma/ponteDesktop';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    multiRemove: jest.fn(),
    getAllKeys: jest.fn(async () => []),
  },
}));

describe('repositorioDesktop e abrirRepositorio.web', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('chaveValorDesktop delega ler, gravar, apagar e chaves para comandos banco_kv_*', async () => {
    const memoria = new Map<string, string>();
    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando, args) => {
        switch (comando) {
          case 'banco_kv_gravar': {
            const { chave, valor } = args as { chave: string; valor: string };
            memoria.set(chave, valor);
            return undefined;
          }
          case 'banco_kv_ler': {
            const { chave } = args as { chave: string };
            return memoria.get(chave) ?? null;
          }
          case 'banco_kv_remover': {
            const { chaves } = args as { chaves: string[] };
            for (const c of chaves) memoria.delete(c);
            return undefined;
          }
          case 'banco_kv_listar_chaves':
            return [...memoria.keys()];
          default:
            throw new Error(`Comando inesperado: ${comando}`);
        }
      });

    await chaveValorDesktop.gravar('treinos:u1:cargas', '{"ex1|2026-12-23":80}');
    expect(await chaveValorDesktop.ler('treinos:u1:cargas')).toBe('{"ex1|2026-12-23":80}');
    expect(await chaveValorDesktop.chaves()).toEqual(['treinos:u1:cargas']);

    await chaveValorDesktop.apagar([]);
    expect(spyInvocar).not.toHaveBeenCalledWith('banco_kv_remover', { chaves: [] });

    await chaveValorDesktop.apagar(['treinos:u1:cargas']);
    expect(await chaveValorDesktop.ler('treinos:u1:cargas')).toBeNull();
    expect(await chaveValorDesktop.chaves()).toEqual([]);
  });

  it('abrirRepositorio usa o adaptador SQLite protegido quando ehDesktop() é verdadeiro', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(true);
    const memoria = new Map<string, string>();
    const spyAsyncGravar = jest.spyOn(asyncStorage, 'gravar');

    jest.spyOn(ponteDesktop, 'invocarComandoDesktop').mockImplementation(async (comando, args) => {
      if (comando === 'banco_kv_gravar') {
        const { chave, valor } = args as { chave: string; valor: string };
        memoria.set(chave, valor);
        return undefined;
      }
      if (comando === 'banco_kv_ler') {
        const { chave } = args as { chave: string };
        return memoria.get(chave) ?? null;
      }
      if (comando === 'banco_kv_listar_chaves') {
        return [...memoria.keys()];
      }
      if (comando === 'banco_kv_remover') {
        const { chaves } = args as { chaves: string[] };
        for (const c of chaves) memoria.delete(c);
        return undefined;
      }
      throw new Error(`Comando inesperado: ${comando}`);
    });

    const repo = abrirRepositorio('treinador-1', () => 'id-1');
    const cargas = await repo.salvarCargaDeTrabalho('ex-supino', '2026-12-23', 60);

    expect(cargas).toEqual({ 'ex-supino|2026-12-23': 60 });
    expect(await repo.lerCargasDeTrabalho()).toEqual({ 'ex-supino|2026-12-23': 60 });
    expect(spyAsyncGravar).not.toHaveBeenCalled();
  });

  it('preserva o comportamento web (AsyncStorage) quando ehDesktop() é falso', async () => {
    jest.spyOn(ambiente, 'ehDesktop').mockReturnValue(false);
    const memoriaWeb = new Map<string, string>();
    const spyInvocar = jest.spyOn(ponteDesktop, 'invocarComandoDesktop');

    jest.spyOn(asyncStorage, 'ler').mockImplementation(async (c) => memoriaWeb.get(c) ?? null);
    jest.spyOn(asyncStorage, 'gravar').mockImplementation(async (c, v) => {
      memoriaWeb.set(c, v);
    });
    jest.spyOn(asyncStorage, 'apagar').mockImplementation(async (chaves) => {
      for (const c of chaves) memoriaWeb.delete(c);
    });
    jest.spyOn(asyncStorage, 'chaves').mockImplementation(async () => [...memoriaWeb.keys()]);

    const repo = abrirRepositorio('aluno-web', () => 'id-web');
    await repo.salvarCargaDeTrabalho('ex-agachamento', '2026-12-23', 100);

    expect(await repo.lerCargasDeTrabalho()).toEqual({ 'ex-agachamento|2026-12-23': 100 });
    expect(spyInvocar).not.toHaveBeenCalled();
  });

  it('helpers de conta, rascunho, fila e política offline invocam os comandos Rust corretos', async () => {
    const spyInvocar = jest
      .spyOn(ponteDesktop, 'invocarComandoDesktop')
      .mockImplementation(async (comando) => {
        switch (comando) {
          case 'banco_abrir_conta':
            return {
              ambiente: 'dev',
              computadorCompartilhado: false,
              versaoEsquema: 1,
              resumoFila: {
                pendentes: 0,
                sincronizando: 0,
                conflitos: 0,
                erros: 0,
                estadoGeral: 'sincronizado',
              },
            };
          case 'banco_rascunho_salvar':
            return {
              rascunho: {
                id: 'rasc-1',
                tipo: 'plano_treino',
                recursoId: 'plano-10',
                revisaoOriginal: 'rev-1',
                payloadJson: '{"nome":"A"}',
                estado: 'salvo_local',
                atualizadoEm: 1800000000,
              },
              itemFila: {
                id: 'fila-1',
                chaveIdempotencia: 'idem-1',
                metodo: 'PUT',
                caminhoApi: '/treinador/planos/plano-10',
                revisaoOriginal: 'rev-1',
                payloadJson: '{"nome":"A"}',
                estado: 'pendente',
                tentativas: 0,
                erroSanitizado: null,
                rascunhoId: 'rasc-1',
                criadoEm: 1800000000,
                atualizadoEm: 1800000000,
              },
              filaDuplicadaIgnorada: false,
              resumoFila: {
                pendentes: 1,
                sincronizando: 0,
                conflitos: 0,
                erros: 0,
                estadoGeral: 'salvo_localmente',
              },
            };
          case 'banco_rascunho_listar':
            return [];
          case 'banco_fila_resumo':
            return {
              pendentes: 1,
              sincronizando: 0,
              conflitos: 0,
              erros: 0,
              estadoGeral: 'salvo_localmente',
            };
          case 'banco_fila_atualizar_estado':
            return {
              pendentes: 0,
              sincronizando: 0,
              conflitos: 1,
              erros: 0,
              estadoGeral: 'precisa_revisao',
            };
          case 'banco_verificar_desbloqueio_offline':
            return {
              permitido: true,
              motivo: 'valido',
              ultimaAutorizacaoOnlineUtc: 1800000000,
              politicaOfflineHoras: 8,
              segundosRestantes: 28800,
            };
          case 'banco_fechar_conta':
            return undefined;
          default:
            throw new Error(`Comando inesperado: ${comando}`);
        }
      });

    const info = await abrirBancoContaDesktop({
      ambiente: 'dev',
      consultoriaId: 'cons-1',
      usuarioId: 'usr-1',
    });
    expect(info.versaoEsquema).toBe(1);
    expect(spyInvocar).toHaveBeenCalledWith('banco_abrir_conta', {
      ambiente: 'dev',
      consultoriaId: 'cons-1',
      usuarioId: 'usr-1',
      computadorCompartilhado: false,
    });

    const salvo = await salvarRascunhoDesktop({
      id: 'rasc-1',
      tipo: 'plano_treino',
      recursoId: 'plano-10',
      revisaoOriginal: 'rev-1',
      payloadJson: '{"nome":"A"}',
      enfileirar: {
        chaveIdempotencia: 'idem-1',
        metodo: 'PUT',
        caminhoApi: '/treinador/planos/plano-10',
        revisaoOriginal: 'rev-1',
        payloadJson: '{"nome":"A"}',
      },
    });
    expect(salvo.resumoFila.estadoGeral).toBe('salvo_localmente');

    expect(await listarRascunhosDesktop('plano_treino')).toEqual([]);
    expect((await obterResumoFilaDesktop()).pendentes).toBe(1);

    const conflito = await atualizarEstadoFilaDesktop({
      id: 'fila-1',
      novoEstado: 'conflito',
      erroSanitizado: 'Revisão divergente',
    });
    expect(conflito.estadoGeral).toBe('precisa_revisao');

    const offline = await verificarDesbloqueioOfflineDesktop();
    expect(offline.permitido).toBe(true);

    await fecharBancoContaDesktop(true);
    expect(spyInvocar).toHaveBeenCalledWith('banco_fechar_conta', { limparArquivos: true });
  });
});
