import { Platform } from 'react-native';

import type { NotificacaoAoVivo } from '../../dominio/treinoForaDoApp';
import { mostrarFixaNativa, NOME_DO_MODULO, ouvirToqueNativo, removerFixaNativa } from './nativo';

const mockRequerer = jest.fn();

// A fábrica lê `mockRequerer` só na chamada: o jest.mock sobe acima da constante.
jest.mock('expo', () => ({ requireOptionalNativeModule: (nome: string) => mockRequerer(nome) }));

const naPlataforma = (os: typeof Platform.OS) => jest.replaceProperty(Platform, 'OS', os);

const NOTIFICACAO: NotificacaoAoVivo = {
  modo: 'SERIE', titulo: 'Treino A', selo: 'Série 2 de 7', exercicio: 'Supino reto · 50 kg × 10', inicioDoTreinoMs: 1_000, descansoTerminaEmMs: null,
  volume: '1.000 kg', corDeDestaque: '#E10600', botoes: { concluirSerie: true, ajustarDescanso: false }, descricao: 'Treino em andamento.', promover: false, aoTerminar: null,
};

describe('módulo nativo da notificação do treino', () => {
  let nativo: { mostrar: jest.Mock; remover: jest.Mock; acaoDeAbertura: jest.Mock; addListener: jest.Mock };
  let parar: jest.Mock;

  beforeEach(() => {
    naPlataforma('android');
    parar = jest.fn();
    nativo = { mostrar: jest.fn(), remover: jest.fn(), acaoDeAbertura: jest.fn(() => null), addListener: jest.fn(() => ({ remove: parar })) };
    mockRequerer.mockReset().mockReturnValue(nativo);
  });
  afterEach(() => jest.restoreAllMocks());

  it('manda o JSON da notificação ao módulo certo', () => {
    expect(mostrarFixaNativa(NOTIFICACAO)).toBe(true);
    expect(mockRequerer).toHaveBeenCalledWith(NOME_DO_MODULO);
    expect(JSON.parse(nativo.mostrar.mock.calls[0]![0])).toEqual(NOTIFICACAO);
  });

  it('sem o módulo (Expo Go), fora do Android ou com falha do nativo, nada quebra', () => {
    mockRequerer.mockReturnValue(null);
    expect(mostrarFixaNativa(NOTIFICACAO)).toBe(false);
    expect(() => removerFixaNativa()).not.toThrow();
    expect(ouvirToqueNativo(jest.fn())()).toBeUndefined();

    mockRequerer.mockReturnValue(nativo);
    naPlataforma('ios');
    expect(mostrarFixaNativa(NOTIFICACAO)).toBe(false);
    expect(nativo.mostrar).not.toHaveBeenCalled();

    naPlataforma('android');
    nativo.mostrar.mockImplementation(() => { throw new Error('recusou'); });
    nativo.remover.mockImplementation(() => { throw new Error('recusou'); });
    expect(mostrarFixaNativa(NOTIFICACAO)).toBe(false);
    expect(() => removerFixaNativa()).not.toThrow();
  });

  it('remover chama o módulo', () => {
    removerFixaNativa();
    expect(nativo.remover).toHaveBeenCalledTimes(1);
  });

  it('entrega o toque que chega com o app vivo e o que abriu o app a frio, e para de ouvir', () => {
    nativo.acaoDeAbertura.mockReturnValue('concluir-serie');
    const aoTocar = jest.fn();
    const parou = ouvirToqueNativo(aoTocar);
    expect(aoTocar).toHaveBeenCalledWith('concluir-serie');

    const ouvinte = nativo.addListener.mock.calls[0]![1] as (e: { acao: string }) => void;
    ouvinte({ acao: 'mais-15' });
    expect(aoTocar).toHaveBeenLastCalledWith('mais-15');

    parou();
    expect(parar).toHaveBeenCalledTimes(1);
  });
});
