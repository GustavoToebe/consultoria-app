import { crc32 } from 'node:zlib';

/**
 * Planilha completa FICTÍCIA para e2e e capturas (30/11): um .xlsx de verdade com as abas Alunos, Pesos, Treinos e Dietas,
 * ligadas pelo código do aluno, só com dados inventados (nomes "Fictício", e-mails em `exemplo.test`, telefones 90000-000N).
 * O projeto não tem biblioteca de xlsx: o arquivo é montado à mão (o .xlsx é um zip de XML) com o `zlib` do Node, sem
 * compressão. Os e2e usam a API simulada, que não lê o arquivo; ele serve para a tela ter um arquivo plausível e para
 * testar na web local de verdade. Os títulos das colunas seguem os sinônimos da API, mas a leitura dela não foi conferida.
 * Nunca troque estes dados por dados de pessoa real.
 */

type Celula = string | number;

const ABAS: { nome: string; linhas: Celula[][] }[] = [
  {
    nome: 'Alunos',
    linhas: [
      ['Código', 'Aluno', 'E-mail', 'Telefone', 'Objetivo'],
      [1, 'Aluna Fictícia Um', 'aluna.um@exemplo.test', '(11) 90000-0001', 'Exemplo de objetivo'],
      [2, 'Aluno Fictício Dois', 'aluno.dois@exemplo.test', '(11) 90000-0002', 'Exemplo de objetivo'],
      [3, 'Aluna Fictícia Três', 'aluna.tres@exemplo.test', '(11) 90000-0003', ''],
    ],
  },
  {
    nome: 'Pesos',
    linhas: [
      ['Código do aluno', 'Data', 'Peso'],
      [1, '01/09/2026', 70],
      [1, '01/10/2026', 71.5],
      [2, '02/10/2026', 80],
    ],
  },
  {
    nome: 'Treinos',
    linhas: [
      ['Código do aluno', 'Treino', 'Exercício', 'Séries', 'Repetições'],
      [1, 'Treino A', 'Supino de exemplo', 3, '8 a 10'],
      [1, 'Treino A', 'Remada inventada', 3, '10 a 12'],
      [2, 'Treino A', 'Agachamento de exemplo', 4, '6 a 8'],
    ],
  },
  {
    nome: 'Dietas',
    linhas: [
      ['Código do aluno', 'Refeição', 'Horário', 'Alimento', 'Quantidade'],
      [1, 'Almoço', '12:00', 'Arroz de exemplo', 100],
      [1, 'Almoço', '12:00', 'Feijão de exemplo', 80],
      [2, 'Jantar', '19:00', 'Batata de exemplo', 150],
    ],
  },
];

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const coluna = (i: number) => String.fromCharCode(65 + i); // shortcut: só A a Z, basta para as 5 colunas daqui.

function folha(linhas: Celula[][]): string {
  const corpo = linhas.map((linha, l) => `<row r="${l + 1}">${linha.map((v, c) => {
    const ref = `${coluna(c)}${l + 1}`;
    return typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${escapar(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${corpo}</sheetData></worksheet>`;
}

function arquivosDoXlsx(): { nome: string; conteudo: string }[] {
  const tipos = ABAS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const folhas = ABAS.map((a, i) => `<sheet name="${escapar(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  const ligacoes = ABAS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
  return [
    {
      nome: '[Content_Types].xml',
      conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tipos}</Types>`,
    },
    {
      nome: '_rels/.rels',
      conteudo: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      nome: 'xl/workbook.xml',
      conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${folhas}</sheets></workbook>`,
    },
    {
      nome: 'xl/_rels/workbook.xml.rels',
      conteudo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${ligacoes}</Relationships>`,
    },
    ...ABAS.map((a, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, conteudo: folha(a.linhas) })),
  ];
}

/** Zip sem compressão (método 0), com nomes em UTF-8 e data fixa (01/01/1980): o mesmo arquivo a cada chamada. */
function zip(arquivos: { nome: string; conteudo: string }[]): Buffer {
  const locais: Buffer[] = [];
  const centrais: Buffer[] = [];
  let posicao = 0;
  for (const a of arquivos) {
    const nome = Buffer.from(a.nome, 'utf8');
    const dados = Buffer.from(a.conteudo, 'utf8');
    const crc = crc32(dados) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dados.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nome.length, 26);
    local.writeUInt16LE(0, 28);
    locais.push(local, nome, dados);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dados.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nome.length, 28);
    central.writeUInt32LE(posicao, 42);
    centrais.push(central, nome);
    posicao += local.length + nome.length + dados.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(arquivos.length, 8);
  fim.writeUInt16LE(arquivos.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(posicao, 16);
  return Buffer.concat([...locais, diretorio, fim]);
}

/** Os nomes das abas, para quem confere o arquivo. */
export const ABAS_DA_PLANILHA_FICTICIA = ABAS.map((a) => a.nome);

/** O .xlsx fictício, pronto para `setInputFiles` do Playwright. */
export function planilhaFicticia(): { name: string; mimeType: string; buffer: Buffer } {
  return {
    name: 'planilha-ficticia.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: zip(arquivosDoXlsx()),
  };
}
