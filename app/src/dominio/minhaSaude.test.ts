import type { AlertasDoTreino } from '../api/tipos';
import { analisarMeuCuidado, avisoDoExercicio, avisoDoMovimento, textoDoInformado, origemDoCuidado, podePedirCorrecao, situacaoParaOAluno } from './minhaSaude';

const alertas: AlertasDoTreino = {
  restrito: false, cuidados: [], semAlerta: [], semRegioes: ['sem'],
  exercicios: [
    { exercicioId: 'a', naoUsar: true, motivos: [{ cuidadoId: 'c', como: 'PRINCIPAL', detalhe: 'Joelho' }] },
    { exercicioId: 'b', naoUsar: false, motivos: [{ cuidadoId: 'c', como: 'APOIO', detalhe: 'Lombar' }] },
  ],
};

describe('minha saúde', () => {
  it('diz de onde veio e a data', () => {
    expect(origemDoCuidado({ origem: 'ALUNO', informadoPor: 'Ana Fictícia', informadoEm: '2027-01-02T12:00:00Z' }))
      .toBe('Informado por Ana Fictícia pelo app em 02/01/2027');
    // 01h UTC ainda é o dia anterior em Brasília.
    expect(origemDoCuidado({ origem: 'FICHA', informadoPor: null, informadoEm: '2027-01-02T01:00:00Z' })).toBe('Informado na ficha em 01/01/2027');
  });

  it('encerrado não mostra motivo e só pede correção o que a equipe já viu', () => {
    expect(situacaoParaOAluno('DESCARTADO').texto).toBe('Encerrado pela equipe');
    expect(podePedirCorrecao({ situacao: 'INFORMADO', correcaoPedida: false })).toBe(false);
    expect(podePedirCorrecao({ situacao: 'CONFIRMADO', correcaoPedida: false })).toBe(true);
    expect(podePedirCorrecao({ situacao: 'CONFIRMADO', correcaoPedida: true })).toBe(false);
  });

  it('manda só os campos do tipo e diz o que falta', () => {
    expect(analisarMeuCuidado({ tipo: 'LESAO' }).motivo).toBe('Escolha a região do corpo');
    expect(analisarMeuCuidado({ tipo: 'ALERGIA_ALIMENTAR' }).motivo).toBe('Informe o alimento');
    expect(analisarMeuCuidado({ tipo: 'GESTACAO_E_POS_PARTO' }).motivo).toBeNull();
    expect(analisarMeuCuidado({ tipo: 'LESAO', regiao: 'LOMBAR', lado: 'DIREITO', codigo: 'SOJA' }).corpo)
      .toMatchObject({ regiao: 'LOMBAR', lado: null, codigo: null });
  });

  it('avisa o exercício com o motivo, e sem dado sensível só que há restrição', () => {
    expect(avisoDoExercicio(alertas, 'a')).toEqual({ forte: true, discreto: false, texto: 'Joelho: não usar' });
    expect(avisoDoExercicio(alertas, 'b')).toEqual({ forte: false, discreto: true, texto: 'Lombar (apoio): confira' });
    expect(avisoDoExercicio(alertas, 'sem')?.texto).toBe('Regiões não informadas');
    expect(avisoDoExercicio(alertas, 'x')).toBeNull();
    expect(avisoDoExercicio({ ...alertas, restrito: true }, 'a')?.texto).toContain('Há uma restrição');
  });
});

describe('mobilidade e anamnese', () => {
  it('avisa o movimento pelo nome, sem ligar para caixa e espaço', () => {
    const comMovimento: AlertasDoTreino = { ...alertas, movimentos: [{ nome: 'gato-vaca', naoUsar: true, motivos: [{ cuidadoId: 'c', como: 'PRINCIPAL', detalhe: 'Lombar' }] }] };
    expect(avisoDoMovimento(comMovimento, ' Gato-Vaca ')?.texto).toBe('Lombar: não usar');
    expect(avisoDoMovimento(comMovimento, 'Lunge')).toBeNull();
    expect(avisoDoMovimento({ ...comMovimento, restrito: true }, 'Gato-vaca')?.texto).toContain('Fale com o responsável');
  });

  it('resume o cuidado respondido numa linha, sem repetir o título', () => {
    expect(textoDoInformado({ tipo: 'LESAO', regiao: 'JOELHO', lado: 'DIREITO' })).toBe('Lesão ou dor · Joelho direito');
    expect(textoDoInformado({ tipo: 'ALERGIA_ALIMENTAR', nomeDoAlimento: 'Kiwi', oQue: 'coceira' })).toContain('coceira');
  });
});
