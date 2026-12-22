/**
 * A data em que a foto foi tirada, lida dos bytes do arquivo original NO APARELHO (fotos antigas, 22/12), antes de a foto ser
 * reduzida e perder os metadados. Procura o bloco Exif de JPEG e de HEIC e devolve só o dia (`AAAA-MM-DD`): local (GPS),
 * aparelho e o resto do Exif nem são lidos. Pura: não guarda, não envia e não escreve em log.
 */
const MARCA = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
const PONTEIRO_DO_EXIF = 0x8769;
/** Quando foi tirada; na falta, quando foi digitalizada. A data de alteração (0x0132) não serve: é a da edição. */
const DATAS = [0x9003, 0x9004];

export function dataOriginalDaFoto(bytes: Uint8Array): string | null {
  for (let i = bytes.indexOf(MARCA[0]); i !== -1; i = bytes.indexOf(MARCA[0], i + 1)) {
    if (!MARCA.every((b, j) => bytes[i + j] === b)) continue;
    const data = dataDoTiff(bytes.subarray(i + MARCA.length));
    // Na HEIC a palavra "Exif" aparece antes, no índice: sem cabeçalho válido logo depois, segue procurando.
    if (data) return data;
  }
  return null;
}

function dataDoTiff(tiff: Uint8Array): string | null {
  if (tiff.length < 8) return null;
  const pequeno = tiff[0] === 0x49 && tiff[1] === 0x49;
  if (!pequeno && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return null;
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (v.getUint16(2, pequeno) !== 42) return null;
  /** Posição (no TIFF) das entradas do diretório que começa em `inicio`, por código; fora dos limites, nenhuma. */
  const entradas = (inicio: number) => {
    const achadas = new Map<number, number>();
    if (inicio < 8 || inicio + 2 > tiff.length) return achadas;
    for (let i = 0, n = v.getUint16(inicio, pequeno); i < n; i++) {
      const e = inicio + 2 + i * 12;
      if (e + 12 > tiff.length) break;
      achadas.set(v.getUint16(e, pequeno), e);
    }
    return achadas;
  };
  const ponteiro = entradas(v.getUint32(4, pequeno)).get(PONTEIRO_DO_EXIF);
  if (ponteiro === undefined) return null;
  const exif = entradas(v.getUint32(ponteiro + 8, pequeno));
  for (const codigo of DATAS) {
    const e = exif.get(codigo);
    if (e === undefined) continue;
    const onde = v.getUint32(e + 8, pequeno);
    // "AAAA:MM:DD HH:MM:SS"; câmera sem relógio grava "0000:00:00" ou espaços.
    const m = /^(\d{4}):(\d{2}):(\d{2})/.exec(String.fromCharCode(...tiff.subarray(onde, onde + 10)));
    if (m && m[1] !== '0000' && m[2] !== '00' && m[3] !== '00') return `${m[1]}-${m[2]}-${m[3]}`;
  }
  return null;
}
