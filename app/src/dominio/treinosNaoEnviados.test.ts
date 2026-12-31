import { avisoAoSairComPendencias, descreverNaoEnviados, diasDeAguaNaoEnviados, diasDeMobilidadeNaoEnviados, midiasNaoEnviadas, naoEnviadosDoAparelho, notasNaoEnviadas, treinosNaoEnviados, perdaAoApagar } from './treinosNaoEnviados';

const r = (situacao: 'LOCAL' | 'ENVIADO' | 'FALHOU', data: string, sessaoUid: string) => ({ situacao, data, sessaoUid });

describe('treinosNaoEnviados', () => {
  it('conta treinos (dia + sessão), não séries, e ignora o que já foi enviado', () => {
    expect(
      treinosNaoEnviados([
        r('LOCAL', '2026-10-07', 'a'),
        r('LOCAL', '2026-10-07', 'a'),
        r('FALHOU', '2026-10-07', 'a'),
        r('LOCAL', '2026-10-07', 'b'),
        r('LOCAL', '2026-10-08', 'a'),
        r('ENVIADO', '2026-10-09', 'a'),
      ]),
    ).toBe(3);
  });

  it('conclusão não enviada de um dia e sessão sem série pendente também é um treino não enviado', () => {
    expect(treinosNaoEnviados([r('ENVIADO', '2026-10-07', 'a')], [r('LOCAL', '2026-10-07', 'a')])).toBe(1);
    expect(treinosNaoEnviados([], [r('FALHOU', '2026-10-08', 'b')])).toBe(1);
  });

  it('conclusão e série pendentes do mesmo dia e sessão contam um treino só', () => {
    expect(treinosNaoEnviados([r('LOCAL', '2026-10-07', 'a')], [r('LOCAL', '2026-10-07', 'a'), r('LOCAL', '2026-10-07', 'b')])).toBe(2);
  });

  it('conclusão já enviada não conta', () => {
    expect(treinosNaoEnviados([], [r('ENVIADO', '2026-10-07', 'a')])).toBe(0);
  });

  it('sem registros pendentes é zero', () => {
    expect(treinosNaoEnviados([])).toBe(0);
    expect(treinosNaoEnviados([r('ENVIADO', '2026-10-07', 'a')])).toBe(0);
  });
});

it('no computador compartilhado o aviso continua dizendo que sair apaga', () => {
  expect(avisoAoSairComPendencias(1, 0, 0, {}, true)).toContain('Sair apaga esse registro.');
});

