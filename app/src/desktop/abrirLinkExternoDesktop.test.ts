import { Linking } from 'react-native';

import { abrirLinkExterno } from '../ui/abrirLinkExterno';

let mockEhDesktop = false;
const mockInvocarComandoDesktop = jest.fn();

jest.mock('../plataforma/ambiente', () => ({
  ehDesktop: () => mockEhDesktop,
}));

jest.mock('../plataforma/ponteDesktop', () => ({
  invocarComandoDesktop: (...args: unknown[]) => mockInvocarComandoDesktop(...args),
}));

describe('desktop/abrirLinkExterno', () => {
  let openUrlSpy: jest.SpyInstance;

  beforeEach(() => {
    mockEhDesktop = false;
    mockInvocarComandoDesktop.mockReset();
    openUrlSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    openUrlSpy.mockRestore();
  });

  it('no desktop abre links https:// via comando nativo sistema_abrir_link_externo', async () => {
    mockEhDesktop = true;
    mockInvocarComandoDesktop.mockResolvedValueOnce(undefined);

    const ok = await abrirLinkExterno('https://overtraining.app/ajuda');

    expect(ok).toBe(true);
    expect(mockInvocarComandoDesktop).toHaveBeenCalledWith('sistema_abrir_link_externo', {
      url: 'https://overtraining.app/ajuda',
    });
    expect(openUrlSpy).not.toHaveBeenCalled();
  });

  it('no desktop faz fallback seguro para Linking.openURL se o comando nativo falhar', async () => {
    mockEhDesktop = true;
    mockInvocarComandoDesktop.mockRejectedValueOnce(new Error('Comando indisponível'));

    const ok = await abrirLinkExterno('https://overtraining.app/suporte');

    expect(ok).toBe(true);
    expect(mockInvocarComandoDesktop).toHaveBeenCalledWith('sistema_abrir_link_externo', {
      url: 'https://overtraining.app/suporte',
    });
    expect(openUrlSpy).toHaveBeenCalledWith('https://overtraining.app/suporte');
  });

  it('fora do desktop preserva o comportamento padrão usando Linking.openURL sem invocar ponte desktop', async () => {
    mockEhDesktop = false;

    const ok = await abrirLinkExterno('https://overtraining.app');

    expect(ok).toBe(true);
    expect(mockInvocarComandoDesktop).not.toHaveBeenCalled();
    expect(openUrlSpy).toHaveBeenCalledWith('https://overtraining.app');
  });

  it('recusa URLs inseguras ou não-https sem chamar ponte desktop nem Linking', async () => {
    mockEhDesktop = true;

    expect(await abrirLinkExterno('http://exemplo.com')).toBe(false);
    expect(await abrirLinkExterno('javascript:alert(1)')).toBe(false);
    expect(await abrirLinkExterno('')).toBe(false);
    expect(mockInvocarComandoDesktop).not.toHaveBeenCalled();
    expect(openUrlSpy).not.toHaveBeenCalled();
  });
});
