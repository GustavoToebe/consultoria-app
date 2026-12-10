import { limiteDoCartaoDeAniversarios, linkDeParabensNoWhatsApp, mensagemDeParabens, quandoDoAniversario } from './aniversariosDoInicio';

describe('aniversariosDoInicio', () => {
  it('limite pelo tamanho do bloco: P 3, M 5, G 10', () => {
    expect(([1, 2, 3] as const).map((t) => limiteDoCartaoDeAniversarios(t))).toEqual([3, 5, 10]);
  });

  it.each([
    // 06/12/2026 é domingo.
    [0, 'Hoje', 'hoje', true],
    [1, 'Amanhã · seg 07/12', 'amanhã, segunda-feira, 07/12', false],
    [2, 'Em 2 dias · ter 08/12', 'em 2 dias, terça-feira, 08/12', false],
    [6, 'Em 6 dias · sáb 12/12', 'em 6 dias, sábado, 12/12', false],
    [7, 'Em 7 dias · dom 13/12', 'em 7 dias, domingo, 13/12', false],
    // Vira o ano sem mostrar o ano.
    [26, 'Em 26 dias · sex 01/01', 'em 26 dias, sexta-feira, 01/01', false],
  ] as const)('%i dias: "%s"', (dias, texto, falado, ehHoje) => {
    expect(quandoDoAniversario(dias, '2026-12-06')).toEqual({ texto, falado, ehHoje });
  });

  it('mensagem de parabéns: só o primeiro nome, sem emoji fora do BMP, a mesma qualquer que seja o dia', () => {
    expect(mensagemDeParabens('  Ana Maria Fictícia ')).toBe('Feliz aniversário, Ana! Tudo de bom no seu novo ano. Conta comigo nos treinos!');
    expect(mensagemDeParabens('')).toBe('Feliz aniversário! Tudo de bom no seu novo ano. Conta comigo nos treinos!');
    expect(mensagemDeParabens(null)).toBe(mensagemDeParabens(undefined));
    expect(mensagemDeParabens('Ana')).not.toMatch(/[\uD800-\uDBFF][\uDC00-\uDFFF]/);
  });

  it('link do WhatsApp: com telefone válido leva a mensagem codificada; sem telefone ou inválido, null', () => {
    expect(linkDeParabensNoWhatsApp('Ana Fictícia', '(11) 91234-5678'))
      .toBe(`https://wa.me/5511912345678?text=${encodeURIComponent(mensagemDeParabens('Ana Fictícia'))}`);
    expect(linkDeParabensNoWhatsApp('Ana Fictícia', null)).toBeNull();
    expect(linkDeParabensNoWhatsApp('Ana Fictícia', '123')).toBeNull();
  });
});
