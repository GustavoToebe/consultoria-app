import {
  MODELOS_DE_CONTRATO_PRONTOS,
  renderizarPreviaContratoDeExemplo,
  ROTULO_MODALIDADE_CONTRATO,
  TAGS_DE_CONTRATO,
} from './modelosDeContratoProntos';
import { tagsDesconhecidas } from './tagsDeLayout';

describe('modelosDeContratoProntos', () => {
  it('define rótulos para todas as modalidades sugeridas', () => {
    expect(ROTULO_MODALIDADE_CONTRATO.RECORRENTE).toBeTruthy();
    expect(ROTULO_MODALIDADE_CONTRATO.PARCELADO_FIXO).toBeTruthy();
    expect(ROTULO_MODALIDADE_CONTRATO.SALDO_ABERTO).toBeTruthy();
    expect(ROTULO_MODALIDADE_CONTRATO.AVISTA).toBeTruthy();
  });

  it('agrupa todas as 19 tags de contrato nos 4 grupos esperados', () => {
    expect(TAGS_DE_CONTRATO).toHaveLength(19);
    const grupos = new Set(TAGS_DE_CONTRATO.map((t) => t.grupo));
    expect(grupos).toEqual(new Set(['Aluno', 'Responsável', 'Contratação', 'Consultoria e data']));
  });

  it('oferece 3 modelos prontos válidos com cláusula eletrônica e apenas tags conhecidas', () => {
    expect(MODELOS_DE_CONTRATO_PRONTOS.map((m) => m.chave)).toEqual([
      'RECORRENTE',
      'ENTRADA_PARCELADO',
      'AVISTA',
    ]);
    for (const modelo of MODELOS_DE_CONTRATO_PRONTOS) {
      expect(modelo.html).toContain('<h1>');
      expect(modelo.html).toContain('<h2>');
      expect(modelo.html).toContain('<ol>');
      expect(modelo.html).toContain('2.200-2/2001');
      expect(modelo.html).toContain('14.063/2020');
      expect(modelo.html).toMatch(/revisão jurídica/i);
      expect(tagsDesconhecidas(modelo.html, TAGS_DE_CONTRATO)).toEqual([]);
    }
  });

  it('renderizarPreviaContratoDeExemplo substitui todas as tags dos modelos prontos', () => {
    for (const modelo of MODELOS_DE_CONTRATO_PRONTOS) {
      const renderizado = renderizarPreviaContratoDeExemplo(modelo.html, 'Saraiva & Team');
      expect(renderizado).toContain('Mariana Silva');
      expect(renderizado).toContain('Saraiva &amp; Team');
      expect(renderizado).not.toMatch(/#[A-Z0-9_.]+#/);
    }
  });

  it('renderizarPreviaContratoDeExemplo não escapa texto plano legado', () => {
    const plano = 'Contrato de **#CONSULTORIA.NOME#** para #ALUNO.NOME#';
    expect(renderizarPreviaContratoDeExemplo(plano, 'A & B')).toBe('Contrato de **A & B** para Mariana Silva');
  });
});
