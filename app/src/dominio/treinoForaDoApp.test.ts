import {
  canalDoAvisoDeDescanso, comportamentoNoPrimeiroPlano, conteudoDaNotificacaoFixa, conteudoDoAvisoDeDescanso, horaDoAparelho, padraoDeVibracao,
  passosDoHaptico, planoDeNotificacoes, PREFERENCIAS_DO_TREINO_FORA_PADRAO as PADRAO, reacaoAoToque, serieEmFocoDeReserva, type SerieEmFoco,
} from './treinoForaDoApp';

const SERIE: SerieEmFoco = { sessaoUid: 's1', data: '2026-12-04', exercicioUid: 'e1', exercicioNome: 'Supino reto', serieNumero: 2, totalDeSeries: 4, carga: '70 kg', repeticoes: '9' };
const AGORA = new Date(2026, 11, 4, 15, 30, 0).getTime();
const AS_1534 = new Date(2026, 11, 4, 15, 34, 0).getTime();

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

describe('conteúdo', () => {
  it('fixa: exercício, "Série 2 de 4" e "70 kg × 9", com o botão da preferência', () => {
    expect(conteudoDaNotificacaoFixa({ serie: SERIE, descansoAte: null, preferencias: PADRAO })).toEqual({
      titulo: 'Supino reto', corpo: 'Série 2 de 4\n70 kg × 9', categoria: 'treino-com-botao',
    });
    expect(conteudoDaNotificacaoFixa({ serie: SERIE, descansoAte: null, preferencias: { ...PADRAO, botaoConcluirSerie: false } }).categoria).toBeNull();
  });
  it('fixa sem carga na tela de bloqueio ou sem carga na série mostra só exercício e série', () => {
    expect(conteudoDaNotificacaoFixa({ serie: SERIE, descansoAte: null, preferencias: { ...PADRAO, cargaNoBloqueio: false } }).corpo).toBe('Série 2 de 4');
    expect(conteudoDaNotificacaoFixa({ serie: { ...SERIE, carga: null, repeticoes: null }, descansoAte: null, preferencias: PADRAO }).corpo).toBe('Série 2 de 4');
    expect(conteudoDaNotificacaoFixa({ serie: { ...SERIE, repeticoes: null }, descansoAte: null, preferencias: PADRAO }).corpo).toBe('Série 2 de 4\n70 kg');
  });
  it('fixa no descanso: "Descanso até 15:34" e a série seguinte', () => {
    expect(horaDoAparelho(AS_1534)).toBe('15:34');
    expect(conteudoDaNotificacaoFixa({ serie: SERIE, descansoAte: AS_1534, preferencias: PADRAO }).corpo).toBe('Descanso até 15:34\nPróxima: Série 2 de 4 · 70 kg × 9');
    expect(conteudoDaNotificacaoFixa({ serie: SERIE, descansoAte: AS_1534, preferencias: { ...PADRAO, cargaNoBloqueio: false } }).corpo).toBe('Descanso até 15:34\nPróxima: Série 2 de 4');
  });
  it('aviso: "Descanso acabou às 15:34" e o próximo, sem carga quando a preferência pede', () => {
    expect(conteudoDoAvisoDeDescanso({ serie: SERIE, terminaEm: AS_1534, preferencias: PADRAO })).toEqual({
      titulo: 'Descanso acabou às 15:34', corpo: 'Próximo: Série 2 de 4 · Supino reto · 70 kg × 9', categoria: 'fim-do-descanso',
    });
    expect(conteudoDoAvisoDeDescanso({ serie: SERIE, terminaEm: AS_1534, preferencias: { ...PADRAO, cargaNoBloqueio: false } }).corpo).toBe('Próximo: Série 2 de 4 · Supino reto');
  });
});