describe('avisoAoSairComPendencias', () => {
  it('sem treino pendente não avisa', () => {
    expect(avisoAoSairComPendencias(0)).toBeNull();
  });

  it('concorda no singular e no plural', () => {
    expect(avisoAoSairComPendencias(1)).toBe(
      'Você tem 1 treino ainda não enviado. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(3)).toBe(
      'Você tem 3 treinos ainda não enviados. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
  });
});

describe('mobilidade não enviada', () => {
  const m = (situacao: 'LOCAL' | 'ENVIADO' | 'FALHOU', data: string) => ({ situacao, data });

  it('conta dias, não itens, e ignora o que já foi enviado', () => {
    expect(
      diasDeMobilidadeNaoEnviados([m('LOCAL', '2026-10-07'), m('FALHOU', '2026-10-07'), m('LOCAL', '2026-10-08'), m('ENVIADO', '2026-10-09')]),
    ).toBe(2);
    expect(diasDeMobilidadeNaoEnviados([])).toBe(0);
    expect(diasDeMobilidadeNaoEnviados([m('ENVIADO', '2026-10-07')])).toBe(0);
  });

  it('o aviso fala da mobilidade sozinha e junto com os treinos', () => {
    expect(avisoAoSairComPendencias(0, 1)).toBe(
      'Você tem mobilidade de 1 dia ainda não enviada. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(0, 3)).toBe(
      'Você tem mobilidade de 3 dias ainda não enviada. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(2, 1)).toBe(
      'Você tem 2 treinos e mobilidade de 1 dia ainda não enviados. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
  });

  it('sem nada pendente não há o que descrever', () => {
    expect(descreverNaoEnviados(0, 0)).toBeNull();
    expect(avisoAoSairComPendencias(0, 0)).toBeNull();
  });
});

describe('água ainda não enviada', () => {
  it('conta dias com água LOCAL ou FALHOU', () => {
    expect(
      diasDeAguaNaoEnviados([
        { situacao: 'LOCAL', data: '2026-10-30' },
        { situacao: 'FALHOU', data: '2026-10-29' },
        { situacao: 'ENVIADO', data: '2026-10-28' },
      ]),
    ).toBe(2);
  });

  it('entra no aviso de sair com a concordância certa', () => {
    expect(avisoAoSairComPendencias(0, 0, 1)).toBe(
      'Você tem água de 1 dia ainda não enviada. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(descreverNaoEnviados(0, 0, 0, { aparelhos: 2 })).toMatchObject({ texto: '2 aparelhos', enviado: 'enviados', sera: 'serão apagados' });
    expect(descreverNaoEnviados(0, 1, 2)).toMatchObject({ texto: 'mobilidade de 1 dia e água de 2 dias', enviado: 'enviadas', ele: 'elas', sera: 'serão apagadas' });
    expect(descreverNaoEnviados(2, 1, 1)).toMatchObject({ texto: '2 treinos, mobilidade de 1 dia e água de 1 dia', enviado: 'enviados' });
    expect(descreverNaoEnviados(1, 0, 1)).toMatchObject({ texto: '1 treino e água de 1 dia', enviado: 'enviados', ele: 'eles' });
  });
});

describe('notas de exercício e mídia do treino ainda não enviadas', () => {
  it('conta notas e mídias fora do servidor (a falha também) e ignora o que já foi enviado', () => {
    expect(notasNaoEnviadas([{ situacao: 'LOCAL' }, { situacao: 'FALHOU' }, { situacao: 'ENVIADO' }])).toBe(2);
    expect(
      midiasNaoEnviadas([
        { tipo: 'FOTO', estado: 'aguardando' },
        { tipo: 'FOTO', estado: 'falhou' },
        { tipo: 'VIDEO', estado: 'enviando' },
        { tipo: 'FOTO', estado: 'enviada' },
      ]),
    ).toEqual({ fotos: 2, videos: 1 });
  });

  it('entram no aviso de sair com a concordância certa, sem o texto da nota', () => {
    expect(avisoAoSairComPendencias(0, 0, 0, { notas: 1 })).toBe(
      'Você tem 1 nota de exercício ainda não enviada. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(0, 0, 0, { notas: 2 })).toBe(
      'Você tem 2 notas de exercício ainda não enviadas. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(avisoAoSairComPendencias(0, 0, 0, { videos: 1 })).toBe(
      'Você tem 1 vídeo ainda não enviado. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.',
    );
    expect(descreverNaoEnviados(0, 0, 0, { fotos: 1, videos: 1 })).toMatchObject({ texto: '1 foto e 1 vídeo', enviado: 'enviados' });
    expect(descreverNaoEnviados(0, 0, 0, { fotos: 3 })).toMatchObject({ texto: '3 fotos', enviado: 'enviadas', esse: 'esses registros' });
    expect(descreverNaoEnviados(1, 0, 0, { notas: 1 })).toMatchObject({ texto: '1 treino e 1 nota de exercício', enviado: 'enviados' });
    expect(descreverNaoEnviados(0, 1, 0, { notas: 2 })).toMatchObject({ texto: 'mobilidade de 1 dia e 2 notas de exercício', enviado: 'enviadas' });
    expect(descreverNaoEnviados(1, 0, 0, { notas: 2, fotos: 1, videos: 1 })).toMatchObject({
      texto: '1 treino, 2 notas de exercício, 1 foto e 1 vídeo',
      enviado: 'enviados',
    });
  });

  it('com tudo enviado não há aviso', () => {
    const fila = {
      registros: [r('ENVIADO', '2026-10-07', 'a')],
      sessoesConcluidasNoAparelho: [],
      mobilidadeNoAparelho: [],
      aguaNoAparelho: [],
      notasNoAparelho: [{ situacao: 'ENVIADO' as const }],
      midias: [{ tipo: 'VIDEO' as const, estado: 'enviada' as const }],
    };
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho(fila))).toBeNull();
    expect(avisoAoSairComPendencias(0, 0, 0, {})).toBeNull();
  });

  it('naoEnviadosDoAparelho lê as notas e a mídia da fila', () => {
    expect(
      naoEnviadosDoAparelho({
        registros: [r('LOCAL', '2026-10-07', 'a')],
        sessoesConcluidasNoAparelho: [],
        mobilidadeNoAparelho: [],
        aguaNoAparelho: [],
        notasNoAparelho: [{ situacao: 'LOCAL' }],
        midias: [{ tipo: 'FOTO', estado: 'falhou' }],
      }),
    ).toEqual([1, 0, 0, { notas: 1, fotos: 1, videos: 0 }]);
  });
});

describe('cardio ainda não enviado', () => {
  it('conta cada registro na fila ou recusado (inclusive a exclusão) e entra na frase', () => {
    const contagem = naoEnviadosDoAparelho({
      registros: [], sessoesConcluidasNoAparelho: [], mobilidadeNoAparelho: [], aguaNoAparelho: [], notasNoAparelho: [], midias: [],
      cardiosNoAparelho: [{ situacao: 'LOCAL' }, { situacao: 'FALHOU' }, { situacao: 'ENVIADO' }],
    });
    expect(contagem[3]).toMatchObject({ cardios: 2 });
    expect(avisoAoSairComPendencias(...contagem)).toBe('Você tem 2 cardios ainda não enviados. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.');
    expect(avisoAoSairComPendencias(0, 0, 0, { cardios: 1 })).toContain('1 cardio ainda não enviado. Se sair, o envio fica guardado');
  });
});

describe('cronômetro do cardio em andamento', () => {
  const vazia = { registros: [], sessoesConcluidasNoAparelho: [], mobilidadeNoAparelho: [], aguaNoAparelho: [], notasNoAparelho: [], midias: [] };
  const cardioEmAndamento = { data: '2026-10-19', tipo: null, timer: { inicioEm: 0, pausadoEm: null } };

  it('entra no aviso do "Sair", sozinho ou depois do que falta enviar', () => {
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho({ ...vazia, cardioEmAndamento })))
      .toBe('Você tem um cardio em andamento, ainda não salvo. Sair o apaga.');
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho({ ...vazia, registros: [{ situacao: 'LOCAL', data: '2026-10-19', sessaoUid: 'a' }], cardioEmAndamento })))
      .toBe('Você tem 1 treino ainda não enviado. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo. Você tem um cardio em andamento, ainda não salvo. Sair o apaga.');
  });

  it('sem cronômetro, nada muda', () => {
    expect(avisoAoSairComPendencias(...naoEnviadosDoAparelho({ ...vazia, cardioEmAndamento: null }))).toBeNull();
  });
});

