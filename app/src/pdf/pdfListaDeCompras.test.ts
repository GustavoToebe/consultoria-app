import type { LinhaDaLista } from '../dominio/listaDeCompras';
import { itensDoAluno, MARCACOES_VAZIAS } from '../dominio/listaDeComprasDoAluno';
import { corpoDaTabela, corpoDoAluno } from './pdfListaDeCompras';

const ovo: LinhaDaLista = {
  chave: 'ovo', nome: 'Ovo', unidade: 'un', quantidade: 120, cru: false, bruto: false, semFator: false,
  naDieta: null, quantidadeCru: null, fatorCorrecao: null, fatorCoccao: null, grupo: null,
};

it('o PDF leva as dúzias do ovo como a prévia da tela, na lista do aluno e na do treinador', () => {
  for (const html of [corpoDaTabela([ovo], false), corpoDaTabela([ovo], true), corpoDoAluno(itensDoAluno([ovo], MARCACOES_VAZIAS))]) {
    expect(html).toContain('120 un · 10 dúzias');
  }
  expect(corpoDaTabela([{ ...ovo, cru: true }], false)).not.toContain('dúzias');
});