describe('plano de notificações', () => {
  const base = { emAndamento: true, permitido: true, serie: SERIE, descansoTerminaEm: null, agora: AGORA, preferencias: PADRAO };
  it('sem treino em andamento (inclui "Concluir treino" desligado), sem permissão ou sem série em foco: nada', () => {
    expect(planoDeNotificacoes({ ...base, emAndamento: false })).toEqual({ fixa: null, fim: null });
    expect(planoDeNotificacoes({ ...base, permitido: false })).toEqual({ fixa: null, fim: null });
    expect(planoDeNotificacoes({ ...base, serie: null })).toEqual({ fixa: null, fim: null });
  });
  it('treino sem descanso: só a fixa', () => {
    const p = planoDeNotificacoes(base);
    expect(p.fixa?.titulo).toBe('Supino reto');
    expect(p.fim).toBeNull();
  });
  it('com descanso: a fixa muda e o aviso é agendado para o fim, no canal da preferência', () => {
    const p = planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534 });
    expect(p.fixa?.corpo).toContain('Descanso até 15:34');
    expect(p.fim).toMatchObject({ quandoMs: AS_1534, canal: { importancia: 'ALTA' } });
  });
  it('descanso que já passou não agenda nada e a fixa volta ao normal', () => {
    const p = planoDeNotificacoes({ ...base, descansoTerminaEm: AGORA - 1 });
    expect(p.fim).toBeNull();
    expect(p.fixa?.corpo).toBe('Série 2 de 4\n70 kg × 9');
  });
  it('as preferências são independentes: sem notificação fixa o aviso continua; sem aviso a fixa continua', () => {
    expect(planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534, preferencias: { ...PADRAO, notificacaoDoTreino: false } })).toMatchObject({ fixa: null, fim: { quandoMs: AS_1534 } });
    expect(planoDeNotificacoes({ ...base, descansoTerminaEm: AS_1534, preferencias: { ...PADRAO, avisoDoDescanso: 'DESLIGADO' } })).toMatchObject({ fim: null, fixa: { titulo: 'Supino reto' } });
  });
});

describe('série em foco de reserva (app reaberto)', () => {
  const sessao = { uid: 's1', exercicios: [{ uid: 'e1', nome: 'Supino', series: [{ uid: 'a' }, { uid: 'b' }] }, { uid: 'e2', nome: 'Remada', series: [{ uid: 'c' }] }] } as never;
  it('o primeiro exercício com série por fazer, sem carga; tudo feito = null', () => {
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', (u) => u === 'a')).toMatchObject({ exercicioUid: 'e1', exercicioNome: 'Supino', serieNumero: 2, totalDeSeries: 2, carga: null });
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', (u) => u !== 'c')).toMatchObject({ exercicioUid: 'e2', serieNumero: 1 });
    expect(serieEmFocoDeReserva(sessao, '2026-12-04', () => true)).toBeNull();
  });
});

describe('primeiro plano e toque', () => {
  it('o aviso do fim do descanso não aparece com o app aberto; a fixa só entra na lista; o resto segue como antes', () => {
    expect(comportamentoNoPrimeiroPlano('treino-fim-do-descanso')).toEqual({ shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false });
    expect(comportamentoNoPrimeiroPlano('treino-fixa')).toMatchObject({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false });
    expect(comportamentoNoPrimeiroPlano(undefined)).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false });
  });
  it('corpo, "Concluir série" e "Próxima série" abrem o treino; "+30 s" estende o descanso; notificação de outro tipo é ignorada', () => {
    const fixa = { tipo: 'treino-fixa' };
    expect(reacaoAoToque(fixa, 'expo.modules.notifications.actions.DEFAULT')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToque(fixa, 'concluir-serie')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToque({ tipo: 'treino-fim-do-descanso' }, 'proxima-serie')).toEqual({ tipo: 'ABRIR_NO_TREINO' });
    expect(reacaoAoToque({ tipo: 'treino-fim-do-descanso' }, 'mais-30')).toEqual({ tipo: 'MAIS_DESCANSO', segundos: 30 });
    expect(reacaoAoToque({ compromisso: true }, 'mais-30')).toEqual({ tipo: 'IGNORAR' });
    expect(reacaoAoToque(null, 'x')).toEqual({ tipo: 'IGNORAR' });
  });
});
