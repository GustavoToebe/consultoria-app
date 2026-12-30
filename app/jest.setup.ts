// Mock distribuído com o Reanimated instalado; não carrega os módulos nativos no Jest.
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
// O `useCarregar` (volta ao app) importa o NetInfo, que exige o módulo nativo. Funções simples (um `resetAllMocks` não as
// apaga) e `fetch` recusando, como sem o módulo: o `api/cliente` segue tratando como sem rede.
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => undefined, fetch: () => Promise.reject(new Error('sem módulo nativo no Jest')) },
}));

