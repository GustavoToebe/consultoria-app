import {
  estadoDaFilaDeMidia, mensagemDoDescarte,
  camposDoInicio, duracaoPelasSeries, ERRO_DA_HORA, ERRO_DO_FIM, inicioDosCampos, inicioEDuracaoIniciais, nomeDoRegistro, opcoesDoDiaDoInicio, problemaDaMidia, problemaDoFim,
  segundosDoVideo, textoDaMidia, textoDoFimEstimado, vagasDaMidia, VIDEO_MUITO_GRANDE, VIDEO_SEM_DURACAO,
} from './salvarTreino';

const MB = 1_048_576;
const foto = { tipo: 'FOTO' as const };
const video = { tipo: 'VIDEO' as const };

describe('nomeDoRegistro', () => {
  it('em branco ou igual ao da sessão vira nulo; outro nome vai sem espaços nas pontas', () => {
    expect(nomeDoRegistro('   ', 'Peito')).toBeNull();
    expect(nomeDoRegistro(' Peito ', 'Peito')).toBeNull();
    expect(nomeDoRegistro('  Peito pesado ', 'Peito')).toBe('Peito pesado');
  });
});

describe('início editável', () => {
  it('oferece só o dia do treino e a véspera', () => {
    expect(opcoesDoDiaDoInicio('2026-12-01')).toEqual([
      { valor: '2026-12-01', rotulo: 'Dia do treino (01/12)' },
      { valor: '2026-11-30', rotulo: 'Véspera (30/11)' },
    ]);
  });

  it('abre com o início conhecido em dia e hora de Brasília', () => {
    // 21:30 UTC = 18:30 em Brasília.
    expect(camposDoInicio('2026-11-30T21:30:00.000Z', '2026-11-30')).toEqual({ dia: '2026-11-30', hora: '18:30' });
    // 02:10 UTC do dia 1 = 23:10 do dia 30 em Brasília: véspera do treino de 01/12.
    expect(camposDoInicio('2026-12-01T02:10:00.000Z', '2026-12-01')).toEqual({ dia: '2026-11-30', hora: '23:10' });
  });

  it('sem início, ou fora dos dois dias, a hora fica vazia (nada inventado)', () => {
    expect(camposDoInicio(null, '2026-11-30')).toEqual({ dia: '2026-11-30', hora: '' });
    expect(camposDoInicio('2026-11-27T12:00:00.000Z', '2026-11-30')).toEqual({ dia: '2026-11-30', hora: '' });
    expect(camposDoInicio('lixo', '2026-11-30')).toEqual({ dia: '2026-11-30', hora: '' });
  });

  it('dia e hora viram o instante; hora vazia = sem início; hora torta = erro', () => {
    expect(inicioDosCampos('2026-11-30', '18:30')).toEqual({ inicioEm: '2026-11-30T21:30:00.000Z' });
    expect(inicioDosCampos('2026-11-30', ' ')).toEqual({ inicioEm: null });
    expect(inicioDosCampos('2026-11-30', '25:00')).toEqual({ erro: ERRO_DA_HORA });
    expect(inicioDosCampos('2026-11-30', '18:3')).toEqual({ erro: ERRO_DA_HORA });
  });
});

describe('fim estimado', () => {
  it('mostra a hora do fim e o dia quando vira a meia-noite', () => {
    expect(textoDoFimEstimado('2026-11-30T21:30:00.000Z', 52 * 60)).toBe('Fim estimado: 19:22');
    expect(textoDoFimEstimado('2026-12-01T02:30:00.000Z', 60 * 60)).toBe('Fim estimado: 00:30 de 01/12');
    expect(textoDoFimEstimado(null, 600)).toBeNull();
    expect(textoDoFimEstimado('2026-11-30T21:30:00.000Z', 0)).toBeNull();
    expect(textoDoFimEstimado('2026-11-30T21:30:00.000Z', null)).toBeNull();
  });

  it('o fim não passa de agora (com 5 min de folga)', () => {
    const agora = new Date('2026-11-30T22:00:00.000Z');
    expect(problemaDoFim('2026-11-30T21:30:00.000Z', 30 * 60, agora)).toBeNull();
    expect(problemaDoFim('2026-11-30T21:30:00.000Z', 35 * 60, agora)).toBeNull();
    expect(problemaDoFim('2026-11-30T21:30:00.000Z', 36 * 60, agora)).toBe(ERRO_DO_FIM);
    expect(problemaDoFim(null, 36 * 60, agora)).toBeNull();
  });
});

