import { contraste } from '../tema/tokens';
import {
  canalDoAvisoDeDescanso, comportamentoNoPrimeiroPlano, conteudoDoAvisoDeDescanso, corDeDestaqueAoVivo, FUNDO_DO_CARTAO_AO_VIVO, horaDoAparelho,
  notificacaoAoVivo, padraoDeVibracao, passosDoHaptico, planoDeNotificacoes, PREFERENCIAS_DO_TREINO_FORA_PADRAO as PADRAO, reacaoAoToque,
  reacaoAoToqueNativo, serieEmFocoDeReserva, VERMELHO_OVERTRAINING, type SerieEmFoco,
} from './treinoForaDoApp';

const SERIE: SerieEmFoco = { sessaoUid: 's1', data: '2026-12-04', exercicioUid: 'e1', exercicioNome: 'Supino reto', serieNumero: 2, totalDeSeries: 4, carga: '70 kg', repeticoes: '9' };
const AGORA = new Date(2026, 11, 4, 15, 30, 0).getTime();
const AS_1534 = new Date(2026, 11, 4, 15, 34, 0).getTime();
const INICIO = new Date(2026, 11, 4, 15, 0, 0).getTime();

describe('canal do aviso de fim do descanso', () => {
  it('um id por combinação de lugar, som e vibração, e nenhum com o aviso desligado', () => {
    const ids = new Set<string>();
    for (const avisoDoDescanso of ['POR_CIMA', 'SO_BARRA'] as const) for (const somDoAviso of [true, false]) for (const vibracao of ['FORTE', 'MEDIA', 'FRACA', 'SEM'] as const) {
      ids.add(canalDoAvisoDeDescanso({ avisoDoDescanso, somDoAviso, vibracao })!.id);
    }
    expect(ids.size).toBe(16);
    expect(canalDoAvisoDeDescanso({ ...PADRAO, avisoDoDescanso: 'DESLIGADO' })).toBeNull();
  });
  it('por cima da tela é importância alta; só na barra, a padrão; o padrão de vibração segue a intensidade', () => {
    expect(canalDoAvisoDeDescanso(PADRAO)).toMatchObject({ importancia: 'ALTA', som: true, vibracao: padraoDeVibracao('MEDIA') });
    expect(canalDoAvisoDeDescanso({ ...PADRAO, avisoDoDescanso: 'SO_BARRA', somDoAviso: false, vibracao: 'SEM' })).toMatchObject({ importancia: 'PADRAO', som: false, vibracao: null });
  });
  it('cada intensidade tem um padrão próprio, cada vez mais longo, e SEM não vibra', () => {
    const soma = (i: Parameters<typeof padraoDeVibracao>[0]) => padraoDeVibracao(i)!.reduce((a, b) => a + b, 0);
    expect(soma('FRACA')).toBeLessThan(soma('MEDIA'));
    expect(soma('MEDIA')).toBeLessThan(soma('FORTE'));
    expect(padraoDeVibracao('SEM')).toBeNull();
  });
});

describe('vibração dentro do app', () => {
  it('um padrão por intensidade e nada com SEM', () => {
    expect(passosDoHaptico('SEM', 'leve')).toEqual([]);
    expect(passosDoHaptico('SEM', 'sucesso')).toEqual([]);
    expect(passosDoHaptico('FRACA', 'leve')).toEqual([{ estilo: 'Light', esperaMs: 0 }]);
    expect(passosDoHaptico('FORTE', 'leve')).toEqual([{ estilo: 'Heavy', esperaMs: 0 }]);
    expect(passosDoHaptico('FRACA', 'sucesso')).toHaveLength(1);
    expect(passosDoHaptico('MEDIA', 'sucesso')).toHaveLength(2);
    expect(passosDoHaptico('FORTE', 'sucesso')).toHaveLength(3);
  });
});

