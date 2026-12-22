import * as ImagePicker from 'expo-image-picker';

import { escolherFoto, FotoRecusada, MENSAGEM_SEM_CAMERA } from './prepararFoto';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
jest.mock('./fotosLocais', () => ({ apagarTemporaria: jest.fn() }));
jest.mock('./abrirNoNavegador', () => ({ abrirNoNavegador: jest.fn() }));

const picker = jest.mocked(ImagePicker);

describe('câmera: a permissão só é pedida ao tocar (21/12)', () => {
  afterEach(() => jest.clearAllMocks());

  it('negada: recusa com o motivo "permissao" e a mensagem da tela, sem abrir a câmera', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false } as ImagePicker.CameraPermissionResponse);
    const erro = await escolherFoto('camera').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FotoRecusada);
    expect((erro as FotoRecusada).motivo).toBe('permissao');
    expect((erro as FotoRecusada).message).toBe(MENSAGEM_SEM_CAMERA);
    expect(MENSAGEM_SEM_CAMERA).toBe('Sem acesso à câmera. Libere nas configurações do aparelho.');
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it('a galeria não pede a permissão da câmera', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(escolherFoto('galeria')).resolves.toBeNull();
    expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it('a câmera pede sem EXIF (exif: false), como a galeria', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true } as ImagePicker.CameraPermissionResponse);
    picker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(escolherFoto('camera')).resolves.toBeNull();
    expect(picker.launchCameraAsync).toHaveBeenCalledWith(expect.objectContaining({ exif: false }));
  });
});
