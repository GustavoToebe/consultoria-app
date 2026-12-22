import { blocoExif } from '../../e2e/exif-ficticio';
import { dataOriginalDaFoto } from './dataDaFoto';

describe('data original da foto (lida no aparelho)', () => {
  it('JPEG, nas duas ordens de bytes', () => {
    for (const pequeno of [true, false]) {
      const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 80, ...blocoExif('2023:02:10 07:32:00', { pequeno }), 0xff, 0xd9]);
      expect(dataOriginalDaFoto(jpeg)).toBe('2023-02-10');
    }
  });

  it('HEIC: a palavra "Exif" do índice não engana; vale o bloco com cabeçalho', () => {
    const indice = [0x45, 0x78, 0x69, 0x66, 0, 0, 0, 0, 0x15];
    expect(dataOriginalDaFoto(new Uint8Array([...indice, ...Array(40).fill(7), ...blocoExif('2024:07:20 18:00:00')]))).toBe('2024-07-20');
  });

  it('sem a data de quando foi tirada, usa a de digitalização; a de alteração não', () => {
    expect(dataOriginalDaFoto(new Uint8Array(blocoExif('2022:01:05 10:00:00', { codigo: 0x9004 })))).toBe('2022-01-05');
    expect(dataOriginalDaFoto(new Uint8Array(blocoExif('2022:01:05 10:00:00', { codigo: 0x0132 })))).toBeNull();
  });

  it('sem Exif, com data zerada, em branco ou bloco cortado: nada', () => {
    expect(dataOriginalDaFoto(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
    expect(dataOriginalDaFoto(new Uint8Array(blocoExif('0000:00:00 00:00:00')))).toBeNull();
    expect(dataOriginalDaFoto(new Uint8Array(blocoExif('')))).toBeNull();
    const inteiro = blocoExif('2023:02:10 07:32:00');
    for (let n = 0; n < inteiro.length - 20; n++) expect(dataOriginalDaFoto(new Uint8Array(inteiro.slice(0, n)))).toBeNull();
  });
});
