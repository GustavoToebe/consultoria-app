import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { definirIntensidadeDaVibracao, vibrar } from './vibrar';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()), notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'leve', Medium: 'media', Heavy: 'forte' }, NotificationFeedbackType: { Success: 'sucesso' },
}));

afterEach(() => {
  definirIntensidadeDaVibracao('MEDIA');
  jest.useRealTimers();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
it('não chama vibração na web', () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  vibrar.leve(); vibrar.sucesso();
  expect(Haptics.impactAsync).not.toHaveBeenCalled();
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
});
it('a intensidade escolhe o estilo: fraca leve, média média, forte pesada', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  definirIntensidadeDaVibracao('FRACA'); vibrar.leve();
  definirIntensidadeDaVibracao('MEDIA'); vibrar.leve();
  definirIntensidadeDaVibracao('FORTE'); vibrar.leve();
  expect((Haptics.impactAsync as jest.Mock).mock.calls.map((c) => c[0])).toEqual(['leve', 'media', 'forte']);
});
it('o sucesso forte vibra três vezes, uma por passo do padrão', () => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  definirIntensidadeDaVibracao('FORTE');
  vibrar.sucesso();
  expect(Haptics.notificationAsync).toHaveBeenCalledWith('sucesso');
  expect(Haptics.impactAsync).not.toHaveBeenCalled();
  jest.advanceTimersByTime(300);
  expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
});
it('sem vibração não vibra, e volta a vibrar ao escolher outra intensidade', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  definirIntensidadeDaVibracao('SEM');
  vibrar.leve(); vibrar.sucesso();
  expect(Haptics.impactAsync).not.toHaveBeenCalled();
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  definirIntensidadeDaVibracao('FRACA');
  vibrar.leve();
  expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
});
