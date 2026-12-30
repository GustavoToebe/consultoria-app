const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);
// O Metro não faz tree-shaking: o pacote do lucide inteiro (~1,7 MB) entrava no bundle. O barrel gerado (`node scripts/icones-lucide.cjs`) só leva os usados.
const LUCIDE_USADOS = path.join(__dirname, 'src/ui/lucideUsados.ts');
// decode-uri-component só ESM: ver src/lib/decodeUriComponent.js.
const DECODE_URI = path.join(__dirname, 'src/lib/decodeUriComponent.js');
const TROCAS = { 'lucide-react-native': LUCIDE_USADOS, 'decode-uri-component': DECODE_URI };

// Web exportada em pedaços por área (aluno, treinador, páginas públicas): ver src/roteador/rotasPorArea.ts. Só na exportação da
// web; no celular e no modo de desenvolvimento valem as rotas do Expo Router. A lista de arquivos sai daqui, a cada exportação.
const ROTAS_POR_AREA = path.join(__dirname, 'src/roteador/rotasPorArea.ts');
const LISTA_DE_ROTAS = path.join(__dirname, '.expo/rotas-da-web.json');
const PASTA_DAS_ROTAS = path.join(__dirname, 'src/app');
const rotas = fs
  .readdirSync(PASTA_DAS_ROTAS, { recursive: true })
  .map((arquivo) => './' + String(arquivo).split(path.sep).join('/'))
  .filter((arquivo) => arquivo.endsWith('.tsx'))
  .sort();
const conteudoDaLista = JSON.stringify(rotas);
if (!fs.existsSync(LISTA_DE_ROTAS) || fs.readFileSync(LISTA_DE_ROTAS, 'utf8') !== conteudoDaLista) {
  fs.mkdirSync(path.dirname(LISTA_DE_ROTAS), { recursive: true });
  fs.writeFileSync(LISTA_DE_ROTAS, conteudoDaLista, 'utf8');
}

const resolverDoExpo = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexto, nome, plataforma) => {
  if (nome === 'expo-router/_ctx' && plataforma === 'web' && !contexto.dev) {
    return { type: 'sourceFile', filePath: ROTAS_POR_AREA };
  }
  return Object.hasOwn(TROCAS, nome)
    ? { type: 'sourceFile', filePath: TROCAS[nome] }
    : (resolverDoExpo ?? contexto.resolveRequest)(contexto, nome, plataforma);
};

module.exports = withUniwindConfig(config, { cssEntryFile: './global.css', dtsFile: './src/uniwind-types.d.ts' });
