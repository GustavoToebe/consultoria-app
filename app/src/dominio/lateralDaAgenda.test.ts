import { alturaDoRestoDaLateral } from './agendaCalendario';
import { alturaDaLateral, jeitoDaLateral } from './lateralDaAgenda';

describe('lateralDaAgenda', () => {
  const resto = alturaDoRestoDaLateral(4, false);

  it('altura: Criar (44) + vão + mini meses com vão entre eles + vão e resto', () => {
    expect(alturaDaLateral(1, 0)).toBe(44 + 16 + 272);
    expect(alturaDaLateral(2, 0)).toBe(44 + 16 + 272 * 2 + 16);
    expect(alturaDaLateral(1, 235)).toBe(44 + 16 + 272 + 16 + 235);
  });

  it('Dia e Semana esticam a lateral até a base da grade', () => {
    expect(jeitoDaLateral('dia', 720, 1, resto)).toBe('estica');
    expect(jeitoDaLateral('semana', 3000, 3, resto)).toBe('estica');
  });

  it('Mês e Ano: a lateral gruda quando cabe inteira na janela, com a folga em cima e embaixo', () => {
    const altura = alturaDaLateral(1, resto);
    expect(jeitoDaLateral('ano', altura + 32, 1, resto)).toBe('gruda');
    expect(jeitoDaLateral('mes', 720, 1, resto)).toBe('gruda');
    expect(jeitoDaLateral('ano', altura + 31, 1, resto)).toBe('solta');
    // Muitas agendas numa janela baixa: a lateral rola junto (sticky esconderia as de baixo até o fim da página).
    expect(jeitoDaLateral('mes', 720, 1, alturaDoRestoDaLateral(12, true))).toBe('solta');
  });
});
