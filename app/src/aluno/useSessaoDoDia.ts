import { useAviso } from '../ui/Aviso';
import { textoDoErro } from '../ui/erros';
import { useEffect } from 'react';

import type { ExercicioPlano, Serie, UltimaCarga } from '../api/tipos';
import { pesoEfetivoDaPlaca, podeTrocarPorQualquerExercicio } from '../dominio/cargaEmPlacas';
import { exercicioPodeEmPlacas } from './exercicioEmPlacas';
import { ehSerieDeTrabalho, melhorUltimaCarga } from '../dominio/cargas';
import { configDoTreino } from '../dominio/metodologia';
import { semCargaNaSerieIlegivel } from '../dominio/modoDeCarga';
import { normalizarTreino } from '../dominio/editorTreino';
import { grupoDaMontagem } from '../dominio/aparelho';
import { chaveDaBaseDoDia, exercicioDoDia, foiTrocado, podeTrocarNoDia } from '../dominio/exercicioDoDia';
import type { SerieParaMarcar } from '../dominio/marcarTodas';
import { contextoDaSerie, situacaoDaPreenchida } from '../dominio/preenchidas';
import { rascunhoDaSerie, type MudancaDoRascunho, type ReferenciaDaSerie } from '../dominio/rascunhoDaSerie';
import { recordesDoExercicio, seriesComRecorde, type Recorde } from '../dominio/recordesPessoais';
import { podeRegistrarEm } from '../dominio/semana';
import { datasFuturasComRegistro } from '../dominio/moverTreinoParaHoje';
import { ultimaVez } from '../dominio/seriesAnteriores';
import { useAluno } from '../offline/AlunoProvider';
import type { SituacaoDaData } from '../dominio/datasDaDivisao';
import { useSessao } from '../sessao/SessaoProvider';
import { acabaOTreino, descansoAoMarcar } from './descansoDoGrupo';
import type { DadosSerie } from './ExercicioAluno';
import { useNomesDaTrocaLivre } from './nomesDaTrocaLivre';
import { todasAsSessoes } from '../dominio/semanasDoTreino';
import { useHojeIso } from './useDiaDeHoje';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Sessão do plano salvo em uma data (`?data=` da rota; sem ela, ou fora do que a API aceita, vale hoje). Junta o que as
 * telas do dia e do exercício precisam: registros da data, última carga e a gravação no aparelho.
 */