describe('notificação ao vivo', () => {
  const base = { treino: 'Treino A', serie: SERIE, inicioDoTreinoMs: INICIO, descansoTerminaEm: null as number | null, agora: AGORA, volume: '3.450 kg', corDaMarca: null, preferencias: PADRAO };
  const SEM_CARGA = { ...PADRAO, cargaNoBloqueio: false };
  const NOVENTA_S = AGORA + 90_000;

  it('em série: título do treino, selo, linha do exercício com carga, Tempo, sem descanso e só o "Concluir série"', () => {
    expect(notificacaoAoVivo(base)).toEqual({
      modo: 'SERIE', titulo: 'Treino A', selo: 'Série 2 de 4', exercicio: 'Supino reto · 70 kg × 9', inicioDoTreinoMs: INICIO,
      descansoTerminaEmMs: null, volume: '3.450 kg', corDeDestaque: VERMELHO_OVERTRAINING,
      botoes: { concluirSerie: true, ajustarDescanso: false }, descricao: 'Treino em andamento. Supino reto, série 2 de 4, 70 kg por 9.', promover: false, aoTerminar: null,
    });
  });
  it('em descanso: término, os três botões, descrição falada e a troca para "Hora da série" pronta', () => {
    const n = notificacaoAoVivo({ ...base, descansoTerminaEm: NOVENTA_S });
    expect(n).toMatchObject({ modo: 'DESCANSO', titulo: 'Treino A', descansoTerminaEmMs: NOVENTA_S, botoes: { concluirSerie: true, ajustarDescanso: true } });
    expect(n.descricao).toBe('Descanso de 1 minuto e 30 segundos, termina às 15:31. Próxima: Supino reto, série 2 de 4, 70 kg por 9.');
    expect(n.aoTerminar).toMatchObject({
      modo: 'HORA_DA_SERIE', titulo: 'Hora da série 2', descansoTerminaEmMs: null, aoTerminar: null, inicioDoTreinoMs: INICIO,
      botoes: { concluirSerie: true, ajustarDescanso: false }, descricao: 'Descanso acabou. Hora da série 2 de 4: Supino reto, 70 kg por 9.',
    });
  });
  it('descanso que já acabou: "Hora da série 2", sem término nem aoTerminar', () => {
    for (const fim of [AGORA, AGORA - 1]) {
      expect(notificacaoAoVivo({ ...base, descansoTerminaEm: fim })).toMatchObject({
        modo: 'HORA_DA_SERIE', titulo: 'Hora da série 2', selo: 'Série 2 de 4', descansoTerminaEmMs: null, aoTerminar: null,
        descricao: 'Descanso acabou. Hora da série 2 de 4: Supino reto, 70 kg por 9.',
      });
    }
  });
  it('o tempo falado do descanso arredonda para cima e fala minutos e segundos no singular e no plural', () => {
    const falado = (ms: number) => notificacaoAoVivo({ ...base, descansoTerminaEm: AGORA + ms }).descricao.split(',')[0];
    expect(falado(89_001)).toBe('Descanso de 1 minuto e 30 segundos');
    expect(falado(60_000)).toBe('Descanso de 1 minuto');
    expect(falado(120_000)).toBe('Descanso de 2 minutos');
    expect(falado(30_000)).toBe('Descanso de 30 segundos');
    expect(falado(1)).toBe('Descanso de 1 segundo');
    expect(falado(61_000)).toBe('Descanso de 1 minuto e 1 segundo');
  });
  it('sem carga no bloqueio: nenhuma carga em linha, volume ou descrição, também na troca do fim', () => {
    const n = notificacaoAoVivo({ ...base, descansoTerminaEm: NOVENTA_S, preferencias: SEM_CARGA });
    expect(n.exercicio).toBe('Supino reto');
    expect(n.volume).toBeNull();
    expect(n.descricao).toBe('Descanso de 1 minuto e 30 segundos, termina às 15:31. Próxima: Supino reto, série 2 de 4.');
    expect(n.aoTerminar?.descricao).toBe('Descanso acabou. Hora da série 2 de 4: Supino reto.');
    expect(JSON.stringify(n)).not.toMatch(/70 kg|3\.450/);
    expect(notificacaoAoVivo({ ...base, preferencias: SEM_CARGA }).descricao).toBe('Treino em andamento. Supino reto, série 2 de 4.');
  });
  it('carga sem repetições, série sem carga e volume ausente ("—")', () => {
    expect(notificacaoAoVivo({ ...base, serie: { ...SERIE, repeticoes: null } })).toMatchObject({ exercicio: 'Supino reto · 70 kg', descricao: 'Treino em andamento. Supino reto, série 2 de 4, 70 kg.' });
    expect(notificacaoAoVivo({ ...base, serie: { ...SERIE, carga: null } }).exercicio).toBe('Supino reto');
    expect(notificacaoAoVivo({ ...base, volume: '—' }).volume).toBeNull();
    expect(notificacaoAoVivo({ ...base, volume: null }).volume).toBeNull();
    expect(notificacaoAoVivo({ ...base, inicioDoTreinoMs: null }).inicioDoTreinoMs).toBeNull();
  });
  it('"Botão Concluir série" desligado tira os três botões, também no descanso', () => {
    const sem = { ...PADRAO, botaoConcluirSerie: false };
    expect(notificacaoAoVivo({ ...base, preferencias: sem }).botoes).toEqual({ concluirSerie: false, ajustarDescanso: false });
    expect(notificacaoAoVivo({ ...base, descansoTerminaEm: NOVENTA_S, preferencias: sem }).botoes).toEqual({ concluirSerie: false, ajustarDescanso: false });
  });
});

