describe('versaoDoCliente', () => {
  const em = (os: string, updates: () => unknown) => {
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    jest.doMock('expo-updates', updates);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('./versaoDoCliente') as typeof import('./versaoDoCliente')).versaoDoCliente();
  };
  const criada = new Date('2026-12-28T17:57:42.123Z');

  afterEach(() => jest.resetModules());

  it('manda tipo, versão que cresce e runtime no Android e no iOS', () => {
    expect(em('android', () => ({ createdAt: criada, runtimeVersion: 'abc123' }))).toBe('android/202612281757/abc123');
    expect(em('ios', () => ({ createdAt: criada, runtimeVersion: null }))).toBe('ios/202612281757');
  });

  it('sem saber a versão manda só o tipo, para a API não contar como APK antigo', () => {
    expect(em('android', () => ({ createdAt: null, runtimeVersion: null }))).toBe('android');
    expect(em('android', () => { throw new Error('sem módulo nativo'); })).toBe('android');
  });

  it('na web lê a meta do build e, sem ela, não manda nada', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const comMeta = (content: string | null) => Object.defineProperty(globalThis, 'document', {
      configurable: true, value: { querySelector: () => (content ? { getAttribute: () => content } : null) },
    });
    comMeta('202612281757');
    expect(em('web', () => ({}))).toBe('web/202612281757');
    comMeta(null);
    expect(em('web', () => ({}))).toBeNull();
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete (globalThis as { document?: unknown }).document;
  });
});
