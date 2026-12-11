import pacote from '../package.json';

// Os "scripts" do package.json entram no fingerprint do EAS: mudar a lista muda a runtimeVersion e a OTA
// deixa de servir ao APK instalado (aconteceu em 11/12 com novidades:gerar). Script novo: rode com `node scripts/…`.
describe('scripts do package.json', () => {
  it('continuam os mesmos do APK em uso', () => {
    expect(pacote.scripts).toEqual({
      start: 'expo start',
      web: 'expo start --web',
      android: 'expo start --android',
      ios: 'expo start --ios',
      lint: 'expo lint',
      typecheck: 'tsc --noEmit',
      test: 'jest',
      'export:web': 'expo export --platform web',
      e2e: 'playwright test',
    });
  });
});
