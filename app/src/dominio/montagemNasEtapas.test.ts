import type { EtapaRegistrada } from '../api/tipos';
import { registroComPlacas } from '../offline/repositorioLocal';
import { montagensDoAparelho, temAnilhas, totalDaMontagem, type MontagemDoAparelho } from './aparelho';
import { registroParaRepetir } from './cargaEAjustes';
import { aplicarAcao, avisoDoPesoPorPonto, baseDaProximaAcao, cargaComum, etapasDaSerie, montagemDasEtapas, volumeDaSerie, type RegistroAtual } from './etapas';
import { exercicio, serie } from './exemplosDeTreino.apoioTeste';
import { gravacaoDasDigitadas, pesoDaEtapa } from './pesoDasEtapas';
import { backoffPorPonto, ladoComPesos, pesoPorPontoDaSerie } from './pesoPorPonto';
import { marcaDoRegistro } from './recordesPessoais';
import { cargasPorDivisao } from './relatorio';
import { separarSeries } from './relatorioDoAluno';

const DIVISAO = [{ nome: 'Em cima', percentual: 10 }, { nome: 'No meio', percentual: 90 }];
const lado = (...pesos: number[]) => ladoComPesos(DIVISAO, pesos, [20, 10, 5, 2.5]);
const montagem = (cima = 10, meio = 90, aparelhoId = 'padrao-x'): MontagemDoAparelho =>
  ({ aparelhoId, apelido: 'Máquina 1', ajustes: [], esquerdo: lado(cima, meio), direito: lado(cima, meio) });
const feita = (posicao: number, carga: number | null, repeticoes = 4): EtapaRegistrada => ({ posicao, repeticoes, carga, situacao: 'FEITA' });
const naoFeita = (posicao: number): EtapaRegistrada => ({ posicao, repeticoes: null, carga: null, situacao: 'NAO_REALIZADA' });
const cluster = (cargas?: unknown[]) => etapasDaSerie(serie('c', { tecnica: { tipo: 'CLUSTER', blocos: [4, 4, 4], ...(cargas && { cargasDosBlocos: cargas }) } } as never))!;
const PREVISTAS = cluster();
const TODAS = [1, 2, 3];
const registro = (etapas: EtapaRegistrada[], m: MontagemDoAparelho | null = montagem(), extra: Partial<RegistroAtual> = {}): RegistroAtual =>
  ({ etapas, montagem: m, concluida: false, referenciaCarga: null, referenciaOrigem: null, ...extra });
const anilhas = (m: MontagemDoAparelho | null | undefined) => !!m && temAnilhas(m);

