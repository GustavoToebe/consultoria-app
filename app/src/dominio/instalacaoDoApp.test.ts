import {
  ofereceBaixarNoComputador,
  apkDaConfiguracao, comoInstalar, dispensaValendo, precisaDaConfiguracao, type AmbienteDaInstalacao,
} from './instalacaoDoApp';

const UA = {
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  chromeIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1',
  // iPadOS 13+ se apresenta como Mac: só o toque diz que é iPad.
  safariIpad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  safariMac17: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  safariMac16: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
};

const amb = (o: Partial<AmbienteDaInstalacao>): AmbienteDaInstalacao => ({
  userAgent: UA.chromeWindows, toquesMaximos: 0, instalado: false, temPrompt: false, publico: 'treinador', apk: null, ...o,
});

describe('comoInstalar', () => {
  it('Chrome e Edge: instalação em um clique só com o beforeinstallprompt guardado', () => {
    expect(comoInstalar(amb({ temPrompt: true }))).toEqual({ tipo: 'prompt' });
    expect(comoInstalar(amb({ userAgent: UA.edgeWindows, temPrompt: true }))).toEqual({ tipo: 'prompt' });
    expect(comoInstalar(amb({}))).toEqual({ tipo: 'nada' });
  });

  it('já instalado (standalone): nada, nem com o prompt', () => {
    expect(comoInstalar(amb({ instalado: true, temPrompt: true }))).toEqual({ tipo: 'nada' });
    expect(comoInstalar(amb({ userAgent: UA.safariIphone, instalado: true }))).toEqual({ tipo: 'nada' });
  });

  it('Safari no iPhone e no iPad (que se apresenta como Mac, com toque): passos do Compartilhar', () => {
    expect(comoInstalar(amb({ userAgent: UA.safariIphone, toquesMaximos: 5 }))).toEqual({ tipo: 'ios' });
    expect(comoInstalar(amb({ userAgent: UA.safariIpad, toquesMaximos: 5 }))).toEqual({ tipo: 'ios' });
  });

  it('outros navegadores no iPhone: nada', () => {
    expect(comoInstalar(amb({ userAgent: UA.chromeIphone, toquesMaximos: 5 }))).toEqual({ tipo: 'nada' });
  });

  it('Safari 17+ no Mac: Adicionar ao Dock; Safari 16, Chrome e Firefox no Mac: nada', () => {
    expect(comoInstalar(amb({ userAgent: UA.safariMac17 }))).toEqual({ tipo: 'mac' });
    expect(comoInstalar(amb({ userAgent: UA.safariMac16 }))).toEqual({ tipo: 'nada' });
    expect(comoInstalar(amb({ userAgent: UA.chromeMac }))).toEqual({ tipo: 'nada' });
    expect(comoInstalar(amb({ userAgent: UA.firefoxMac }))).toEqual({ tipo: 'nada' });
    // Chrome no Mac com o prompt instala em um clique, como no Windows.
    expect(comoInstalar(amb({ userAgent: UA.chromeMac, temPrompt: true }))).toEqual({ tipo: 'prompt' });
  });

  it('aluno no Android com APK: leva ao APK e não oferece o PWA', () => {
    const url = 'https://overtraining.app/apk/overtraining.apk';
    expect(comoInstalar(amb({ userAgent: UA.chromeAndroid, publico: 'aluno', temPrompt: true, apk: url }))).toEqual({ tipo: 'apk', url });
  });

  it('aluno no Android sem APK: o PWA; com a configuração ainda chegando: nada (sem trocar o cartão depois)', () => {
    expect(comoInstalar(amb({ userAgent: UA.chromeAndroid, publico: 'aluno', temPrompt: true, apk: null }))).toEqual({ tipo: 'prompt' });
    expect(comoInstalar(amb({ userAgent: UA.chromeAndroid, publico: 'aluno', temPrompt: true, apk: undefined }))).toEqual({ tipo: 'nada' });
  });

  it('treinador no Android nunca é desviado ao APK', () => {
    expect(comoInstalar(amb({ userAgent: UA.chromeAndroid, publico: 'treinador', temPrompt: true, apk: 'https://x.test/a.apk' }))).toEqual({ tipo: 'prompt' });
  });
});

describe('precisaDaConfiguracao', () => {
  it('só o aluno no Android, fora do app instalado', () => {
    expect(precisaDaConfiguracao({ userAgent: UA.chromeAndroid, publico: 'aluno', instalado: false })).toBe(true);
    expect(precisaDaConfiguracao({ userAgent: UA.chromeAndroid, publico: 'aluno', instalado: true })).toBe(false);
    expect(precisaDaConfiguracao({ userAgent: UA.chromeAndroid, publico: 'treinador', instalado: false })).toBe(false);
    expect(precisaDaConfiguracao({ userAgent: UA.safariIphone, publico: 'aluno', instalado: false })).toBe(false);
  });
});

describe('apkDaConfiguracao', () => {
  it('aceita só https e ignora o campo ausente', () => {
    expect(apkDaConfiguracao({ androidApkUrl: 'https://overtraining.app/a.apk' })).toBe('https://overtraining.app/a.apk');
    expect(apkDaConfiguracao({ verificacaoHumana: false })).toBeNull();
    expect(apkDaConfiguracao({ androidApkUrl: 'http://overtraining.app/a.apk' })).toBeNull();
    expect(apkDaConfiguracao({ androidApkUrl: 'javascript:alert(1)' })).toBeNull();
    expect(apkDaConfiguracao({ androidApkUrl: 'não é url' })).toBeNull();
    expect(apkDaConfiguracao({ androidApkUrl: null })).toBeNull();
    expect(apkDaConfiguracao(undefined)).toBeNull();
  });
});

describe('dispensaValendo ("Agora não" por 30 dias)', () => {
  const dia = 24 * 60 * 60 * 1000;
  const agora = Date.UTC(2026, 11, 14, 12);
  it('vale até 30 dias e cai depois', () => {
    expect(dispensaValendo(String(agora - 29 * dia), agora)).toBe(true);
    expect(dispensaValendo(String(agora - 31 * dia), agora)).toBe(false);
  });
  it('nada gravado, valor ilegível ou no futuro: o cartão volta', () => {
    expect(dispensaValendo(null, agora)).toBe(false);
    expect(dispensaValendo('abc', agora)).toBe(false);
    expect(dispensaValendo(String(agora + dia), agora)).toBe(false);
  });
});

it('o aplicativo de computador só se oferece no Windows e no Mac, nunca no celular ou no iPad', () => {
  expect(ofereceBaixarNoComputador('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)).toBe(true);
  expect(ofereceBaixarNoComputador('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(true);
  expect(ofereceBaixarNoComputador('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(false);
  expect(ofereceBaixarNoComputador('Mozilla/5.0 (Linux; Android 15)', 5)).toBe(false);
  expect(ofereceBaixarNoComputador('Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 5)).toBe(false);
});
