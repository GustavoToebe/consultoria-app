/** Bloco Exif fictício: IFD0 (ponteiro do Exif e, se pedido, do GPS) → ExifIFD com a data. */
export function blocoExif(data: string, { pequeno = true, codigo = 0x9003 } = {}): number[] {
  const u16 = (n: number) => (pequeno ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (pequeno ? [...u16(n & 0xffff), ...u16(n >>> 16)] : [...u16(n >>> 16), ...u16(n & 0xffff)]);
  const texto = [...data.padEnd(19, ' ')].map((c) => c.charCodeAt(0)).concat(0);
  return [
    0x45, 0x78, 0x69, 0x66, 0, 0,
    ...(pequeno ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8),
    ...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0),
    ...u16(1), ...u16(codigo), ...u16(2), ...u32(20), ...u32(44), ...u32(0),
    ...texto,
  ];
}