describe('montagem por ponto na série com etapas', () => {
  it('as anilhas ficam enquanto há etapa por fazer ou alguma feita usa o total', () => {
    expect(anilhas(montagemDasEtapas(montagem(), [], 3))).toBe(true);
    expect(anilhas(montagemDasEtapas(montagem(), [feita(1, 180)], 3))).toBe(true);
    expect(anilhas(montagemDasEtapas(montagem(), [feita(1, 180), feita(2, 200), feita(3, 180)], 3))).toBe(true);
    const nenhuma = montagemDasEtapas(montagem(), [feita(1, 180), feita(2, 180), naoFeita(3)], 3)!;
    expect(nenhuma).toMatchObject({ aparelhoId: 'padrao-x', apelido: 'Máquina 1', esquerdo: [], direito: [] });
    // Com um lado só não há total para conferir.
    expect(anilhas(montagemDasEtapas({ ...montagem(), direito: [] }, [feita(1, 1), feita(2, 1), feita(3, 1)], 3))).toBe(true);
    expect(montagemDasEtapas(null, [], 3)).toBeNull();
  });

  it('montar antes da primeira etapa grava a montagem sem marcar nada, e o ✓ a leva junto', () => {
    const montada = aplicarAcao(null, { tipo: 'MONTAR', montagem: montagem(), seguemASerie: TODAS }, 3, null)!;
    expect(montada).toMatchObject({ etapas: [], concluida: false, carga: null, repeticoes: null, montagem: montagem() });
    const um = aplicarAcao(montada, { tipo: 'FEITA', posicao: 1, repeticoes: 4, carga: 200 }, 3, null)!;
    expect(um).toMatchObject({ carga: 200, montagem: montagem() });
    // Desfazer a única etapa feita não perde a montagem.
    expect(aplicarAcao(um, { tipo: 'DESFAZER', posicao: 1 }, 3, null)).toMatchObject({ etapas: [], montagem: montagem() });
  });

  it('a etapa não mexida mostra o total montado, mesmo com outra mudada; a de carga própria fica de fora', () => {
    expect(pesoDaEtapa(3, PREVISTAS, [feita(1, 200), feita(2, 180)], montagem())).toEqual({ carga: 200, cargaExtra: null });
    // Sem montagem, o de sempre: o peso já dado na etapa de antes.
    expect(pesoDaEtapa(3, PREVISTAS, [feita(1, 200), feita(2, 180)], null).carga).toBe(180);
    const comPropria = cluster([null, null, { modo: 'PERCENTUAL_WS', percentual: 80 }]);
    expect(pesoDaEtapa(3, comPropria, [], montagem()).carga).toBeNull();
    expect(pesoDaEtapa(2, comPropria, [], montagem()).carga).toBe(200);
  });

  it('digitar só as repetições leva o total montado', () => {
    const g = gravacaoDasDigitadas({
      registro: registro([feita(1, 180)]), digitadas: [{ posicao: 2, repeticoes: 3 }], previstas: PREVISTAS, semCarga: false, referencia: null,
    })!;
    expect(g.etapas[1]).toMatchObject({ posicao: 2, repeticoes: 3, carga: 200 });
    expect(g.montagem).toEqual(montagem());
  });

  it('mudar a carga numa etapa deixa as outras como estão', () => {
    const tres = registro([feita(1, 200), feita(2, 200), feita(3, 200)], montagem(), { concluida: true });
    const g = aplicarAcao(tres, { tipo: 'EDITAR', posicao: 2, carga: 180 }, 3, null)!;
    expect(g.etapas.map((e) => e.carga)).toEqual([200, 180, 200]);
    expect(g.carga).toBeNull();
    expect(anilhas(g.montagem)).toBe(true);
  });

  it('sem etapa por fazer, mudar a montagem leva junto as que usavam o total de antes, e só elas', () => {
    const feito = registro([feita(1, 200), feita(2, 180), feita(3, 200)]);
    const g = aplicarAcao(feito, { tipo: 'MONTAR', montagem: montagem(20, 90), seguemASerie: TODAS }, 3, null)!;
    expect(g.etapas.map((e) => e.carga)).toEqual([220, 180, 220]);
    // Montando depois de registrar: vale a etapa cujo peso a folha mostrou (a última feita).
    const depois = aplicarAcao(registro([feita(1, 150), feita(2, 180), feita(3, 180)], null), { tipo: 'MONTAR', montagem: montagem(), seguemASerie: TODAS }, 3, null)!;
    expect(depois.etapas.map((e) => e.carga)).toEqual([150, 200, 200]);
    expect(anilhas(depois.montagem)).toBe(true);
    // Tirar a montagem não mexe nas cargas.
    const sem = aplicarAcao(g, { tipo: 'MONTAR', montagem: null, seguemASerie: TODAS }, 3, null)!;
    expect(sem.etapas.map((e) => e.carga)).toEqual([220, 180, 220]);
    expect(sem.montagem).toBeUndefined();
  });

  it('com etapa por fazer, o que já foi feito não muda', () => {
    const g = aplicarAcao(registro([feita(1, 200)]), { tipo: 'MONTAR', montagem: montagem(20, 90), seguemASerie: TODAS }, 3, null)!;
    expect(g.etapas.map((e) => e.carga)).toEqual([200]);
    const digitado = aplicarAcao(registro([feita(1, 180)], null), { tipo: 'MONTAR', montagem: montagem(), seguemASerie: TODAS }, 3, null)!;
    expect(digitado.etapas.map((e) => e.carga)).toEqual([180]);
  });

  it('o "Sim" da sugestão leva a divisão junto, sem passar por cima da que o aluno montou', () => {
    const acao = { tipo: 'FEITA', posicao: 1, repeticoes: 4, carga: 200, montagem: montagem() } as const;
    expect(aplicarAcao(null, acao, 3, null)!.montagem).toEqual(montagem());
    expect(aplicarAcao(registro([], montagem(20, 90)), acao, 3, null)!.montagem).toEqual(montagem(20, 90));
  });

  it('o salvamento atrasado não desfaz a montagem nova', () => {
    const nova = aplicarAcao(registro([]), { tipo: 'MONTAR', montagem: montagem(20, 90), seguemASerie: TODAS }, 3, null)!;
    expect(baseDaProximaAcao(registro([]), { execucao: 'x', gravacao: nova }, 'x').alcancou).toBe(false);
    expect(baseDaProximaAcao(registro([], montagem(20, 90)), { execucao: 'x', gravacao: nova }, 'x').alcancou).toBe(true);
  });

  it('o aviso só aparece quando alguma etapa tem outra carga', () => {
    expect(avisoDoPesoPorPonto(montagem(), [200, null, undefined], false)).toBeNull();
    expect(avisoDoPesoPorPonto(montagem(), [200, 180], false)).toBe('O peso por ponto vale só para as etapas com 200 kg. Nas outras fica só o total.');
    expect(avisoDoPesoPorPonto(montagem(), [180], true)).toBe('O peso por ponto vale só para os blocos com 200 kg. Nos outros fica só o total.');
    expect(avisoDoPesoPorPonto(null, [180], true)).toBeNull();
  });

  it('o aparelho guarda a montagem da série com etapas', () => {
    const dados = { etapas: [feita(1, 200)], carga: 200, montagem: montagem() } as unknown as Parameters<typeof registroComPlacas>[0];
    expect(registroComPlacas(dados).montagem).toEqual(montagem());
  });
});