export function useSessaoDoDia(uid: string | undefined, dataDaRota: string | undefined) {
  const hoje = useHojeIso();
  const aluno = useAluno();
  const { retornoHabilitado, alunoTrocaLivre } = useSessao();
  const { avisar } = useAviso();
  const data = dataDaRota && ISO.test(dataDaRota) && podeRegistrarEm(dataDaRota, hoje) ? dataDaRota : hoje;
  const treino = aluno.pacote?.pacote.treino ?? null;
  // `normalizarTreino` é o do editor e descarta o `equipamento` (copiado na publicação, nunca digitado): aqui ele volta do pacote.
  const equipamentoDe = new Map(todasAsSessoes(treino?.conteudo).flatMap((s) => s.exercicios ?? []).map((e) => [e.uid, e.equipamento] as const));
  const sessao = treino
    ? todasAsSessoes(normalizarTreino(treino.conteudo)).filter((s) => s.uid === uid).map((s) => ({
        ...s, exercicios: s.exercicios.map((e) => (equipamentoDe.get(e.uid) ? { ...e, equipamento: equipamentoDe.get(e.uid) } : e)),
      }))[0]
    : undefined;
  // O nome da série de trabalho ("WS") sai da metodologia copiada na versão do treino; o do pacote é só a reserva.
  const base = aluno.pacote?.pacote.configuracao ?? { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };
  const config = configDoTreino(treino?.conteudo ?? {}, base);
  // O que já foi registrado no servidor (outro aparelho, ou antes de sair e entrar de novo) aparece como feito.
  const { carregarSemanaDoServidor } = aluno;
  useEffect(() => {
    void carregarSemanaDoServidor(data);
  }, [carregarSemanaDoServidor, data]);

  const registroDe = (serieUid: string) => (treino ? aluno.registroDe(treino.versaoId, serieUid, data) : undefined);
  /** A série está concluída nesta data (o `feita` das contagens de `dominio/semana` e `dominio/conclusaoDoTreino`). */
  const estaFeita = (serieUid: string) => !!registroDe(serieUid)?.concluida;
  // Troca do dia (Lote B): `e` é o exercício do dia (`diaDe`); trocado = o `exercicioId` difere do que o plano traz.
  const exerciciosDaVersao = treino ? todasAsSessoes(normalizarTreino(treino.conteudo)).flatMap((ss) => ss.exercicios) : [];
  const principalDe = (e: ExercicioPlano) => exerciciosDaVersao.find((x) => x.uid === e.uid);
  const trocado = (e: ExercicioPlano) => {
    const principal = principalDe(e);
    return !!principal && foiTrocado(principal, e);
  };
  /** Chave da base do dia do exercício (nula no dia trocado: não se lê nem se grava; ver `chaveDaBaseDoDia`). */
  const chaveDaBase = (e: ExercicioPlano) => {
    const principal = principalDe(e);
    return principal ? chaveDaBaseDoDia(principal, e, data) : `${e.uid}|${data}`;
  };
  // Troca livre (D9): os nomes escolhidos na busca ficam no aparelho; a série só leva o `exercicioId`.
  const { nomes: nomesDaTrocaLivre } = useNomesDaTrocaLivre();
  const contextoDoDia = (escolhida?: string | null) => ({ versaoId: treino?.versaoId ?? '', data, registros: aluno.registros, escolhida, nomesDaTrocaLivre });
  /** O exercício que vale hoje (com a alternativa ou o da troca livre no lugar do principal). `escolhida`: troca ainda sem série marcada. */
  const diaDe = (principal: ExercicioPlano, escolhida?: string | null) => (treino ? exercicioDoDia(principal, contextoDoDia(escolhida)) : principal);
  /** Dá para trocar (ou desfazer) agora: tem alternativa ou a troca livre ligada, e nenhuma série do exercício foi marcada hoje. */
  const podeTrocar = (principal: ExercicioPlano) =>
    // Série preenchida vai ser salva como feita (28/12): trocar agora a gravaria no exercício errado.
    !!treino && !principal.series.some((s) => { const r = rascunhoDe(diaDe(principal), s.uid); return !!r && situacaoDaPreenchida(r) === 'COMPLETA'; }) && podeTrocarNoDia(principal, contextoDoDia(), podeTrocarPorQualquerExercicio({ opcaoDaConsultoria: alunoTrocaLivre, exercicioId: principal.exercicioId }));
  // A base do dia é por exercício do plano e data: no dia trocado ela não vale (a do principal não é da alternativa) e
  // não se grava; a sugestão parte da última carga da alternativa (`ultimaCarga` por `exercicioId`) ou fica sem base.
  const cargaDoDia = (e: ExercicioPlano) => {
    const chave = chaveDaBase(e);
    return chave ? aluno.cargasDeTrabalho[chave] ?? null : null;
  };
  /** O cartão da lista do dia mostra a carga em placas (D22): o exercício do dia aceita placas e o aluno o escolheu em placas. */
  const placasDoCartao = (e: ExercicioPlano): { pesoKg: number } | null => {
    if (!exercicioPodeEmPlacas(e)) return null;
    const escolha = aluno.placasDoExercicio(e.exercicioId);
    return escolha.emPlacas ? { pesoKg: pesoEfetivoDaPlaca(escolha.pesoDaPlacaKg) } : null;
  };
  /** A divisão tem alguma série feita nesta data (o ✓ do chip em "Outras datas"). */
  const treinouEm = (d: string) =>
    !!sessao && !!treino && aluno.registros.some((r) => r.data === d && r.sessaoUid === sessao.uid && r.planoVersaoId === treino.versaoId && r.concluida);
  /** Datas desta divisão (neste plano) com série marcada: o "Outras datas" abre qualquer uma para continuar ou editar. */
  const datasComRegistro = [...new Set(
    !sessao || !treino ? [] : aluno.registros.filter((r) => r.sessaoUid === sessao.uid && r.planoVersaoId === treino.versaoId && r.concluida).map((r) => r.data),
  )];
  /** Concluída por inteiro = `TUDO`; "Fiz em parte" ou só com série marcada = `PARTE` (mesmo critério do selo da lista). */
  const situacaoEm = (d: string): SituacaoDaData => {
    if (!sessao || !treino) return null;
    const c = aluno.sessaoConcluidaDe(treino.versaoId, sessao.uid, d);
    if (c?.concluida) return c.resultado === 'PARCIAL' ? 'PARTE' : 'TUDO';
    return treinouEm(d) ? 'PARTE' : null;
  };

  /** Última carga de trabalho antes desta data: a mais recente entre o servidor e o que ficou no aparelho. */
  const ultimaCarga = (alvo: string | null | { uid: string; exercicioId: string | null }): UltimaCarga | null => {
    const exercicioId = alvo != null && typeof alvo === 'object' ? alvo.exercicioId : alvo;
    const uidLivre = alvo != null && typeof alvo === 'object' && alvo.exercicioId == null ? alvo.uid : null;
    if (!exercicioId && !uidLivre) return null;
    const doServidor = (exercicioId ? aluno.pacote?.pacote.ultimasCargas[exercicioId] : aluno.pacote?.pacote.ultimasCargasLivres?.[uidLivre ?? '']) ?? null;
    let ultima: UltimaCarga | null = doServidor && doServidor.data < data ? doServidor : null;
    for (const r of aluno.registros) {
      if ((exercicioId ? r.exercicioId === exercicioId : r.exercicioUid === uidLivre) && r.trabalho && r.carga != null && r.data < data) {
        ultima = melhorUltimaCarga(ultima, { carga: r.carga, repeticoes: r.repeticoes, data: r.data, placas: r.placas ?? null, pesoDaPlacaKg: r.pesoDaPlacaKg ?? null, cargaExtra: r.cargaExtra ?? null, ...(r.montagem && { perfilId: grupoDaMontagem(r.montagem) }) });
      }
    }
    return ultima;
  };

  /** Melhor serie de trabalho concluida hoje neste exercicio (maior carga; empate, mais repeticoes). */
  const cargaFeitaHoje = (e: ExercicioPlano): UltimaCarga | null => {
    let melhor: UltimaCarga | null = null;
    for (const r of aluno.registros) {
      if (r.exercicioUid === e.uid && r.data === data && r.trabalho && r.concluida && r.carga != null) {
        melhor = melhorUltimaCarga(melhor, { carga: r.carga, repeticoes: r.repeticoes, data: r.data, placas: r.placas ?? null, pesoDaPlacaKg: r.pesoDaPlacaKg ?? null, cargaExtra: r.cargaExtra ?? null, ...(r.montagem && { perfilId: grupoDaMontagem(r.montagem) }) });
      }
    }
    return melhor;
  };

  // Recordes pessoais (Engajamento 0.2): só com "Concluir treino" ligado e a lista no pacote (que a API só manda ligada).
  const recordesDoPacote = retornoHabilitado ? aluno.pacote?.pacote.recordes : undefined;
  const serieDaVersao = (planoVersaoId: string, serieUid: string): { exercicio: ExercicioPlano; serie: Serie } | null => {
    if (!treino || planoVersaoId !== treino.versaoId) return null;
    for (const ss of todasAsSessoes(normalizarTreino(treino.conteudo))) {
      for (const ex of ss.exercicios) {
        const achada = ex.series.find((x) => x.uid === serieUid);
        if (achada) return { exercicio: ex, serie: achada };
      }
    }
    return null;
  };
  /** Recordes de cada série do exercício nesta data (por `serieUid`; só as que têm). `marcacao` = a que ainda vai ser gravada. */
  const recordesDe = (e: ExercicioPlano, marcacao?: Parameters<typeof recordesDoExercicio>[0]['marcacao']): Record<string, Recorde[]> =>
    treino
      ? recordesDoExercicio({ recordes: recordesDoPacote, exercicio: e, metodologia: config.metodologia, versaoId: treino.versaoId, data, registros: aluno.registros, serieDaVersao, marcacao })
      : {};
  /** Séries com recorde no dia (a contagem do resumo), cada uma pelo exercício que valeu (a alternativa, se trocado). */
  const recordesNoDia = sessao ? seriesComRecorde(sessao.exercicios.map((e) => recordesDe(diaDe(e)))) : 0;

  // Coluna "Anterior" (Engajamento 0.3): a última vez de cada exercício, do pacote e do que o app conhece desta versão.
  const anterioresDoPacote = retornoHabilitado ? aluno.pacote?.pacote.anteriores : undefined;
  const ultimaVezDe = (e: ExercicioPlano) =>
    treino ? ultimaVez({ anteriores: anterioresDoPacote, exercicio: e, versaoId: treino.versaoId, data, registros: aluno.registros, exerciciosDaVersao, metodologia: config.metodologia }) : null;

  /** O registro que a série vira, com o que o servidor recusaria já tirado. Só com treino e sessão carregados. */
  const dadosDoRegistro = (e: ExercicioPlano, serieUid: string, dadosDaTela: DadosSerie) => {
    // Série de forma de carga que o app não lê: o ✓ e as repetições valem, a carga nunca (garantia única da regra, mesmo
    // que a tela deixasse passar um número).
    const d = semCargaNaSerieIlegivel(e.series.find((s) => s.uid === serieUid) ?? { carga: null }, dadosDaTela);
    // Placas só com carga (placas × peso): sem carga o servidor recusaria as placas, e a série volta a ficar sem nada.
    const placas = d.carga != null && d.placas != null ? { placas: d.placas, pesoDaPlacaKg: d.pesoDaPlacaKg ?? null } : { placas: null, pesoDaPlacaKg: null };
    const serie = e.series.find((s) => s.uid === serieUid);
    return {
      planoVersaoId: treino!.versaoId,
      sessaoUid: sessao!.uid,
      exercicioUid: e.uid,
      serieUid,
      exercicioId: e.exercicioId,
      trabalho: serie ? ehSerieDeTrabalho(serie) : false,
      data,
      carga: d.carga,
      repeticoes: d.repeticoes,
      concluida: d.concluida,
      observacao: null,
      etapas: d.etapas ?? null,
      referenciaCarga: d.referenciaCarga ?? null,
      referenciaOrigem: d.referenciaOrigem ?? null,
      ...placas,
      // Carga extra só junto da carga que é a soma dela (o repositório confere e descarta o que o servidor recusaria).
      cargaExtra: d.carga != null ? (d.cargaExtra ?? null) : null,
      // O repositório tira as anilhas quando a carga não é o total delas.
      montagem: d.montagem ?? null,
    };
  };

  /** Grava a série e devolve os recordes que ela bate (vazio se nenhum), para a tela avisar na hora. */
  const registrar = (e: ExercicioPlano, serieUid: string, dadosDaTela: DadosSerie): Recorde[] => {
    if (!treino || !sessao) return [];
    const dados = dadosDoRegistro(e, serieUid, dadosDaTela);
    const novos = dados.concluida
      ? recordesDe(e, { serieUid, carga: dados.carga, repeticoes: dados.repeticoes, concluida: true, placas: dados.placas, pesoDaPlacaKg: dados.pesoDaPlacaKg, cargaExtra: dados.cargaExtra, montagem: dados.montagem })[serieUid] ?? []
      : [];
    // Descanso da série, ou o do grupo quando a marcação fecha uma volta (superset, circuito...); ver `descansoAoMarcar`.
    const marcacao = { sessao, serieUid, concluida: estaFeita, metodologia: config.metodologia };
    const descanso = dados.concluida ? descansoAoMarcar({ ...marcacao, exercicioUid: e.uid }) : null;
    // A última série do treino encerra também o descanso que ainda corria: depois dela só falta concluir.
    if (dados.concluida && !estaFeita(serieUid) && acabaOTreino(marcacao)) aluno.pularDescanso();
    // O descanso final só começa se, ao fim da gravação, nenhuma pausa ou descanso mais novo tiver sido iniciado.
    const reserva = descanso ? aluno.reservarDescanso() : undefined;
    void aluno.registrar(dados).then(() => { if (descanso) aluno.iniciarDescanso(descanso, undefined, { reserva }); }).catch(erro => avisar(textoDoErro(erro), 'perigo'));
    return novos;
  };

  /**
   * "Marcar todas": grava as séries de uma vez (sem descanso nem aviso de recorde) e avisa com "Desfazer", que desmarca só as
   * que esta ação marcou e o aluno não mexeu depois. Todas entram na fila do aparelho antes de esperar a primeira, para a troca
   * de série não salvar o mesmo rascunho de novo.
   */
  const marcarTodas = async (e: ExercicioPlano, series: readonly SerieParaMarcar[]) => {
    if (!treino || !sessao) return;
    const dados = series.map((s) => dadosDoRegistro(e, s.serieUid, s.dados));
    const resultados = await Promise.allSettled(dados.map((d) => aluno.registrar(d)));
    const marcadas = resultados.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const falha = resultados.find((r) => r.status === 'rejected');
    const desfazer = marcadas.length ? {
      rotulo: 'Desfazer',
      aoTocar: () => void aluno.desfazerMarcacoes(marcadas).catch(() => avisar('Não foi possível desfazer. Desmarque a série na tela.', 'perigo')),
    } : undefined;
    if (falha) avisar(textoDoErro(falha.reason), 'perigo', desfazer);
    else avisar(marcadas.length === 1 ? '1 série marcada' : `${marcadas.length} séries marcadas`, 'sucesso', desfazer);
  };

  /** Onde mora o rascunho da série (`dominio/rascunhoDaSerie`): versão, exercício do plano e do dia, série e data do treino. */
  const referenciaDaSerie = (e: ExercicioPlano, serieUid: string): ReferenciaDaSerie => ({
    planoVersaoId: treino?.versaoId ?? '', exercicioUid: e.uid, exercicioId: e.exercicioId, serieUid, data,
  });
  /** O que o aluno digitou na série desde a última gravação dela; nulo = nada. */
  const rascunhoDe = (e: ExercicioPlano, serieUid: string) => (treino ? rascunhoDaSerie(aluno.rascunhosDeSerie, referenciaDaSerie(e, serieUid)) : null);
  /**
   * Guarda no aparelho a cada mudança (`null` apaga), com o que falta para a série valer sem o plano. Vira registro no ✓ ou
   * sozinho, ao trocar de série, sair ou ir para o fundo (`AlunoProvider.salvarPreenchidas`).
   */
  const salvarRascunho = (e: ExercicioPlano, serieUid: string, mudanca: MudancaDoRascunho | null) => {
    const serie = e.series.find((s) => s.uid === serieUid);
    if (treino && sessao && serie) aluno.salvarRascunhoDaSerie(referenciaDaSerie(e, serieUid), mudanca && { ...mudanca, contexto: contextoDaSerie(sessao, e, serie, config.metodologia) });
  };

  /** Tem número do aluno ainda sem registro (inclusive só o peso): libera o "Concluir treino", que pergunta por ela. */
  const estaPreenchida = (serieUid: string) => {
    if (estaFeita(serieUid)) return false;
    const e = sessao?.exercicios.find((x) => x.series.some((s) => s.uid === serieUid));
    const r = e && rascunhoDe(diaDe(e), serieUid);
    return !!r && !['NADA', 'INVALIDA'].includes(situacaoDaPreenchida(r));
  };

  /** Versão do plano, série e data: com a posição da etapa, a identidade da pausa entre etapas (`origemDaPausa`). */
  const chaveDaExecucao = (serieUid: string) => `${treino?.versaoId ?? ''}|${serieUid}|${data}`;

  return {
    carregado: !!aluno.pacote,
    hoje,
    data,
    treino,
    sessao,
    config,
    registroDe,
    estaFeita,
    estaPreenchida,
    cargaDoDia,
    placasDoCartao,
    treinouEm,
    datasComRegistro,
    /** Datas futuras desta divisão com série marcada (registro antigo, não conclui): o aviso "Mover para hoje". */
    datasFuturas: !sessao || !treino ? [] : datasFuturasComRegistro(aluno.registros, treino.versaoId, sessao.uid, hoje),
    moverParaHoje: (dataFutura: string) => (treino && sessao ? aluno.moverTreinoParaHoje({ planoVersaoId: treino.versaoId, sessaoUid: sessao.uid, data: dataFutura }) : Promise.resolve({ ok: false as const, motivo: 'Treino não carregado.' })),
    situacaoEm,
    ultimaCarga,
    cargaFeitaHoje,
    registrar,
    marcarTodas,
    recordesDe,
    recordesNoDia,
    ultimaVezDe,
    chaveDaExecucao,
    rascunhoDe,
    salvarRascunho,
    diaDe,
    podeTrocar,
    trocado,
    /**
     * "Começar treino" (D1): grava o início deste treino (só hoje; o provedor só grava com "Concluir treino" ligado e se ainda
     * não houver). Não espera nem trava a navegação: falha aqui deixa a 1ª série marcada como plano B.
     */
    comecar: () => {
      if (treino && sessao && data === hoje) void aluno.iniciarTreino({ planoVersaoId: treino.versaoId, sessaoUid: sessao.uid, data }).catch(() => null);
    },
    salvarCargaDoDia: (e: ExercicioPlano, carga: number | null) => {
      if (chaveDaBase(e)) void aluno.salvarCargaDeTrabalho(e.uid, data, carga);
    },
  };
}

export { caminhoDaConclusao, caminhoDaSessao } from './caminhosDoTreino';
