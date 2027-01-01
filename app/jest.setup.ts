// Mock distribuído com o Reanimated instalado; não carrega os módulos nativos no Jest.
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => jest.requireActual('react-native-reanimated/mock'));
// O `useCarregar` (volta ao app) importa o NetInfo, que exige o módulo nativo. Funções simples (um `resetAllMocks` não as
// apaga) e `fetch` recusando, como sem o módulo: o `api/cliente` segue tratando como sem rede.
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => undefined, fetch: () => Promise.reject(new Error('sem módulo nativo no Jest')) },
}));
// O WebView (player do vídeo, no treino) exige o módulo nativo ao carregar. Quem testa o WebView troca por um próprio.
jest.mock('react-native-webview', () => ({ WebView: () => null }));
// O player de arquivo (vídeo do treinador, no treino) também exige o módulo nativo ao carregar.
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({}), VideoView: () => null }));
