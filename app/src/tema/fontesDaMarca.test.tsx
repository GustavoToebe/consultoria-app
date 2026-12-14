import * as Font from 'expo-font';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { carregarFamilia, useFamiliaCarregada } from './fontesDaMarca';
import { fontes } from './tokens';

jest.mock('expo-font', () => {
  const carregadas = new Set<string>();
  return {
    isLoaded: jest.fn((f: string) => carregadas.has(f)),
    loadAsync: jest.fn(async (mapa: Record<string, unknown>) => {
      for (const f of Object.keys(mapa)) carregadas.add(f);
    }),
  };
});

function Nome({ familia }: { familia?: string }) {
  return <Text>{useFamiliaCarregada(familia) ?? 'nenhuma'}</Text>;
}

const texto = (r: ReactTestRenderer) => r.root.findByType(Text).props.children as string;

async function montar(familia?: string) {
  let r!: ReactTestRenderer;
  await act(async () => {
    r = create(<Nome familia={familia} />);
  });
  return r;
}

describe('fontes do nome da marca sob demanda', () => {
  beforeEach(() => jest.mocked(Font.loadAsync).mockClear());

  it('mostra a Geist em negrito enquanto a fonte de estilo carrega e troca quando ela chega', async () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Nome familia={fontes.metal} />);
    });
    expect(texto(r)).toBe(fontes.negrito);
    await act(async () => {});
    expect(texto(r)).toBe(fontes.metal);
    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
  });

  it('a Geist e a ausência de família passam direto, sem carregar nada', async () => {
    expect(texto(await montar(fontes.negrito))).toBe(fontes.negrito);
    expect(texto(await montar())).toBe('nenhuma');
    expect(Font.loadAsync).not.toHaveBeenCalled();
  });

  it('fonte já carregada não é pedida de novo', async () => {
    await carregarFamilia(fontes.bloco);
    await carregarFamilia(fontes.bloco);
    expect(Font.loadAsync).toHaveBeenCalledTimes(1);
  });

  it('falha ao carregar não estoura e o nome fica na Geist', async () => {
    jest.mocked(Font.loadAsync).mockRejectedValueOnce(new Error('rede'));
    const r = await montar(fontes.gotica);
    expect(texto(r)).toBe(fontes.negrito);
  });
});
