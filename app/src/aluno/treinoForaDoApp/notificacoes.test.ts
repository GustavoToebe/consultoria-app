import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  CANAL_DO_TREINO_EM_ANDAMENTO, idDaNotificacaoFixa, idDoAvisoDeDescanso, type CanalDoAvisoDeDescanso, type PlanoDeNotificacoes, type ReacaoAoToque,
} from '../../dominio/treinoForaDoApp';
import { aplicarPlanoDeNotificacoes, ouvirToqueDoTreino, removerNotificacoesDoTreino } from './notificacoes';

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  scheduleNotificationAsync: jest.fn(async () => 'agendada'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  dismissNotificationAsync: jest.fn(async () => undefined),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  setNotificationCategoryAsync: jest.fn(async () => ({})),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  clearLastNotificationResponseAsync: jest.fn(async () => undefined),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { LOW: 4, DEFAULT: 5, HIGH: 6 },
  AndroidNotificationPriority: { LOW: 'low' },
}));

const N = jest.mocked(Notifications);
const agendados = () => N.scheduleNotificationAsync.mock.calls.map(([pedido]) => pedido);
const cancelados = () => N.cancelScheduledNotificationAsync.mock.calls.map(([id]) => id);
const dispensados = () => N.dismissNotificationAsync.mock.calls.map(([id]) => id);

let proximo = 0;
/** Cada teste usa um usuário novo: o que foi aplicado fica em memória por usuário. */
const novoUsuario = () => `u${++proximo}`;

const CANAL_ALTO: CanalDoAvisoDeDescanso = { id: 'fim-do-descanso-alta-som-media', nome: 'Fim do descanso (por cima da tela, com som, vibração média)', importancia: 'ALTA', som: true, vibracao: [0, 250, 120, 250] };
const CANAL_BARRA_MUDO: CanalDoAvisoDeDescanso = { id: 'fim-do-descanso-barra-mudo-sem', nome: 'Fim do descanso (só na barra, sem som, sem vibração)', importancia: 'PADRAO', som: false, vibracao: null };
const em = (ms: number) => Date.now() + ms;

function plano(sobra: Partial<PlanoDeNotificacoes> = {}): PlanoDeNotificacoes {
  return {
    fixa: { titulo: 'Supino reto', corpo: 'Série 2 de 4\n70 kg × 9', categoria: 'treino-com-botao' },
    fim: null,
    ...sobra,
  };
}
const comFim = (quandoMs: number, canal: CanalDoAvisoDeDescanso = CANAL_ALTO) => ({
  quandoMs, canal, conteudo: { titulo: 'Descanso acabou às 15:34', corpo: 'Próximo: Série 3 de 4 · Supino reto', categoria: 'fim-do-descanso' },
});

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
  N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
});

describe('notificação fixa', () => {
  it('apresenta sticky, sem autoDismiss, sem som, no canal de importância baixa, com os botões da categoria', async () => {
    const u = novoUsuario();
    await aplicarPlanoDeNotificacoes(u, plano());
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(CANAL_DO_TREINO_EM_ANDAMENTO.id, {
      name: CANAL_DO_TREINO_EM_ANDAMENTO.nome, importance: 4, sound: null, enableVibrate: false,
    });
    expect(agendados()).toEqual([{
      identifier: idDaNotificacaoFixa(u),
      content: {
        title: 'Supino reto', body: 'Série 2 de 4\n70 kg × 9', data: { tipo: 'treino-fixa' }, sound: false,
        sticky: true, autoDismiss: false, priority: 'low', categoryIdentifier: 'treino-com-botao',
      },
      trigger: { channelId: CANAL_DO_TREINO_EM_ANDAMENTO.id },
    }]);
  });

  it('sem categoria no conteúdo, não leva botão', async () => {
    await aplicarPlanoDeNotificacoes(novoUsuario(), plano({ fixa: { titulo: 'T', corpo: 'C', categoria: null } }));
    expect(agendados()[0].content.categoryIdentifier).toBeUndefined();
  });

  it('plano.fixa nulo dispensa a notificação (agendada e apresentada) e uma segunda chamada nula não repete', async () => {
    const u = novoUsuario();
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null }));
    // o plano todo é nulo: as duas somem
    expect(cancelados().sort()).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)].sort());
    expect(dispensados().sort()).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)].sort());
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    jest.clearAllMocks();
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null }));
    expect(N.dismissNotificationAsync).not.toHaveBeenCalled();
  });

  it('só reapresenta quando o conteúdo muda; forcar reapresenta o igual', async () => {
    const u = novoUsuario();
    await aplicarPlanoDeNotificacoes(u, plano());
    await aplicarPlanoDeNotificacoes(u, plano());
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: { titulo: 'Supino reto', corpo: 'Série 3 de 4', categoria: null } }));
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: { titulo: 'Supino reto', corpo: 'Série 3 de 4', categoria: null } }), { forcar: true });
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  });

  it('cada usuário tem a sua memória', async () => {
    const a = novoUsuario();
    const b = novoUsuario();
    await aplicarPlanoDeNotificacoes(a, plano());
    await aplicarPlanoDeNotificacoes(b, plano());
    expect(agendados().map((p) => p.identifier)).toEqual([idDaNotificacaoFixa(a), idDaNotificacaoFixa(b)]);
  });
});

