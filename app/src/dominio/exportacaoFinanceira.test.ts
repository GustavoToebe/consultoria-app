import { juntarCsv, lerCsv, tabelaDasCobrancas, tabelaDoExtrato } from './exportacaoFinanceira';

const semEspaco = (linhas: string[][]) => linhas.map((l) => l.map((c) => c.replace(/\u00A0/g, ' ')));

it('junta as partes num arquivo só, sem BOM no meio, com uma linha em branco entre elas', () => {
  expect(juntarCsv(['\uFEFFa;b\r\n1;2\r\n', '\uFEFFc\r\n3\r\n'])).toBe('a;b\r\n1;2\r\n\r\nc\r\n3\r\n');
});

it('lê aspas, ponto e vírgula e quebra de linha na célula, e tira o apóstrofo da proteção', () => {
  expect(lerCsv('\uFEFFa;b;c\r\n"x;""y""\r\nz";\'=1+1;\r\n')).toEqual([{ a: 'x;"y"\r\nz', b: '=1+1', c: '' }]);
  expect(lerCsv('a;b\r\n')).toEqual([]);
});

it('monta as tabelas do PDF com as palavras da tela', () => {
  const extrato = 'data;tipo;categoria;descricao;conta;valor;historico_financeiro_parcial\r\n2026-10-02;SAIDA;Aluguel;Sala;Banco;1234,50;false\r\n';
  expect(semEspaco(tabelaDoExtrato(extrato).linhas)).toEqual([['02/10/2026', 'Saída', 'Aluguel', 'Sala', 'Banco', 'R$ 1.234,50']]);
  const cobrancas = 'registro;data;descricao;aluno;situacao;forma;pago_em;tipo;categoria;valor;historico_financeiro_parcial\r\n'
    + 'COBRANCA;2026-10-05;Plano;Ana Fictícia;ABERTA;;;;;100,00;false\r\nCOBRANCA;2026-10-06;Plano;Bia Fictícia;PAGA;DINHEIRO;2026-10-06;;;50,00;false\r\n';
  expect(semEspaco(tabelaDasCobrancas(cobrancas).linhas)).toEqual([
    ['05/10/2026', 'Ana Fictícia', 'Plano', 'Em aberto', 'R$ 100,00'], ['06/10/2026', 'Bia Fictícia', 'Plano', 'Paga', 'R$ 50,00'],
  ]);
});