describe('o que lê a série com etapas montada', () => {
  const etapas = [feita(1, 200), feita(2, 200), feita(3, 180)];

  it('volume soma cada etapa uma vez, sem a montagem, e o recorde continua sem contar etapas', () => {
    expect(volumeDaSerie({ carga: null, repeticoes: 12, concluida: true, etapas }, false)).toEqual({ valor: 200 * 4 * 2 + 180 * 4, completo: true });
    expect(marcaDoRegistro({ carga: 200, repeticoes: 12, concluida: true, etapas: [feita(1, 200)], montagem: montagem(), placas: null, pesoDaPlacaKg: null, cargaExtra: null })).toBeNull();
  });

  it('o histórico, o "Ver treino" e o PDF dizem o peso por ponto e o total montado, com o volume de cada etapa uma vez só', () => {
    const texto = 'Máquina 1 · Cada lado: 10\u00a0kg em cima · 90\u00a0kg no meio • 200\u00a0kg de anilhas';
    expect(montagensDoAparelho([{ montagem: montagem() }])).toBe(texto);
    const feitaNoDia = { id: 'r', serieUid: 'c', tipo: 'WS', trabalho: true, concluida: true, carga: null, repeticoes: 12, unidade: 'kg', observacao: null, etapas, montagem: montagem() };
    const [divisao] = cargasPorDivisao([{ data: '2026-10-19', sessoes: [{ sessaoUid: 's', sessao: 'A', planoVersaoId: 'v', exercicios: [
      { exercicioUid: 'e', exercicioId: 'x', nome: 'E', grupoMuscular: null, series: [feitaNoDia] },
    ] }] }] as never);
    const [linha] = divisao!.exercicios[0]!.linhas;
    expect(linha!.volume).toEqual({ valor: 200 * 4 * 2 + 180 * 4, completo: true });
    // É a mesma lista que "Por divisão" e o PDF das cargas escrevem.
    expect(montagensDoAparelho(linha!.montadas!)).toBe(texto);
  });

  it('a última vez oferece a divisão da série com etapas, com o total montado como carga', () => {
    const anterior = registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: null, etapas, montagem: montagem() }, guardada: null, aparelhos: [] })!;
    expect(anterior).toMatchObject({ carga: 200, cargaExtra: null, montagem: montagem() });
    // Sem anilhas, a série com etapas continua sem nada para repetir.
    expect(registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: 200, etapas }, guardada: null, aparelhos: [] })).toBeNull();
  });

  it('montada e não usada em nenhuma etapa feita: a última vez e o histórico não dizem as anilhas', () => {
    for (const semUso of [[], [feita(1, 180), feita(2, 180)]]) {
      expect(registroParaRepetir({ hoje: null, mesmaPrescricao: false, ultima: { carga: cargaComum(semUso), etapas: semUso, montagem: montagem() }, guardada: null, aparelhos: [] })).toBeNull();
      expect(montagensDoAparelho([{ montagem: montagem(), etapas: semUso }])).toBe('Máquina 1');
    }
    const b = serie('b', { carga: { modo: 'PERCENTUAL_WS', percentualMin: 80, percentualMax: 80 } });
    expect(backoffPorPonto({ serie: b, divisao: DIVISAO, ws: { carga: 180, montagem: montagem() }, academia: null })).toBeNull();
    // A série sem etapas (lista nula) continua como sempre.
    expect(montagensDoAparelho([{ montagem: montagem(), etapas: null }])).toContain('200\u00a0kg de anilhas');
  });

  it('o back-off sai em cada ponto quando as etapas da WS têm a carga montada', () => {
    const b = serie('b', { carga: { modo: 'PERCENTUAL_WS', percentualMin: 80, percentualMax: 80 } });
    const ws = { carga: cargaComum([feita(1, 200), feita(2, 200)]), montagem: montagem() };
    expect(backoffPorPonto({ serie: b, divisao: DIVISAO, ws, academia: null })!.totalKg).toBe(160);
    // Etapas com cargas diferentes: a WS fica sem carga comum e não há divisão de onde partir.
    expect(backoffPorPonto({ serie: b, divisao: DIVISAO, ws: { carga: cargaComum(etapas), montagem: montagem() }, academia: null })).toBeNull();
  });

  it('a série com etapas entra na sugestão por ponto', () => {
    const e = exercicio('e', { series: [serie('c', { tecnica: { tipo: 'CLUSTER', blocos: [4, 4] } as never })], perfilDeResistencia: { divisao: DIVISAO } });
    expect(pesoPorPontoDaSerie({
      exercicio: e, indice: 0, cargasDoDia: {}, registroDe: () => null, academia: null, cargaDeHoje: 200, sugestaoKg: 200,
      maquina: { aparelhoId: 'padrao-x', apelido: 'Máquina 1', ajustes: [] },
    })!.sugestao!.totalKg).toBe(200);
  });

  it('montagem de um lado só não tira a série com etapas da evolução: a carga de cada etapa é conhecida', () => {
    const umLado = { ...montagem(), direito: [] };
    expect(totalDaMontagem(umLado)).toBeNull();
    const dia = { data: '2026-10-19', sessoes: [{ sessaoUid: 's', sessao: 'A', exercicios: [{ exercicioUid: 'e', exercicioId: 'x', nome: 'E', series: [
      { trabalho: true, concluida: true, carga: 200, repeticoes: 8, unidade: 'kg', etapas, montagem: umLado },
    ] }] }] };
    expect(separarSeries([dia] as never).fora.montagemIncompleta).toBe(0);
  });
});