describe('cor de destaque', () => {
  it('o vermelho do Overtraining passa de 3:1 sobre o cartão', () => {
    expect(contraste(VERMELHO_OVERTRAINING, FUNDO_DO_CARTAO_AO_VIVO)).toBeGreaterThanOrEqual(3);
  });
  it('marca clara fica; marca escura, nula ou inválida cai no vermelho', () => {
    expect(corDeDestaqueAoVivo('#FFC107')).toBe('#FFC107');
    expect(corDeDestaqueAoVivo('#1A237E')).toBe(VERMELHO_OVERTRAINING);
    expect(corDeDestaqueAoVivo('#333333')).toBe(VERMELHO_OVERTRAINING);
    expect(corDeDestaqueAoVivo(null)).toBe(VERMELHO_OVERTRAINING);
    expect(corDeDestaqueAoVivo('FFC107')).toBe(VERMELHO_OVERTRAINING);
    expect(corDeDestaqueAoVivo('#12345')).toBe(VERMELHO_OVERTRAINING);
    expect(corDeDestaqueAoVivo('vermelho')).toBe(VERMELHO_OVERTRAINING);
  });
});

describe('conteúdo do aviso', () => {
  it('aviso: "Descanso acabou às 15:34" e o próximo, sem carga quando a preferência pede', () => {
    expect(horaDoAparelho(AS_1534)).toBe('15:34');
    expect(conteudoDoAvisoDeDescanso({ serie: SERIE, terminaEm: AS_1534, preferencias: PADRAO })).toEqual({
      titulo: 'Descanso acabou às 15:34', corpo: 'Próximo: Série 2 de 4 · Supino reto · 70 kg × 9', categoria: 'fim-do-descanso',
    });
    expect(conteudoDoAvisoDeDescanso({ serie: SERIE, terminaEm: AS_1534, preferencias: { ...PADRAO, cargaNoBloqueio: false } }).corpo).toBe('Próximo: Série 2 de 4 · Supino reto');
  });
});

describe('plano de notificações', () => {
  const base = {
    emAndamento: true, permitido: true, serie: SERIE, descansoTerminaEm: null, agora: AGORA, preferencias: PADRAO,
    treino: 'Treino A', inicioDoTreinoMs: INICIO, volume: '3.450 kg', corDaMarca: '#FFC107',
  };
  it('sem treino em andamento (inclui "Concluir treino" desligado), sem permissão ou sem série em foco: nada', () => {
    expect(planoDeNotificacoes({ ...base, emAndamento: false })).toEqual({ fixa: null, fim: null });
    expect(planoDeNotificacoes({ ...base, permitido: false })).toEqual({ fixa: null, fim: null });
    expect(planoDeNotificacoes({ ...base, serie: null })).toEqual({ fixa: null, fim: null });
  });
  it('treino sem descanso: só a fixa ao vivo, em série, com a cor da marca', () => {
    const p = planoDeNotificacoes(base);
    expect(p.fixa).toMatchObject({ modo: 'SERIE', titulo: 'Treino A', inicioDoTreinoMs: INICIO, volume: '3.450 kg', corDeDestaque: '#FFC107' });
    expect(p.fim).toBeNull();
  });
  it('com descanso: a fixa entra em descanso e o aviso é agendado para o fim, no canal da preferência', () => {
    const p = planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534 });
    expect(p.fixa).toMatchObject({ modo: 'DESCANSO', descansoTerminaEmMs: AS_1534, aoTerminar: { modo: 'HORA_DA_SERIE' } });
    expect(p.fim).toMatchObject({ quandoMs: AS_1534, canal: { importancia: 'ALTA' } });
  });
  it('descanso que já passou não agenda nada e a fixa vira "Hora da série"', () => {
    const p = planoDeNotificacoes({ ...base, descansoTerminaEm: AGORA - 1 });
    expect(p.fim).toBeNull();
    expect(p.fixa).toMatchObject({ modo: 'HORA_DA_SERIE', titulo: 'Hora da série 2' });
  });
  it('as preferências são independentes: sem notificação fixa o aviso continua; sem aviso a fixa continua', () => {
    expect(planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534, preferencias: { ...PADRAO, notificacaoDoTreino: false } })).toMatchObject({ fixa: null, fim: { quandoMs: AS_1534 } });
    expect(planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534, preferencias: { ...PADRAO, avisoDoDescanso: 'DESLIGADO' } })).toMatchObject({ fim: null, fixa: { modo: 'DESCANSO' } });
  });
});

