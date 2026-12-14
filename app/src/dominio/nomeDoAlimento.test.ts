import type { Alimento, ItemDieta } from '../api/tipos';
import { trocarAlimento } from './dieta';
import { comNomeDeExibicao, erroDoNomeDeExibicao, NOME_DO_ITEM_MAXIMO, nomeDaBiblioteca, nomeFoiAlterado } from './nomeDoAlimento';

const arroz: Alimento = { id: 'a1', nome: 'Arroz branco cozido', baseQuantidade: 100, baseUnidade: 'g', kcal: 128, proteina: 2.5, carboidrato: 28.1, gordura: 0.2, fibra: 1.6 } as Alimento;
const batata: Alimento = { id: 'a2', nome: 'Batata inglesa cozida', baseQuantidade: 100, baseUnidade: 'g', kcal: 52, proteina: 1.2, carboidrato: 11.9, gordura: 0, fibra: 1.3 } as Alimento;
const item: ItemDieta = {
  uid: 'i1', alimentoId: 'a1', nome: 'Arroz branco cozido', quantidade: 150, unidade: 'g', kcal: 192, proteina: 3.75, carboidrato: 42.15,
  gordura: 0.3, fibra: 2.4, manual: false, fatorCorrecao: 1, fatorCoccao: 2.5, grupo: 'Cereais', observacao: null,
};

describe('nomeDoAlimento', () => {
  it('nome da biblioteca só no item vinculado com o alimento conhecido', () => {
    expect(nomeDaBiblioteca(item, arroz)).toBe('Arroz branco cozido');
    expect(nomeDaBiblioteca(item, undefined)).toBeNull();
    expect(nomeDaBiblioteca(item, batata)).toBeNull();
    expect(nomeDaBiblioteca({ ...item, manual: true }, arroz)).toBeNull();
    expect(nomeDaBiblioteca({ ...item, alimentoId: null }, arroz)).toBeNull();
  });

  it('alterado só quando difere do da biblioteca (espaços nas pontas não contam)', () => {
    expect(nomeFoiAlterado(item, arroz)).toBe(false);
    expect(nomeFoiAlterado({ ...item, nome: ' Arroz branco cozido ' }, arroz)).toBe(false);
    expect(nomeFoiAlterado({ ...item, nome: 'Arroz' }, arroz)).toBe(true);
    expect(nomeFoiAlterado({ ...item, nome: 'Arroz' }, undefined)).toBe(false);
  });

  it('erro: vazio e acima do teto da API', () => {
    expect(erroDoNomeDeExibicao('   ')).toBe('Informe o nome que o aluno vai ver.');
    expect(erroDoNomeDeExibicao('x'.repeat(NOME_DO_ITEM_MAXIMO))).toBeNull();
    expect(erroDoNomeDeExibicao('x'.repeat(NOME_DO_ITEM_MAXIMO + 1))).toBe('Use até 160 caracteres.');
  });

  it('salvar muda só o nome (aparado): vínculo, fatores, grupo e valores intactos', () => {
    const novo = comNomeDeExibicao(item, '  Arroz soltinho  ');
    expect(novo).toEqual({ ...item, nome: 'Arroz soltinho' });
  });

  it('trocar o alimento leva o nome do novo, não o de exibição antigo', () => {
    const renomeado = comNomeDeExibicao(item, 'Arroz soltinho');
    expect(trocarAlimento(renomeado, batata).nome).toBe('Batata inglesa cozida');
  });
});
