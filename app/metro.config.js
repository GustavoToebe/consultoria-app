const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);
// O Metro não faz tree-shaking: o pacote do lucide inteiro (~1,7 MB) entrava no bundle. O barrel gerado (`node scripts/icones-lucide.cjs`) só leva os usados.
const LUCIDE_USADOS = path.join(__dirname, 'src/ui/lucideUsados.ts');
// decode-uri-component só ESM: ver src/lib/decodeUriComponent.js.
const DECODE_URI = path.join(__dirname, 'src/lib/decodeUriComponent.js');
const TROCAS = { 'lucide-react-native': LUCIDE_USADOS, 'decode-uri-component': DECODE_URI };
const resolverDoExpo = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexto, nome, plataforma) =>
  Object.hasOwn(TROCAS, nome)
    ? { type: 'sourceFile', filePath: TROCAS[nome] }
    : (resolverDoExpo ?? contexto.resolveRequest)(contexto, nome, plataforma);

module.exports = withUniwindConfig(config, { cssEntryFile: './global.css', dtsFile: './src/uniwind-types.d.ts' });
