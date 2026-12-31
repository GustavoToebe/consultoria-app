/** Caixas de um MP4, para conferir nos testes o arquivo que o app manda ao bucket (a regra completa é a `Mp4DoExercicio` da API). */
interface Caixa { caminho: string; inicio: number; fim: number }

const COM_FILHAS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta']);

export function caixasDoMp4(b: Buffer, inicio = 0, fim = b.length, pai = ''): Caixa[] {
  const saida: Caixa[] = [];
  for (let i = inicio; i + 8 <= fim;) {
    let tamanho = b.readUInt32BE(i);
    let cabecalho = 8;
    if (tamanho === 1) { tamanho = Number(b.readBigUInt64BE(i + 8)); cabecalho = 16; }
    if (tamanho === 0) tamanho = fim - i;
    if (tamanho < cabecalho) throw new Error(`Caixa inválida em ${i}`);
    const tipo = b.toString('latin1', i + 4, i + 8);
    const caminho = pai ? `${pai}/${tipo}` : tipo;
    saida.push({ caminho, inicio: i + cabecalho, fim: i + tamanho });
    if (COM_FILHAS.has(tipo)) saida.push(...caixasDoMp4(b, i + cabecalho, i + tamanho, caminho));
    i += tamanho;
  }
  return saida;
}

/** Duração, trilhas ("vide", "soun") e as caixas que o servidor recusa (metadados e fragmentos). */
export function resumoDoMp4(b: Buffer): { segundos: number; trilhas: string[]; recusadas: string[] } {
  const caixas = caixasDoMp4(b);
  const mvhd = caixas.find((c) => c.caminho === 'moov/mvhd')!;
  const v1 = b[mvhd.inicio] === 1;
  const escala = b.readUInt32BE(mvhd.inicio + (v1 ? 20 : 12));
  const duracao = v1 ? Number(b.readBigUInt64BE(mvhd.inicio + 24)) : b.readUInt32BE(mvhd.inicio + 16);
  return {
    segundos: duracao / escala,
    trilhas: caixas.filter((c) => c.caminho === 'moov/trak/mdia/hdlr').map((c) => b.toString('latin1', c.inicio + 8, c.inicio + 12)),
    recusadas: caixas.map((c) => c.caminho).filter((c) => /(^|\/)(meta|uuid|moof|mvex|sidx|mfra)$/.test(c) || /udta\/(?!name$)/.test(c) || c === 'moov/udta'),
  };
}
