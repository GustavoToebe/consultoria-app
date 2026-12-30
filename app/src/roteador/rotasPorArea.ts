import { areaDaRota, areaDoEndereco } from './areaDaRota';
import { carregarArea, registrarArea, telasDaArea, ultimaArea, type ModuloDaRota } from './areas';
import { buscarComum } from './pedacoComum';
import { telaDaArea } from './TelaDaArea';

/**
 * Entra no lugar do `expo-router/_ctx` na exportação da web (`metro.config.js`). O original põe as ~120 telas num arquivo só;
 * o `asyncRoutes` do Expo Router separa por tela, mas junta num "comum" de 10 MB tudo o que duas telas usam. Aqui a divisão é
 * por área: quem é aluno não baixa o painel do treinador, e a área vem inteira (o aluno usa sem internet).
 */
const iniciais = require.context('../app', true, /^\.\/(?:\(entrada\)\/.*|_layout|index|entrar|\+not-found)\.tsx$/);

registrarArea('aluno', () => buscarComum('aluno').then(() => import('./areas/aluno')).then((m) => m.telas));
registrarArea('treinador', () => buscarComum('treinador').then(() => import('./areas/treinador')).then((m) => m.telas));
registrarArea('publicas', () => buscarComum('publicas').then(() => import('./areas/publicas')).then((m) => m.telas));

// Lista de todos os arquivos de rota, escrita pelo `metro.config.js`: o roteador precisa dos nomes sem carregar as telas.
const arquivos: string[] = require('../../.expo/rotas-da-web.json');

const adiantada = typeof window === 'undefined' ? null : areaDoEndereco(window.location.pathname, ultimaArea());
if (adiantada) void carregarArea(adiantada);

const guardadas = new Map<string, ModuloDaRota>();

function rota(arquivo: string): ModuloDaRota {
  const area = areaDaRota(arquivo);
  if (!area) return iniciais(arquivo);
  const carregadas = telasDaArea(area);
  if (carregadas) return carregadas(arquivo);
  const guardada = guardadas.get(arquivo) ?? { default: telaDaArea(area, arquivo) };
  guardadas.set(arquivo, guardada);
  return guardada;
}

export const ctx = Object.assign(rota, {
  keys: () => arquivos,
  resolve: (arquivo: string) => arquivo,
  id: 'rotas-por-area',
});