describe.each([2, 3, 4, 6])('com %d pontos', (n) => {
  // 10 kg em cada ponto de cada lado: o total é sempre 20 kg por ponto.
  const pontos = Array.from({ length: n }, (_, i) => ({ nome: `Ponto ${i + 1}`, percentual: 100 / n }));
  const um = ladoComPesos(pontos, pontos.map(() => 10), [10]);
  const m: MontagemDoAparelho = { aparelhoId: 'padrao-x', apelido: 'Máquina 1', ajustes: [], esquerdo: um, direito: um };
  const total = 20 * n;

  it('monta uma vez, cada etapa leva o total e o volume não conta em dobro', () => {
    let r = aplicarAcao(null, { tipo: 'MONTAR', montagem: m, seguemASerie: TODAS }, 3, null)!;
    for (const posicao of TODAS) {
      const { carga } = pesoDaEtapa(posicao, PREVISTAS, r.etapas, r.montagem);
      expect(carga).toBe(total);
      r = aplicarAcao(r, { tipo: 'FEITA', posicao, repeticoes: 4, carga }, 3, null)!;
    }
    expect(r).toMatchObject({ carga: total, montagem: m });
    expect(volumeDaSerie({ ...r, concluida: true }, false)).toEqual({ valor: total * 12, completo: true });
  });
});
