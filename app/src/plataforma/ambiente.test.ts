import { ehDesktop, emAmbienteDesktopOuFlag, sistemaDesktop } from './ambiente';

describe('plataforma/ambiente', () => {
  const originalEnv = process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP;
  const globalObj = globalThis as Record<string, unknown>;
  const originalWindow = globalObj.window;
  const originalNavigator = globalObj.navigator;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP;
    } else {
      process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP = originalEnv;
    }
    globalObj.window = originalWindow;
    globalObj.navigator = originalNavigator;
  });

  it('detecta ehDesktop corretamente quando __TAURI_INTERNALS__ está presente ou ausente', () => {
    globalObj.window = {};
    expect(ehDesktop()).toBe(false);

    globalObj.window = { __TAURI_INTERNALS__: { invoke: jest.fn() } };
    expect(ehDesktop()).toBe(true);

    globalObj.window = { __TAURI_INTERNALS__: undefined };
    expect(ehDesktop()).toBe(false);
  });

  it('identifica Windows, macOS e outros sistemas operacionais', () => {
    globalObj.navigator = { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
    expect(sistemaDesktop()).toBe('windows');

    globalObj.navigator = { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)' };
    expect(sistemaDesktop()).toBe('macos');

    globalObj.navigator = { platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' };
    expect(sistemaDesktop()).toBe('outro');
  });

  it('respeita a flag EXPO_PUBLIC_AMBIENTE_DESKTOP em emAmbienteDesktopOuFlag', () => {
    globalObj.window = {};
    delete process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP;
    expect(emAmbienteDesktopOuFlag()).toBe(false);

    process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP = '1';
    expect(emAmbienteDesktopOuFlag()).toBe(true);

    delete process.env.EXPO_PUBLIC_AMBIENTE_DESKTOP;
    globalObj.window = { __TAURI_INTERNALS__: { invoke: jest.fn() } };
    expect(emAmbienteDesktopOuFlag()).toBe(true);
  });
});
