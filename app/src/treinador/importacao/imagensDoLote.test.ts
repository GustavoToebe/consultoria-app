import * as ImagePicker from 'expo-image-picker';

import { apagarTemporaria } from '../../aluno/atualizacao/fotos/fotosLocais';
import { prepararFoto } from '../../aluno/atualizacao/fotos/prepararFoto';
import { MENSAGEM_IMAGEM_NAO_CONVERTIDA } from '../../dominio/importacaoAssistida';
import { converterParaJpg, escolherDaGaleria } from './imagensDoLote';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: { manipulate: () => ({ renderAsync: async () => ({ width: 1170, height: 2532 }) }) } }));
jest.mock('../../aluno/atualizacao/fotos/fotosLocais', () => ({ apagarTemporaria: jest.fn(async () => undefined) }));
jest.mock('../../aluno/atualizacao/fotos/prepararFoto', () => ({ prepararFoto: jest.fn(), FotoRecusada: class extends Error {} }));

test('galeria: pede várias na ordem tocada, até as vagas, e dá nome a quem veio sem', async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///a', fileName: null, fileSize: 10, mimeType: 'image/png' }, { uri: 'file:///b', fileName: 'IMG_2.HEIC', fileSize: 20, mimeType: 'image/heic' }],
  });
  const escolhidas = await escolherDaGaleria(7);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsMultipleSelection: true, selectionLimit: 7, orderedSelection: true }));
  expect(escolhidas.map((e) => e.nome)).toEqual(['imagem-1.png', 'IMG_2.HEIC']);
});

test('conversão no celular: JPG até 900 KB e a cópia do seletor apagada; o que não abre volta com a falha', async () => {
  const origem = { nome: 'IMG_2.HEIC', tamanho: 20, parte: { uri: 'file:///b', name: 'IMG_2.HEIC', type: 'image/heic' } };
  (prepararFoto as jest.Mock).mockResolvedValueOnce({ uri: 'file:///novo', bytes: 500, arquivo: null });
  await expect(converterParaJpg(origem)).resolves.toEqual({ nome: 'IMG_2.jpg', tamanho: 500, parte: { uri: 'file:///novo', name: 'IMG_2.jpg', type: 'image/jpeg' } });
  expect(prepararFoto).toHaveBeenCalledWith(expect.anything(), 1170, 2532, { lados: [4096, 2560, 2048], bytesMaximo: 900 * 1024 });
  expect(apagarTemporaria).toHaveBeenCalledWith('file:///b');
  (prepararFoto as jest.Mock).mockRejectedValueOnce(new Error('x'));
  await expect(converterParaJpg(origem)).resolves.toEqual({ ...origem, falha: MENSAGEM_IMAGEM_NAO_CONVERTIDA });
});