it('perdaAoApagar diz o que se perde, no singular e no plural, e nada quando não há o que enviar', () => {
  expect(perdaAoApagar(1, 0, 0, { fotos: 1 })).toBe('1 treino e 1 foto não serão enviados.');
  expect(perdaAoApagar(1)).toBe('1 treino não será enviado.');
  expect(perdaAoApagar(2)).toBe('2 treinos não serão enviados.');
  expect(perdaAoApagar(0, 0, 0, { fotos: 1 })).toBe('1 foto não será enviada.');
  expect(perdaAoApagar(0, 0, 0, { fotos: 2 })).toBe('2 fotos não serão enviadas.');
  expect(perdaAoApagar(0, 1)).toBe('Mobilidade de 1 dia não será enviada.');
  expect(perdaAoApagar(0, 0, 0, { digitados: 1 })).toBe('Você perde um treino digitado e ainda não salvo.');
  expect(perdaAoApagar(1, 0, 0, { digitados: 2, cardioEmAndamento: true })).toBe('1 treino não será enviado. Você também perde 2 treinos digitados e ainda não salvos. O cardio em andamento também é apagado.');
  expect(perdaAoApagar(0)).toBeNull();
  expect(perdaAoApagar(0, 0, 0, { cardioEmAndamento: true })).toBeNull();
});