describe('fim do descanso', () => {
  it('agenda para a data, no canal do aviso (criado só ele), com o botão de próxima série e +30 s', async () => {
    const u = novoUsuario();
    const quando = em(60_000);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null, fim: comFim(quando) }));
    expect(N.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(CANAL_ALTO.id, {
      name: CANAL_ALTO.nome, importance: 6, sound: 'default', enableVibrate: true, vibrationPattern: [0, 250, 120, 250],
    });
    expect(agendados()).toEqual([{
      identifier: idDoAvisoDeDescanso(u),
      content: {
        title: 'Descanso acabou às 15:34', body: 'Próximo: Série 3 de 4 · Supino reto', data: { tipo: 'treino-fim-do-descanso' },
        // `sound: false` sem vibração faria o expo-notifications chamar setSilent (sem som, vibração nem pop-up, por cima do canal)
        sound: true, vibrate: [0, 250, 120, 250], categoryIdentifier: 'fim-do-descanso',
      },
      trigger: { type: 'date', date: new Date(quando), channelId: CANAL_ALTO.id },
    }]);
  });

  it('canal de importância padrão, sem som e sem vibração: o canal silencia, o conteúdo não (nunca cai em setSilent)', async () => {
    await aplicarPlanoDeNotificacoes(novoUsuario(), plano({ fixa: null, fim: comFim(em(60_000), CANAL_BARRA_MUDO) }));
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(CANAL_BARRA_MUDO.id, {
      name: CANAL_BARRA_MUDO.nome, importance: 5, sound: null, enableVibrate: false, vibrationPattern: undefined,
    });
    const conteudo = agendados()[0].content as { sound?: unknown; vibrate?: unknown };
    expect(conteudo.sound).toBe(true);
    expect(conteudo.vibrate).toBeUndefined();
  });

  it('sem som e com vibração: o conteúdo leva a vibração e não pede som (Android 7, sem canal)', async () => {
    const canal: CanalDoAvisoDeDescanso = { ...CANAL_ALTO, id: 'fim-do-descanso-alta-mudo-media', som: false };
    await aplicarPlanoDeNotificacoes(novoUsuario(), plano({ fixa: null, fim: comFim(em(60_000), canal) }));
    expect(agendados()[0].content).toMatchObject({ sound: false, vibrate: [0, 250, 120, 250] });
  });

  it('reagendar cancela o aviso anterior de mesmo id e agenda de novo; igual não reagenda, forcar reagenda', async () => {
    const u = novoUsuario();
    const quando = em(60_000);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null, fim: comFim(quando) }));
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null, fim: comFim(quando) }));
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null, fim: comFim(quando + 30_000) }));
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    expect(cancelados().filter((id) => id === idDoAvisoDeDescanso(u))).toHaveLength(2);
    await aplicarPlanoDeNotificacoes(u, plano({ fixa: null, fim: comFim(quando + 30_000) }), { forcar: true });
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(3);
  });

  it('plano.fim nulo cancela o aviso agendado (e a fixa não é mexida)', async () => {
    const u = novoUsuario();
    await aplicarPlanoDeNotificacoes(u, plano({ fim: comFim(em(60_000)) }));
    jest.clearAllMocks();
    await aplicarPlanoDeNotificacoes(u, plano({ fim: null }));
    expect(cancelados()).toEqual([idDoAvisoDeDescanso(u)]);
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(dispensados()).toEqual([idDoAvisoDeDescanso(u)]);
  });

  it('data que já passou não agenda nada', async () => {
    await aplicarPlanoDeNotificacoes(novoUsuario(), plano({ fixa: null, fim: comFim(em(-1000)) }));
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  });
});

