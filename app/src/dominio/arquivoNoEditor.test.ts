import { ehRecusaDaLeitura, RecusaDaLeitura, textoDaEspera } from './arquivoNoEditor';

describe('leitura única nos editores', () => {
  it('a espera diz a etapa e o tempo', () => {
    expect(textoDaEspera(null, 4)).toBe('Na fila · 0:04');
    expect(textoDaEspera('IA', 65.4)).toBe('Lendo com a IA · 1:05');
  });

  it('a recusa é reconhecida pelo nome', () => {
    expect(ehRecusaDaLeitura(new RecusaDaLeitura('x'))).toBe(true);
    expect(ehRecusaDaLeitura(new Error('x'))).toBe(false);
  });
});