describe('série em foco de reserva (app reaberto)', () => {
  const sessao = { uid: 's1', exercicios: [{ uid: 'e1', nome: 'Supino', series: [{ uid: 'a' }, { uid: 'b' }] }, { uid: 'e2', nome: 'Remada', series: [{ uid: 'c' }] }] } as never;
  it('o primeiro exercício com série por fazer, sem carga; tudo feito = null', () => {
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', (u) => u === 'a')).toMatchObject({ exercicioUid: 'e1', exercicioNome: 'Supino', serieNumero: 2, totalDeSeries: 2, carga: null });
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', (u) => u !== 'c')).toMatchObject({ exercicioUid: 'e2', serieNumero: 1 });
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', () => true)).toBeNull();
    // Aquecimento em branco (a) não é a série da vez, nem quando é a única que sobrou.
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', () => false, (s) => s.uid === 'a')).toMatchObject({ exercicioUid: 'e1', serieNumero: 2 });
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', (u) => u !== 'a', (s) => s.uid === 'a')).toBeNull();
  });
});

describe('primeiro plano e toque', () => {
  it('o aviso do fim do descanso não aparece com o app aberto; o resto segue como antes', () => {
    expect(comportamentoNoPrimeiroPlano('treino-fim-do-descanso')).toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
    expect(comportamentoNoPrimeiroPlano(undefined)).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false });
  });
  it('aviso: corpo e "Próxima série" abrem o treino; "+30 s" estende o descanso; notificação de outro tipo (inclui a fixa antiga) é ignorada', () => {
    const aviso = { tipo: 'treino-fim-do-descanso' };
    expect(reacaoAoToque(aviso, 'expo.modules.notifications.actions.DEFAULT')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToque(aviso, 'proxima-serie')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToque(aviso, 'mais-30')).toEqual({ tipo: 'MAIS_DESCANSO', segundos: 30 });
    expect(reacaoAoToque({ tipo: 'treino-fixa' }, 'concluir-serie')).toEqual({ tipo: 'IGNORAR' });
    expect(reacaoAoToque({ tipo: 'compromisso' }, 'mais-30')).toEqual({ tipo: 'IGNORAR' });
    expect(reacaoAoToque(null, 'x')).toEqual({ tipo: 'IGNORAR' });
  });
  it('fixa ao vivo: corpo e "Concluir série" abrem o treino; "+15 s" e "Pular descanso" mexem no descanso; o resto é ignorado', () => {
    expect(reacaoAoToqueNativo('abrir')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToqueNativo('concluir-serie')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToqueNativo('mais-15')).toEqual({ tipo: 'MAIS_DESCANSO', segundos: 15 });
    expect(reacaoAoToqueNativo('pular')).toEqual({ tipo: 'PULAR_DESCANSO' });
    expect(reacaoAoToqueNativo('mais-30')).toEqual({ tipo: 'IGNORAR' });
    expect(reacaoAoToqueNativo('')).toEqual({ tipo: 'IGNORAR' });
  });
});