it('muda só a parte que mudou: o fim novo não reapresenta a fixa igual', async () => {
  const u = novoUsuario();
  await aplicarPlanoDeNotificacoes(u, plano());
  await aplicarPlanoDeNotificacoes(u, plano({ fim: comFim(em(60_000)) }));
  expect(agendados().map((p) => p.identifier)).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)]);
});

it('registra as categorias uma vez por processo, antes de apresentar', async () => {
  let modulo!: typeof import('./notificacoes');
  let notificacoes!: typeof Notifications;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    modulo = require('./notificacoes');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    notificacoes = require('expo-notifications');
  });
  await modulo.aplicarPlanoDeNotificacoes('uc', plano());
  await modulo.aplicarPlanoDeNotificacoes('uc', plano({ fim: comFim(em(60_000)) }));
  await modulo.aplicarPlanoDeNotificacoes('outro', plano(), { forcar: true });
  expect(notificacoes.setNotificationCategoryAsync).toHaveBeenCalledTimes(2);
  expect(notificacoes.setNotificationCategoryAsync).toHaveBeenCalledWith('treino-com-botao', [
    { identifier: 'concluir-serie', buttonTitle: 'Concluir série', options: { opensAppToForeground: true } },
  ]);
  expect(notificacoes.setNotificationCategoryAsync).toHaveBeenCalledWith('fim-do-descanso', [
    { identifier: 'proxima-serie', buttonTitle: 'Próxima série', options: { opensAppToForeground: true } },
    { identifier: 'mais-30', buttonTitle: '+30 s', options: { opensAppToForeground: false } },
  ]);
  const primeiraCategoria = jest.mocked(notificacoes.setNotificationCategoryAsync).mock.invocationCallOrder[0];
  expect(primeiraCategoria).toBeLessThan(jest.mocked(notificacoes.scheduleNotificationAsync).mock.invocationCallOrder[0]);
});

describe('sem permissão do aparelho', () => {
  it('não apresenta nem agenda nada, mas ainda remove o que existia, e depois da permissão apresenta', async () => {
    const u = novoUsuario();
    N.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    await aplicarPlanoDeNotificacoes(u, plano({ fim: comFim(em(60_000)) }));
    expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(dispensados().sort()).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)].sort());
    N.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
    await aplicarPlanoDeNotificacoes(u, plano({ fim: comFim(em(60_000)) }));
    expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });
});

it('removerNotificacoesDoTreino cancela e dispensa as duas e esquece o que foi aplicado', async () => {
  const u = novoUsuario();
  await aplicarPlanoDeNotificacoes(u, plano());
  jest.clearAllMocks();
  await removerNotificacoesDoTreino(u);
  expect(cancelados().sort()).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)].sort());
  expect(dispensados().sort()).toEqual([idDaNotificacaoFixa(u), idDoAvisoDeDescanso(u)].sort());
  await aplicarPlanoDeNotificacoes(u, plano());
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});

it('falha do aparelho não rejeita e a próxima chamada tenta de novo', async () => {
  const u = novoUsuario();
  N.scheduleNotificationAsync.mockRejectedValueOnce(new Error('falhou'));
  await expect(aplicarPlanoDeNotificacoes(u, plano())).resolves.toBeUndefined();
  await aplicarPlanoDeNotificacoes(u, plano());
  expect(N.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});

describe('Expo Go no Android (sem expo-notifications)', () => {
  afterEach(() => { jest.dontMock('expo-constants'); jest.dontMock('react-native'); jest.dontMock('expo-notifications'); });
  it('tudo vira no-op, sem carregar o módulo', async () => {
    let modulo!: typeof import('./notificacoes');
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({
        __esModule: true, default: { executionEnvironment: 'storeClient' }, ExecutionEnvironment: { StoreClient: 'storeClient' },
      }));
      jest.doMock('react-native', () => ({ Platform: { OS: 'android' } }));
      jest.doMock('expo-notifications', () => { throw new Error('módulo não deve ser carregado no Expo Go'); });
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      modulo = require('./notificacoes');
    });
    await expect(modulo.aplicarPlanoDeNotificacoes('u1', plano())).resolves.toBeUndefined();
    await expect(modulo.removerNotificacoesDoTreino('u1')).resolves.toBeUndefined();
    const aoReagir = jest.fn();
    expect(() => modulo.ouvirToqueDoTreino(aoReagir)()).not.toThrow();
  });
});

