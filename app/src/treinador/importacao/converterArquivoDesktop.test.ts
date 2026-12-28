import { bytesParaBase64, lerArquivoEmBlocosDesktop } from '../../desktop/arquivosDesktop';
import type { ArquivoPendenteImportacao } from '../../desktop/ZonaSoltarArquivos';
import {
  base64ParaBytes,
  converterItemDesktopParaArquivoEscolhido,
  converterItemDesktopParaFile,
  converterItensDesktopParaFiles,
} from './converterArquivoDesktop';

jest.mock('../../desktop/arquivosDesktop', () => {
  const real = jest.requireActual('../../desktop/arquivosDesktop');
  return {
    ...real,
    lerArquivoEmBlocosDesktop: jest.fn(),
  };
});

const lerBlocoMock = lerArquivoEmBlocosDesktop as jest.MockedFunction<typeof lerArquivoEmBlocosDesktop>;

describe('converterArquivoDesktop', () => {
  beforeEach(() => {
    lerBlocoMock.mockReset();
  });

  it('decodifica base64 preservando bytes originais', () => {
    const original = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 65, 66, 67]);
    const codificado = bytesParaBase64(original);
    const decodificado = base64ParaBytes(codificado);
    expect(Array.from(decodificado)).toEqual(Array.from(original));
  });

  it('usa diretamente arquivoWeb quando disponível', async () => {
    const fileWeb = new File(['nome,email\nAna,ana@exemplo.com'], 'alunos.csv', { type: 'text/csv' });
    const item: ArquivoPendenteImportacao = {
      id: 'arq-1',
      nome: 'alunos.csv',
      tamanhoBytes: fileWeb.size,
      extensao: 'csv',
      origem: 'arrastar_soltar',
      arquivoWeb: fileWeb,
    };

    const convertido = await converterItemDesktopParaFile(item);
    expect(convertido).toBe(fileWeb);
    expect(lerBlocoMock).not.toHaveBeenCalled();
  });

  it('lê múltiplos blocos do backend desktop e reconstrói File e ArquivoEscolhido', async () => {
    const parte1 = new Uint8Array([79, 108, 97, 32]); // "Ola "
    const parte2 = new Uint8Array([77, 117, 110, 100, 111]); // "Mundo"

    lerBlocoMock
      .mockResolvedValueOnce({
        dadosBase64: bytesParaBase64(parte1),
        bytesLidos: parte1.length,
        fimDoArquivo: false,
        proximoDeslocamento: parte1.length,
      })
      .mockResolvedValueOnce({
        dadosBase64: bytesParaBase64(parte2),
        bytesLidos: parte2.length,
        fimDoArquivo: true,
        proximoDeslocamento: parte1.length + parte2.length,
      });

    const item: ArquivoPendenteImportacao = {
      id: 'arq-2',
      nome: 'planilha.xlsx',
      tamanhoBytes: 9,
      extensao: 'xlsx',
      origem: 'desktop_nativo',
      arquivoDesktop: {
        arquivoId: 'id-opaco-1',
        nome: 'planilha.xlsx',
        tamanhoBytes: 9,
        extensao: 'xlsx',
      },
    };

    const escolhido = await converterItemDesktopParaArquivoEscolhido(item);
    expect(lerBlocoMock).toHaveBeenCalledTimes(2);
    expect(lerBlocoMock).toHaveBeenNthCalledWith(1, 'id-opaco-1', { deslocamento: 0 });
    expect(lerBlocoMock).toHaveBeenNthCalledWith(2, 'id-opaco-1', { deslocamento: 4 });
    expect(escolhido.nome).toBe('planilha.xlsx');
    expect(escolhido.tamanho).toBe(9);
    expect(escolhido.parte).toBeInstanceOf(File);
    expect((escolhido.parte as File).type).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  });

  it('converte lista de itens mistos em Files', async () => {
    const fileWeb = new File(['a'], 'a.txt', { type: 'text/plain' });
    const lista = await converterItensDesktopParaFiles([
      { id: '1', nome: 'a.txt', origem: 'seletor_web', arquivoWeb: fileWeb },
    ]);
    expect(lista).toEqual([fileWeb]);
  });
});
