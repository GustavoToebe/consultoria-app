const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');

const config = getDefaultConfig(__dirname);
// O Metro não faz tree-shaking: o pacote do lucide inteiro (~1,7 MB) entrava no bundle. O barrel gerado (`node scripts/icones-lucide.cjs`) só leva os usados.
const LUCIDE_USADOS = path.join(__dirname, 'src/ui/lucideUsados.ts');
const resolverDoExpo = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexto, nome, plataforma) =>
  nome === 'lucide-react-native'
    ? { type: 'sourceFile', filePath: LUCIDE_USADOS }
    : (resolverDoExpo ?? contexto.resolveRequest)(contexto, nome, plataforma);

module.exports = withUniwindConfig(config, { cssEntryFile: './global.css', dtsFile: './src/uniwind-types.d.ts' });