describe('toque', () => {
  type Ouvinte = (r: Notifications.NotificationResponse) => void;
  const resposta = (acao: string, tipo: string | undefined, id = 'treinos:treino-em-andamento:u1', data = 1000) => ({
    actionIdentifier: acao,
    notification: { date: data, request: { identifier: id, content: { data: tipo ? { tipo } : {} } } },
  }) as unknown as Notifications.NotificationResponse;
  const esperar = () => new Promise<void>((resolver) => setImmediate(resolver));
  const ouvinteRegistrado = () => N.addNotificationResponseReceivedListener.mock.calls[0][0] as Ouvinte;

  it('converte o corpo e os botões e ignora o que não é do treino; limpa a última resposta ao tratar', async () => {
    const recebidas: ReacaoAoToque[] = [];
    const parar = ouvirToqueDoTreino((r) => recebidas.push(r));
    await esperar();
    const ouvinte = ouvinteRegistrado();
    ouvinte(resposta('expo.modules.notifications.actions.DEFAULT', 'treino-fixa'));
    ouvinte(resposta('concluir-serie', 'treino-fixa'));
    ouvinte(resposta('mais-30', 'treino-fim-do-descanso', 'treinos:fim-do-descanso:u1'));
    ouvinte(resposta('expo.modules.notifications.actions.DEFAULT', undefined, 'compromisso'));
    expect(recebidas).toEqual([{ tipo: 'ABRIR_NO_TREINO' }, { tipo: 'ABRIR_NO_TREINO' }, { tipo: 'MAIS_DESCANSO', segundos: 30 }]);
    expect(N.clearLastNotificationResponseAsync).toHaveBeenCalledTimes(3);
    parar();
  });

  it('partida a frio: trata a última resposta uma vez e não de novo se o ouvinte já a tratou', async () => {
    const ultima = resposta('concluir-serie', 'treino-fixa', 'treinos:treino-em-andamento:frio', 5);
    N.getLastNotificationResponseAsync.mockResolvedValueOnce(ultima);
    const recebidas: ReacaoAoToque[] = [];
    const parar = ouvirToqueDoTreino((r) => recebidas.push(r));
    await esperar();
    expect(recebidas).toEqual([{ tipo: 'ABRIR_NO_TREINO' }]);
    parar();
    // a mesma resposta pelas duas vias (ouvinte primeiro): só uma reação
    N.getLastNotificationResponseAsync.mockResolvedValueOnce(ultima);
    const segundas: ReacaoAoToque[] = [];
    const parar2 = ouvirToqueDoTreino((r) => segundas.push(r));
    await esperar();
    expect(segundas).toEqual([]);
    parar2();
  });

  it('o mesmo toque repetido pelo ouvinte vale todas as vezes', async () => {
    const recebidas: ReacaoAoToque[] = [];
    const parar = ouvirToqueDoTreino((r) => recebidas.push(r));
    await esperar();
    const ouvinte = ouvinteRegistrado();
    ouvinte(resposta('expo.modules.notifications.actions.DEFAULT', 'treino-fixa', 'treinos:treino-em-andamento:rep', 9));
    ouvinte(resposta('expo.modules.notifications.actions.DEFAULT', 'treino-fixa', 'treinos:treino-em-andamento:rep', 9));
    expect(recebidas).toHaveLength(2);
    parar();
  });

  it('parar de ouvir remove o ouvinte, mesmo se pedido antes de o módulo carregar', async () => {
    const remover = jest.fn();
    N.addNotificationResponseReceivedListener.mockReturnValueOnce({ remove: remover } as never);
    const parar = ouvirToqueDoTreino(jest.fn());
    await esperar();
    parar();
    expect(remover).toHaveBeenCalledTimes(1);
    jest.clearAllMocks();
    ouvirToqueDoTreino(jest.fn())();
    await esperar();
    expect(N.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  });
});
