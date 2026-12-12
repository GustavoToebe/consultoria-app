import { ehTituloColado, htmlDoTextoColado } from './textoColadoDoContrato';

describe('htmlDoTextoColado (colar texto no modelo de contrato)', () => {
  it('título em MAIÚSCULAS e "1. Título", parágrafos por linha e lista, com as #TAGS# intactas', () => {
    const texto = [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇOS',
      '',
      'Contratante: #ALUNO.NOME#, CPF #ALUNO.CPF#.',
      'Contratada: #CONSULTORIA.NOME#.',
      '1. Do objeto',
      'A contratada presta consultoria de treino.',
      '- Treino mensal',
      '• Ajustes por mensagem',
      '1) Pagamento até o dia 10',
      '2) Multa de 2%',
    ].join('\n');
    expect(htmlDoTextoColado(texto)).toBe(
      '<h2>CONTRATO DE PRESTAÇÃO DE SERVIÇOS</h2>'
      + '<p>Contratante: #ALUNO.NOME#, CPF #ALUNO.CPF#.</p>'
      + '<p>Contratada: #CONSULTORIA.NOME#.</p>'
      + '<h2>1. Do objeto</h2>'
      + '<p>A contratada presta consultoria de treino.</p>'
      + '<ul><li>Treino mensal</li><li>Ajustes por mensagem</li></ul>'
      + '<ol><li>Pagamento até o dia 10</li><li>Multa de 2%</li></ol>',
    );
  });

  it('linha só de tag ou com tag não vira título; cláusula numerada longa ou com ponto continua parágrafo', () => {
    expect(ehTituloColado('#ALUNO.NOME#')).toBe(false);
    expect(ehTituloColado('CPF: #ALUNO.CPF#')).toBe(false);
    expect(ehTituloColado('1. O contratante se obriga a pagar em dia.')).toBe(false);
    expect(ehTituloColado(`1. ${'Cláusula muito longa '.repeat(5)}`)).toBe(false);
    expect(ehTituloColado('CLÁUSULA PRIMEIRA – DO OBJETO')).toBe(true);
    expect(ehTituloColado('1.2 Das obrigações')).toBe(true);
    expect(htmlDoTextoColado('#ALUNO.NOME#')).toBe('<p>#ALUNO.NOME#</p>');
  });

  it('junta a quebra de linha do PDF (sem fim de frase + minúscula) e separa na linha em branco', () => {
    const texto = 'O pagamento será feito todo mês\npor Pix ou boleto.\nNova frase.\n\nOutro parágrafo sem ponto\n\nE mais um';
    expect(htmlDoTextoColado(texto)).toBe(
      '<p>O pagamento será feito todo mês por Pix ou boleto.</p><p>Nova frase.</p><p>Outro parágrafo sem ponto</p><p>E mais um</p>',
    );
    expect(htmlDoTextoColado('- Item que quebrou\nde linha\n- Outro')).toBe('<ul><li>Item que quebrou de linha</li><li>Outro</li></ul>');
  });

  it('escapa HTML, converte *negrito* do WhatsApp e ignora espaços, \\r\\n e texto vazio', () => {
    expect(htmlDoTextoColado('<script>alert(1)</script> & "x"')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;</p>');
    expect(htmlDoTextoColado('Valor: *R$ 300,00* por mês.\r\n')).toBe('<p>Valor: <strong>R$ 300,00</strong> por mês.</p>');
    expect(htmlDoTextoColado('a * b * c.')).toBe('<p>a * b * c.</p>');
    expect(htmlDoTextoColado('  \n\u00a0\n')).toBe('');
  });
});
