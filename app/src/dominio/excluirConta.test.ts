import { avisoDeNaoEnviados, confirmouExclusao, motivoParaNaoExcluir, PALAVRA_DE_CONFIRMACAO } from './excluirConta';

describe('excluir a própria conta', () => {
  test('a palavra vale sem diferença de maiúsculas e sem espaços nas pontas, como no servidor', () => {
    expect(PALAVRA_DE_CONFIRMACAO).toBe('EXCLUIR');
    expect(confirmouExclusao('EXCLUIR')).toBe(true);
    expect(confirmouExclusao('  excluir ')).toBe(true);
    expect(confirmouExclusao('Excluir')).toBe(true);
    expect(confirmouExclusao('EXCLUI')).toBe(false);
    expect(confirmouExclusao('EXCLUIR CONTA')).toBe(false);
    expect(confirmouExclusao('')).toBe(false);
  });

  test('o botão final só libera com a senha e a palavra, dizendo o que falta', () => {
    expect(motivoParaNaoExcluir('', 'EXCLUIR')).toBe('Digite a sua senha.');
    expect(motivoParaNaoExcluir('senha-ficticia', 'apagar')).toBe('Digite EXCLUIR para confirmar.');
    expect(motivoParaNaoExcluir('senha-ficticia', 'excluir')).toBeNull();
  });

  test('avisa dos treinos não enviados só quando existem', () => {
    expect(avisoDeNaoEnviados(0)).toBeNull();
    expect(avisoDeNaoEnviados(1)).toContain('1 treino ainda não enviado');
    expect(avisoDeNaoEnviados(3)).toContain('3 treinos ainda não enviados');
    expect(avisoDeNaoEnviados(0, 2)).toContain('mobilidade de 2 dias ainda não enviada');
    expect(avisoDeNaoEnviados(1, 1)).toContain('1 treino e mobilidade de 1 dia ainda não enviados');
  });

  test('avisa também das notas e da mídia do treino não enviadas', () => {
    expect(avisoDeNaoEnviados(0, 0, 0, { notas: 1 })).toBe('Você tem 1 nota de exercício ainda não enviada neste aparelho; ela também será apagada.');
    expect(avisoDeNaoEnviados(0, 0, 0, { fotos: 2 })).toBe('Você tem 2 fotos ainda não enviadas neste aparelho; elas também serão apagadas.');
    expect(avisoDeNaoEnviados(0, 0, 0, { notas: 0, fotos: 0, videos: 0 })).toBeNull();
  });
});

it('excluir a conta avisa do cardio em andamento, que não é fila', () => {
  expect(avisoDeNaoEnviados(0, 0, 0, { cardioEmAndamento: true }))
    .toBe('Você tem um cardio em andamento, ainda não salvo, neste aparelho; ele também será apagado.');
});