describe('mídia', () => {
  it('duração do seletor: milissegundos no celular, segundos na web', () => {
    expect(segundosDoVideo(24_500, false)).toBe(24.5);
    expect(segundosDoVideo(24.5, true)).toBe(24.5);
    expect(segundosDoVideo(0, false)).toBeNull();
    expect(segundosDoVideo(null, true)).toBeNull();
  });

  it('até 4 fotos e 1 vídeo', () => {
    const tres = [foto, foto, foto];
    expect(vagasDaMidia(tres)).toEqual({ fotos: 1, video: true });
    expect(vagasDaMidia([...tres, foto, video])).toEqual({ fotos: 0, video: false });
    expect(textoDaMidia([foto, foto, video])).toBe('2 de 4 fotos · 1 de 1 vídeo');
    expect(problemaDaMidia({ tipo: 'FOTO', tamanho: 500_000, duracaoSegundos: null }, [foto, foto, foto, foto])).toBe('Até 4 fotos por treino.');
    expect(problemaDaMidia({ tipo: 'FOTO', tamanho: 500_000, duracaoSegundos: null }, tres)).toBeNull();
    expect(problemaDaMidia({ tipo: 'VIDEO', tamanho: MB, duracaoSegundos: 10 }, [video])).toBe('Só um vídeo por treino.');
  });

  it('vídeo acima de 30 s ou de 25 MB recebe a mesma frase; sem duração, pede outro', () => {
    expect(problemaDaMidia({ tipo: 'VIDEO', tamanho: MB, duracaoSegundos: 30 }, [])).toBeNull();
    expect(problemaDaMidia({ tipo: 'VIDEO', tamanho: MB, duracaoSegundos: 30.4 }, [])).toBe(VIDEO_MUITO_GRANDE);
    expect(problemaDaMidia({ tipo: 'VIDEO', tamanho: 25 * MB + 1, duracaoSegundos: 12 }, [])).toBe(VIDEO_MUITO_GRANDE);
    expect(problemaDaMidia({ tipo: 'VIDEO', tamanho: MB, duracaoSegundos: null }, [])).toBe(VIDEO_SEM_DURACAO);
    expect(VIDEO_MUITO_GRANDE).toBe('Vídeo muito grande. Escolha um de até 30 segundos.');
  });
});

describe('descarte', () => {
  it('diz quantas séries saem (todas), no singular ou no plural, e que não dá para desfazer', () => {
    expect(mensagemDoDescarte(6, 0)).toBe('Todas as 6 séries marcadas neste treino serão apagadas. Não dá para desfazer.');
    expect(mensagemDoDescarte(1, 0)).toBe('A série marcada neste treino será apagada. Não dá para desfazer.');
    expect(mensagemDoDescarte(0, 0)).toBe('Nenhuma série foi marcada neste treino. Não dá para desfazer.');
  });
  it('diz as notas só quando há, no singular ou no plural', () => {
    expect(mensagemDoDescarte(2, 1)).toBe('Todas as 2 séries marcadas neste treino serão apagadas. A nota do exercício também sai. Não dá para desfazer.');
    expect(mensagemDoDescarte(2, 3)).toBe('Todas as 2 séries marcadas neste treino serão apagadas. As 3 notas dos exercícios também saem. Não dá para desfazer.');
  });
  it('avisa que a mídia escolhida também sai', () => {
    expect(mensagemDoDescarte(1, 1, true)).toBe('A série marcada neste treino será apagada. A nota do exercício também sai. As fotos e o vídeo escolhidos também saem. Não dá para desfazer.');
  });
});

