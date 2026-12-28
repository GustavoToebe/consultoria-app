import {
  credencialDoFragmento, diasComHorarios, errosDoPedido, excecaoDigitada, FORMATO_DOS_TRECHOS, janelasDosTextos, linkDeReserva,
  linkDigitado, LINK_NOVO, textosDasJanelas,
} from './reservaOnline';

describe('reserva online', () => {
  it('agrupa os inícios por dia no fuso do profissional', () => {
    // 01:00 UTC de 2 de março ainda é dia 1º, às 22:00, em Brasília.
    const dias = diasComHorarios(['2027-03-01T12:00:00Z', '2027-03-02T01:00:00Z', '2027-03-02T12:00:00Z'], 'America/Sao_Paulo');
    expect(dias.map((d) => d.horas.map((h) => h.rotulo))).toEqual([['09:00', '22:00'], ['09:00']]);
    expect(dias[0].porExtenso).toBe('segunda-feira, 1 de março');
  });

  it('lê os trechos de cada dia e devolve o erro no dia', () => {
    const { janelas, erros } = janelasDosTextos(['8:00-12:00, 14h00 às 18h00', '', '12:00-08:00', 'manhã', '08:00-10:00, 09:00-11:00', '', '']);
    expect(janelas).toEqual([{ dia: 1, inicio: '08:00', fim: '12:00' }, { dia: 1, inicio: '14:00', fim: '18:00' }]);
    expect(erros).toEqual([null, null, 'O fim precisa ser depois do início.', FORMATO_DOS_TRECHOS, 'Os trechos deste dia se sobrepõem.', null, null]);
    expect(textosDasJanelas(janelas.map((j) => ({ ...j, fim: `${j.fim}:00` })))[0]).toBe('08:00-12:00, 14:00-18:00');
  });

  it('data sem atendimento: um dia só ou um intervalo na ordem certa', () => {
    expect(excecaoDigitada('24/12/2027', '')).toEqual({ excecao: { de: '2027-12-24', ate: '2027-12-24' } });
    expect(excecaoDigitada('24/12/2027', '02/01/2028')).toEqual({ excecao: { de: '2027-12-24', ate: '2028-01-02' } });
    expect(excecaoDigitada('24/12/2027', '01/12/2027').erro).toBeDefined();
    expect(excecaoDigitada('31/02/2027', '').erro).toBeDefined();
  });

  it('o link só vai com os números dentro da faixa', () => {
    expect(linkDigitado({ ...LINK_NOVO, nome: ' Avaliação ', local: '' }).corpo).toEqual({
      nome: 'Avaliação', duracaoMinutos: 60, intervaloMinutos: 0, antecedenciaHoras: 12, diasAFrente: 14, local: null,
    });
    const { corpo, erros } = linkDigitado({ ...LINK_NOVO, duracao: '5', dias: '61' });
    expect(corpo).toBeUndefined();
    expect(Object.keys(erros).sort()).toEqual(['dias', 'duracao', 'nome']);
  });

  it('confere o contato e lê a credencial só do fragmento no formato certo', () => {
    expect(Object.keys(errosDoPedido({ nome: 'a', whatsapp: '', email: 'x' })).sort()).toEqual(['email', 'nome', 'whatsapp']);
    expect(errosDoPedido({ nome: 'Maria', whatsapp: '(45) 99999-0000', email: 'maria@example.com' })).toEqual({});
    expect(credencialDoFragmento('#token=abcdefghij1234567890_-')).toBe('abcdefghij1234567890_-');
    expect(credencialDoFragmento('#token=<script>')).toBeNull();
    expect(linkDeReserva('abc', 'https://exemplo.test/')).toBe('https://exemplo.test/reservar/abc');
  });
});