describe('estadoDaFilaDeMidia', () => {
  const item = (id: string, tipo: 'FOTO' | 'VIDEO', estado: 'aguardando' | 'enviando' | 'enviada' | 'falhou', motivo: string | null = null) => ({ id, tipo, estado, motivo });

  it('sem pendência nem falha, nada a mostrar', () => {
    expect(estadoDaFilaDeMidia([item('a', 'FOTO', 'enviada')])).toEqual({ pendentes: null, falhas: [], tituloDasFalhas: null });
  });

  it('conta o que espera por tipo e nomeia as falhas na ordem da fila', () => {
    const e = estadoDaFilaDeMidia([
      item('a', 'FOTO', 'enviada'),
      item('b', 'FOTO', 'aguardando'),
      item('c', 'VIDEO', 'enviando'),
      item('d', 'FOTO', 'falhou', 'Não foi possível enviar. Toque para tentar de novo.'),
      item('e', 'FOTO', 'falhou', 'O arquivo foi recusado pelo servidor.'),
    ]);
    expect(e.pendentes).toBe('1 foto e 1 vídeo aguardando envio.');
    expect(e.tituloDasFalhas).toBe('2 fotos não foram enviadas.');
    expect(e.falhas).toEqual([
      { id: 'd', nome: 'Foto 3', motivo: 'Não foi possível enviar. Toque para tentar de novo.', podeTentar: true },
      { id: 'e', nome: 'Foto 4', motivo: 'O arquivo foi recusado pelo servidor.', podeTentar: false },
    ]);
  });

  it('singular e vídeo', () => {
    expect(estadoDaFilaDeMidia([item('v', 'VIDEO', 'falhou', 'O arquivo não está mais neste aparelho.')]).tituloDasFalhas).toBe('1 vídeo não foi enviado.');
    expect(estadoDaFilaDeMidia([item('f', 'FOTO', 'falhou')]).tituloDasFalhas).toBe('1 foto não foi enviada.');
    expect(estadoDaFilaDeMidia([item('f', 'FOTO', 'aguardando'), item('g', 'FOTO', 'aguardando')]).pendentes).toBe('2 fotos aguardando envio.');
  });
});

describe('duração sem cronômetro (estimada pelas séries)', () => {
  const t = (hhmmss: string) => `2026-12-17T${hhmmss}.000Z`;
  const agora = new Date('2026-12-18T15:00:00.000Z');

  it('é a diferença entre a primeira e a última série marcada, na ordem que vierem', () => {
    expect(duracaoPelasSeries([t('18:52:00'), t('18:00:00'), t('18:30:00')])).toBe(52 * 60);
  });

  it('com uma série, sem horas legíveis, abaixo de 60 s ou acima de 6 h não há estimativa', () => {
    expect(duracaoPelasSeries([t('18:00:00')])).toBeNull();
    expect(duracaoPelasSeries(['lixo', t('18:00:00')])).toBeNull();
    expect(duracaoPelasSeries([t('18:00:00'), t('18:00:30')])).toBeNull();
    expect(duracaoPelasSeries([t('08:00:00'), t('15:00:00')])).toBeNull();
  });

  it('sem cronômetro (o início guardado é a primeira série): início da primeira e duração estimada, não até agora', () => {
    const r = inicioEDuracaoIniciais({ reaberto: false, inicioGuardado: t('18:00:00'), horasIso: [t('18:00:00'), t('18:52:00')], agora });
    expect(r).toEqual({ inicio: t('18:00:00'), segundos: 52 * 60, estimada: true });
  });

  it('com uma série só: duração em branco ("—") e a hora do início segue a da série', () => {
    const r = inicioEDuracaoIniciais({ reaberto: false, inicioGuardado: t('18:00:00'), horasIso: [t('18:00:00')], agora });
    expect(r).toEqual({ inicio: t('18:00:00'), segundos: null, estimada: false });
  });

  it('com cronômetro (início guardado antes da primeira série) vale agora menos o início, como sempre', () => {
    const r = inicioEDuracaoIniciais({ reaberto: false, inicioGuardado: t('17:50:00'), horasIso: [t('18:00:00'), t('18:52:00')], agora: new Date(t('18:55:00')) });
    expect(r).toEqual({ inicio: t('17:50:00'), segundos: 65 * 60, estimada: false });
  });

  it('treino reaberto mantém o que havia; sem início guardado e sem retorno ligado, a primeira série serve de início', () => {
    expect(inicioEDuracaoIniciais({ reaberto: true, inicioGuardado: t('18:00:00'), horasIso: [t('18:00:00'), t('18:52:00')], agora: new Date(t('19:00:00')) }).estimada).toBe(false);
    expect(inicioEDuracaoIniciais({ reaberto: false, inicioGuardado: null, horasIso: [t('18:00:00'), t('18:40:00')], agora })).toEqual({ inicio: t('18:00:00'), segundos: 40 * 60, estimada: true });
  });
});
