import { BotaoProximoDoExercicio, TituloDoExercicio } from '../../../../aluno/TituloDoExercicio';
import { AvisoDeRecorde, type RecordeParaAvisar } from '../../../../aluno/AvisoDeRecorde';
import { CabecalhoDoGrupo } from '../../../../aluno/CabecalhoDoGrupo';
import { DescansoManual } from '../../../../aluno/DescansoManual';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRight, List } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CartaoExercicioDoDia } from '../../../../aluno/CartaoExercicioDoDia';
import { ConcluirTreino } from '../../../../aluno/ConcluirTreino';
import { ExercicioAluno } from '../../../../aluno/ExercicioAluno';
import { colunaDasSeriesNoBloco, colunasDoExercicio, FOLGA_NO_FIM_DA_ROLAGEM } from '../../../../aluno/exercicio/colunasDoExercicio';
import { BarraDescanso } from '../../../../aluno/BarraDescanso';
import { SeloSincronizacao } from '../../../../aluno/SeloSincronizacao';
import { TopoDoExercicio } from '../../../../aluno/TopoDoExercicio';
import { NOTA_DO_SALVAMENTO } from '../../../../aluno/treino/PecasDoDia';
import { HistoricoDoExercicio, PorDataDoHistorico, RecentesDoHistorico, temHistorico } from '../../../../aluno/HistoricoDoExercicio';
import { exercicioPodeEmPlacas } from '../../../../aluno/exercicioEmPlacas';
import { ehExercicioDeCardio } from '../../../../aluno/serieDoAluno';
import { TrocarSoHoje } from '../../../../aluno/TrocarSoHoje';
import { useTreinoEmAndamentoAtual } from '../../../../aluno/barra/TreinoEmAndamento';
import { useAnotarAquecimento } from '../../../../aluno/useAnotarAquecimento';
import { useSairDaExecucao } from '../../../../aluno/useSairDaExecucao';
import { useSessao } from '../../../../sessao/SessaoProvider';
import { useTelaAcesa } from '../../../../aluno/useTelaAcesa';
import { abrirVideoDoExercicio } from '../../../../offline/videoDoExercicioDoAluno';
import { useAluno, useAparelhosDoAluno, usePlacasDoExercicio } from '../../../../offline/AlunoProvider';
import { SentiDor } from '../../../../aluno/SentiDor';
import { caminhoDaSessao, useSessaoDoDia } from '../../../../aluno/useSessaoDoDia';
import type { ExercicioPlano } from '../../../../api/tipos';
import { placasDaSugestao, pesoEfetivoDaPlaca, textoDasPlacas } from '../../../../dominio/cargaEmPlacas';
import { calcularCargasDoExercicio, cargaQueContaComoReferencia, sobeDaAnterior } from '../../../../dominio/cargas';
import { posicaoNoGrupo } from '../../../../dominio/combinacoes';
import { cargaIlegivel as cargaDeFormaDesconhecida } from '../../../../dominio/modoDeCarga';
import { etapasDaSerie } from '../../../../dominio/etapas';
import type { SerieEmFoco } from '../../../../dominio/treinoForaDoApp';
import { textoDaCarga, type UnidadeDeCarga } from '../../../../dominio/unidadeDeCarga';
import { useUnidadeDeCarga } from '../../../../ui/unidadeDeCargaEmUso';
import { contagemDeSeries, podeConcluirEm } from '../../../../dominio/conclusaoDoTreino';
import { concluirEmDestaque } from '../../../../dominio/destaqueDaConclusao';
import { dataCurta } from '../../../../dominio/formatos';
import { textoDaContagem } from '../../../../dominio/recordesPessoais';
import { contagemDoExercicio } from '../../../../dominio/semana';
import { ehSerieSomenteGuia } from '../../../../dominio/metodologia';
import { indiceDaSerieAtiva, progressoDosExercicios, topoDoExercicio } from '../../../../dominio/telaDoExercicio';
import { situacaoDaPreenchida } from '../../../../dominio/preenchidas';
import { vezNoGrupo } from '../../../../dominio/vezNoGrupo';
import { espaco, faixaDeLargura, fontes } from '../../../../tema/tokens';
import { Botao } from '../../../../ui/Botao';
import { Cabecalho } from '../../../../ui/Cabecalho';
import { Cartao } from '../../../../ui/Cartao';
import { Esqueleto } from '../../../../ui/Esqueleto';
import { LinhaDeAcoes } from '../../../../ui/LinhaDeAcoes';
import { Vazio } from '../../../../ui/Estados';
import { Tela } from '../../../../ui/Tela';
import { Texto } from '../../../../ui/Texto';
import { useTema } from '../../../../tema/TemaProvider';
import { cargasPossiveisDoExercicio } from '../../../../dominio/cargasPossiveis';
import { maquinaDoExercicio } from '../../../../dominio/aparelho';
import { kgDasPlacas } from '../../../../dominio/pilhaDaMaquina';

import { useComecarTreino } from '../../../../aluno/barra/useComecarTreino';
import { useSalvarSozinho } from '../../../../aluno/useSalvarSozinho';
import { AlvoDoVidro } from '../../../../ui/Vidro';

/**
 * Um exercício da sessão: séries em cartões para registrar carga e repetições. No rodapé, "Próximo" e, logo abaixo,
 * "Anterior" e "Lista do dia", para o aluno andar fora de ordem sem precisar subir até a seta do topo (pedido do
 * Saraiva na reunião de 17/10: o aluno pula exercício, troca a ordem e volta à lista quando quer). Num bi-set,
 * supersérie ou circuito o "Próximo" é a vez no grupo (`vezNoGrupo`) até o grupo acabar; no último exercício,
 * "Concluir treino" com o resumo do dia (com a chave do retorno desligada, "Voltar à lista do dia", secundário).
 */
export default function ExercicioDaSessao() {
  const { uid, exercicio: exercicioUid, data: dataDaRota } = useLocalSearchParams<{ uid: string; exercicio: string; data?: string }>();
  const dia = useSessaoDoDia(uid, dataDaRota);
  useTelaAcesa();
  const { online, iniciarDescanso, cancelarDescansoDe, demonstracoes, repositorio, sessaoConcluidaDe, notaDoExercicio, vistoDaNota, ultimaNotaDoExercicio, salvarNotaDoExercicio } = useAluno();
  const { retornoHabilitado } = useSessao();
  const anotar = useAnotarAquecimento();
  const { sessao, data } = dia;
  const voltar = caminhoDaSessao(uid ?? '', data);
  // Aviso de recorde pessoal no topo (Engajamento 0.2): aparece na hora em que a série é marcada, sem internet.
  const [aviso, setAviso] = useState<RecordeParaAvisar | null>(null);
  const contador = useRef(0);
  const fecharAviso = useCallback(() => setAviso(null), []);
  // O que passa por baixo do aviso (vidro, D11): no Android o blur só lê o que está dentro deste alvo, irmão do aviso.
  const alvoDoVidro = useRef<View>(null);
  // "Trocar só hoje" ainda sem série marcada: só na tela (decisão do plano), presa a este exercício e data.
  const [escolha, setEscolha] = useState<{ chave: string; exercicioId: string | null } | null>(null);
  const chaveDaEscolha = `${exercicioUid ?? ''}|${data}`;
  // Web larga: as colunas saem da largura útil medida (o bloco do conteúdo) e da faixa da área da rota, a mesma régua que a
  // `Tela` passa ao `ExercicioAluno` (`colunasDoExercicio`); a barra fixa de baixo, fora da rolagem, se alinha às séries.
  const [area, setArea] = useState<number | null>(null);
  const [larguraDaRota, setLarguraDaRota] = useState(0);
  // A barra de rolagem da página desloca o bloco do conteúdo em relação à janela: o topo e a barra de baixo se alinham ao
  // bloco MEDIDO (posição a partir da borda da rota), não a uma conta pela janela.
  const raiz = useRef<View>(null);
  const blocoMedido = useRef<View>(null);
  const [bloco, setBloco] = useState<{ esquerda: number; largura: number } | null>(null);
  const medirBloco = () => {
    blocoMedido.current?.measureInWindow((x, _y, largura) => {
      raiz.current?.measureInWindow((xDaRaiz) => {
        const esquerda = Math.round(x - xDaRaiz);
        setBloco((antes) => (antes && antes.esquerda === esquerda && antes.largura === largura ? antes : { esquerda, largura }));
      });
    });
  };
  // As barras desta rota (topo e rodapé) ficam fora da rolagem: a coluna do exercício só pode ter a altura da área que rola
  // (medida), menos o que a rolagem põe embaixo dela no fim (`FOLGA_NO_FIM_DA_ROLAGEM`).
  const janela = useWindowDimensions();
  const [alturaDaRolagem, setAlturaDaRolagem] = useState<number | null>(null);
  // A barra do treino em andamento volta para este exercício. A seta do topo e o voltar do Android voltam UMA tela, para a
  // divisão (pedido do Gustavo, 01/12, no lugar do "sair para a tela Treino" de 30/11), com a guarda de saída; a navegação de
  // baixo e a barra voltam e o treino segue contando (`useSairDaExecucao`).
  const andamento = useTreinoEmAndamentoAtual();
  const marcarExercicio = andamento?.marcarExercicio;
  useEffect(() => {
    if (uid && exercicioUid && marcarExercicio) marcarExercicio(uid, data, exercicioUid);
  }, [uid, data, exercicioUid, marcarExercicio]);
  const sair = useSairDaExecucao(voltar);
  // "Digitou, salvou" (28/12): trocou de série ou de exercício, ou saiu da tela, o preenchido vira registro (sem descanso).
  const salvarSozinho = useSalvarSozinho();
  const { comecar, recusado, painel } = useComecarTreino();
  const mesmoTreino = andamento?.andamento?.sessao.uid === uid && andamento?.andamento?.data === data;
  const outroTreino = !!andamento?.andamento && !mesmoTreino && data === dia.hoje;
  useEffect(() => () => salvarSozinho(), [salvarSozinho, uid, data, exercicioUid]);

  if (!dia.carregado) {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo="Exercício" voltar={voltar} />
        <Esqueleto />
      </Tela>
    );
  }
  const posicao = sessao ? sessao.exercicios.findIndex((e) => e.uid === exercicioUid) : -1;
  const principal = sessao && posicao >= 0 ? sessao.exercicios[posicao] : undefined;
  if (!dia.treino || !sessao || !principal) {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo="Exercício" voltar="/aluno/treino" />
        <Vazio texto="Este exercício não está mais no seu plano. Volte para ver o treino atual."
          acao={{ rotulo: 'Ver meu treino', aoTocar: () => router.replace('/aluno/treino') }} />
      </Tela>
    );
  }

  // O exercício que vale hoje: tudo daqui para baixo (título, séries, cargas, "Anterior", recordes e registro) segue ele.
  const e = dia.diaDe(principal, escolha?.chave === chaveDaEscolha ? escolha.exercicioId : null);
  const trocado = dia.trocado(e);
  const nomeDe = (x: typeof principal) => dia.diaDe(x).nome;
  const anterior = posicao > 0 ? sessao.exercicios[posicao - 1] : undefined;
  const noGrupo = posicaoNoGrupo(sessao, posicao, dia.config.metodologia);
  /** Falta série de verdade no exercício? Aquecimento e feeder em branco não contam. */
  const falta = (x: ExercicioPlano) => indiceDaSerieAtiva(x.series, dia.estaFeita, (s) => ehSerieSomenteGuia(s, x, dia.config.metodologia)) !== -1;
  const vez = vezNoGrupo(noGrupo, falta);
  const depoisDoGrupo = sessao.exercicios[noGrupo ? noGrupo.grupo.inicio + noGrupo.tamanho : posicao + 1];
  const proximo = vez ?? depoisDoGrupo;
  const ir = (destino: string) => router.replace(caminhoDaSessao(sessao.uid, data, destino));
  // "x de y séries" do dia: só trabalho e pós-trabalho (D6).
  const { total: totalNoDia, feitas: feitasNoDia } = contagemDeSeries(sessao, dia.estaFeita, dia.config.metodologia);
  const conclusao = { versaoId: dia.treino.versaoId, sessao, data, hoje: dia.hoje, metodologia: dia.config.metodologia, feita: dia.estaFeita, preenchida: dia.estaPreenchida };
  // Descanso do plano: o da próxima série a fazer (ou o da primeira que tiver), primeira opção da folha.
  const aFazer = e.series.find((s) => !dia.registroDe(s.uid)?.concluida);
  // Em superset, circuito etc. o descanso do plano é o do grupo (depois da volta); em pré e pós-exaustão, o de cada série.
  const descansoDoPlano =
    noGrupo && !noGrupo.descansoPorSerie
      ? noGrupo.descansoAposSegundos
      : ((aFazer?.descansoSegundos || e.series.find((s) => s.descansoSegundos)?.descansoSegundos) ?? null);
  const demonstracao = e.exercicioId ? demonstracoes.find((d) => d.exercicioId === e.exercicioId) ?? null : null;
  const videoDaEquipe = e.exercicioId ? demonstracao?.videoProprio : null;
  const recordesNoDia = textoDaContagem(dia.recordesNoDia);
  const resumoDoDia = `${feitasNoDia} de ${totalNoDia} ${totalNoDia === 1 ? 'série feita' : 'séries feitas'} neste treino.${recordesNoDia ? ` ${recordesNoDia}.` : ''}`;
  // B5 (30/10): tudo marcado e ainda não concluído, "Revisar e concluir treino" vira o primário do rodapé e o "Próximo"
  // passa a secundário (o aluno pode ter feito fora de ordem). Só abre a Folha; nada é concluído sozinho.
  const emDestaque = concluirEmDestaque({
    retornoHabilitado,
    total: totalNoDia,
    feitas: feitasNoDia,
    podeConcluir: podeConcluirEm(data, dia.hoje),
    concluida: !!sessaoConcluidaDe(dia.treino.versaoId, sessao.uid, data)?.concluida,
  });
  /** Outro treino em andamento: a pergunta de sempre. O que foi digitado ou marcado aqui já está guardado, qualquer que seja a resposta. */
  const perguntarPeloOutro = () => { if (outroTreino) comecar({ sessaoUid: sessao.uid, data }, dia.comecar); };
  /** Primeiro número digitado: o treino começa sozinho. Peso ajustado na guia, com a anotação desligada, não é treino. */
  const digitar = (serieUid: string, mudanca: Parameters<typeof dia.salvarRascunho>[2]) => {
    // Plano novo já no aparelho: avisa e não guarda o digitado, que nunca seria salvo.
    if (recusado({ sessaoUid: sessao.uid, data })) return;
    dia.salvarRascunho(e, serieUid, mudanca);
    const serie = e.series.find((s) => s.uid === serieUid);
    const comNumero = mudanca?.carga != null || mudanca?.repeticoes != null || mudanca?.placas != null || !!mudanca?.etapas?.length;
    if (!comNumero || outroTreino || !serie || (!anotar.ligado && ehSerieSomenteGuia(serie, e, dia.config.metodologia))) return;
    if (!mesmoTreino && !sessaoConcluidaDe(conclusao.versaoId, sessao.uid, data)?.concluida) dia.comecar();
  };
  const aoAbrirSerie = (aberta: string | null) => {
    const preenchida = e.series.some((s) => { const r = s.uid === aberta ? null : dia.rascunhoDe(e, s.uid); return !!r && situacaoDaPreenchida(r) === 'COMPLETA'; });
    if (!preenchida) return;
    perguntarPeloOutro();
    salvarSozinho((ref) => ref.serieUid !== aberta);
  };
  const registrarSerie = (serieUid: string, d: Parameters<typeof dia.registrar>[2]) => {
    const jaFeita = !!dia.registroDe(serieUid)?.concluida;
    if (d.concluida && !jaFeita && recusado({ sessaoUid: sessao.uid, data })) return;
    if (d.concluida && !jaFeita) perguntarPeloOutro();
    const recordes = dia.registrar(e, serieUid, d);
    // Só ao marcar como feita (editar uma série já feita não repete o aviso; a medalha continua na série).
    if (recordes.length && !jaFeita) {
      contador.current += 1;
      setAviso({ chave: contador.current, exercicioId: e.exercicioId, nome: e.nome, numeroDaSerie: e.series.findIndex((x) => x.uid === serieUid) + 1, recordes, demonstracao });
    }
  };

  const marcarTodas = (series: Parameters<typeof dia.marcarTodas>[1]) => {
    if (recusado({ sessaoUid: sessao.uid, data })) return;
    perguntarPeloOutro();
    void dia.marcarTodas(e, series);
  };

  const cardio = ehExercicioDeCardio(e);
  const comHistorico = temHistorico(e, cardio);
  // Antes das duas medidas não se sabe o arranjo: desenhar agora e trocar depois remonta o que já foi tocado ou digitado.
  const medido = area !== null && !!larguraDaRota;
  const colunas = colunasDoExercicio(area, faixaDeLargura(larguraDaRota), { proximo: !!proximo, historico: comHistorico });
  const emColunas = colunas !== null;
  const completo = !falta(e);
  const topo = topoDoExercicio(sessao, posicao);
  const doDia = { ...sessao, exercicios: sessao.exercicios.map((x) => dia.diaDe(x)) };
  const progresso = progressoDosExercicios(doDia, dia.estaFeita, dia.config.metodologia);
  // Nota do exercício (D5): pelo exercício do plano (o uid fica com a troca) e, para "Última vez", o da biblioteca do dia.
  const versaoId = dia.treino.versaoId;
  const nota = retornoHabilitado ? {
    texto: notaDoExercicio(versaoId, principal.uid, data),
    vistaEm: vistoDaNota(versaoId, principal.uid, data),
    ultima: ultimaNotaDoExercicio(e.exercicioId, data),
    salvar: (texto: string | null) => salvarNotaDoExercicio({ planoVersaoId: versaoId, sessaoUid: sessao.uid, exercicioUid: principal.uid, exercicioId: e.exercicioId, data, texto }),
  } : undefined;
  // "Próximo: <exercício>" enquanto faltam séries; com todas feitas vira o principal, "Próximo exercício: <nome>". Com o
  // treino inteiro marcado (B5) o principal é o "Revisar e concluir" do fim da tela e o "Próximo" continua secundário.
  // No último exercício a barra fixa vira o Concluir treino, com o mesmo estilo (pedido de 17/12).
  const botaoDoProximo = proximo ? (
    <BotaoProximoDoExercicio nome={nomeDe(proximo)} rotulo={completo ? 'Próximo exercício' : 'Próximo'} secundario={emDestaque && retornoHabilitado} aoTocar={() => ir(proximo.uid)} />
  ) : retornoHabilitado ? (
    <ConcluirTreino {...conclusao} tipo="primario" cheio avisarDataFutura comFilaDeMidia />
  ) : null;
  const botaoDoAnterior = anterior ? (
    <Botao rotulo="Anterior" rotuloAcessivel={`Anterior: ${nomeDe(anterior)}`} Icone={ArrowLeft} tipo="secundario" aoTocar={() => ir(anterior.uid)} />
  ) : null;
  // Web larga: a barra fixa fica na largura da coluna das séries, com o Anterior à esquerda e o Próximo à direita.
  const colunaNoBloco = colunas ? colunaDasSeriesNoBloco(colunas) : null;
  const colunaDaBarra = bloco && colunaNoBloco ? { esquerda: bloco.esquerda + colunaNoBloco.esquerda, largura: colunaNoBloco.largura } : null;
  const conteudoDaBarra = !medido
    ? null
    : emColunas
    ? botaoDoProximo || botaoDoAnterior
      ? (
        // Até o bloco ser medido (posição na janela), recuado pela coluna do exercício.
        <View style={colunaDaBarra ? estilos.barraEmColunas : [estilos.barra, estilos.barraEmColunas, colunaNoBloco && { paddingLeft: colunaNoBloco.esquerda }]}>
          {botaoDoAnterior}
          <View style={estilos.proximoEmColunas}>{botaoDoProximo}</View>
        </View>
      )
      : null
    : botaoDoProximo
      ? <View style={estilos.barra}>{botaoDoProximo}</View>
      : null;

  // Nome (o h1), troca do dia e grupo; e o fim (concluir, Anterior e Lista do dia, nota do salvamento). No celular ficam
  // onde sempre estiveram; na web larga, o nome vai para a coluna do exercício e o fim para a coluna das séries.
  const cabecalho = (
    <>
      <View style={estilos.nome}>
        <View style={estilos.nomeTexto}>
          <TituloDoExercicio nome={e.nome} />
          {trocado ? <Texto numerico>{data === dia.hoje ? 'Só hoje' : `Só em ${dataCurta(data)}`} · no lugar de {principal.nome}</Texto> : null}
          {data !== dia.hoje ? <Texto numerico>Registro de {dataCurta(data)}</Texto> : null}
        </View>
        <TrocarSoHoje principal={principal} doDia={e} podeTrocar={dia.podeTrocar(principal)} outroDia={data === dia.hoje ? undefined : dataCurta(data)}
          aoEscolher={(exercicioId) => setEscolha({ chave: chaveDaEscolha, exercicioId })} />
      </View>
      {noGrupo ? (
        <Cartao>
          <View style={estilos.linhaGrupo}>
            <View style={estilos.textosDoGrupo}>
              <CabecalhoDoGrupo bloco={noGrupo.grupo} metodologia={dia.config.metodologia} />
              <Texto numerico style={estilos.faixa}>
                Exercício {noGrupo.posicao} de {noGrupo.tamanho}
              </Texto>
              <Texto numerico variante="suave">
                {vez ? `Depois: ${nomeDe(vez) || 'próximo do grupo'}` : 'Grupo feito.'}
              </Texto>
            </View>
            {vez ? <Botao rotulo="Ir" rotuloAcessivel={`Ir para ${nomeDe(vez) || 'o próximo do grupo'}`} tipo="secundario" Icone={ArrowRight} aoTocar={() => ir(vez.uid)} /> : null}
          </View>
        </Cartao>
      ) : null}
    </>
  );
  const fim = (
    <>
      <View style={estilos.fim}>
        {!proximo || emDestaque ? (
          <>
            <Texto numerico variante="suave">{resumoDoDia}</Texto>
            {retornoHabilitado ? (
              // No último exercício o Concluir treino já está na barra fixa; aqui só com próximo e o treino marcado.
              proximo ? <ConcluirTreino {...conclusao} tipo="primario" cheio comFilaDeMidia /> : null
            ) : (
              // Chave desligada: nada é concluído, então o botão não promete isso e não é primário (auditoria de 03/11).
              <Botao rotulo="Voltar à lista do dia" Icone={List} tipo="secundario" cheio aoTocar={sair} />
            )}
          </>
        ) : null}
        <LinhaDeAcoes alinhar="entre">
          {(emColunas ? null : botaoDoAnterior) ?? <View />}
          {proximo || retornoHabilitado ? <Botao rotulo="Lista do dia" Icone={List} tipo="secundario" aoTocar={sair} /> : null}
        </LinhaDeAcoes>
      </View>
      <Texto variante="suave">{NOTA_DO_SALVAMENTO}</Texto>
    </>
  );

  // A 3ª coluna da web larga (`ExercicioAluno` decide se abre): o próximo exercício como na lista do dia e o histórico aberto.
  const posicaoDoProximo = proximo ? sessao.exercicios.indexOf(proximo) : -1;
  const doProximo = proximo ? dia.diaDe(proximo) : null;
  const grupoDoProximo = proximo ? posicaoNoGrupo(sessao, posicaoDoProximo, dia.config.metodologia) : null;
  const cartaoDoProximo = proximo && doProximo ? (
    <CartaoExercicioDoDia exercicio={doProximo} posicao={posicaoDoProximo}
      contagem={contagemDoExercicio(doProximo, dia.estaFeita, dia.config.metodologia)}
      cargaDoDia={dia.cargaDoDia(doProximo)} placas={dia.placasDoCartao(doProximo)} ultima={dia.ultimaCarga(doProximo)}
      tipoTrabalho={dia.config.tipoTrabalho} metodologia={dia.config.metodologia}
      descansoNaSerie={!grupoDoProximo || grupoDoProximo.descansoPorSerie}
      href={caminhoDaSessao(sessao.uid, data, proximo.uid)} aoAbrir={() => ir(proximo.uid)} />
  ) : null;
  const historicoAberto = comHistorico ? {
    recentes: <RecentesDoHistorico exercicio={e} ultimaVez={dia.ultimaVezDe(e)} ultima={dia.ultimaCarga(e)} />,
    porData: (comRotulo: boolean) => <PorDataDoHistorico exercicio={e} rotulo={comRotulo} />,
  } : null;

  return (
    <View ref={raiz} style={estilos.raiz} onLayout={(ev) => { setLarguraDaRota(ev.nativeEvent.layout.width); medirBloco(); }}>
    <AlvoDoVidro ref={alvoDoVidro} style={estilos.raiz}>
    <TopoDoExercicio titulo={topo.titulo} posicao={topo.posicao} aoVoltar={sair} progresso={progresso} atual={posicao}
      versaoId={dia.treino.versaoId} sessao={doDia} data={data} hoje={dia.hoje} registroDe={dia.registroDe} bloco={emColunas ? bloco : null} />
    {/* Na execução o rodapé do aluno não tem o selo (a tela vai até o fim): o "aguardando envio" e a falha ficam aqui, no topo. */}
    <SeloSincronizacao noRodape />
    {painel}
    <View style={estilos.raiz} onLayout={(ev) => setAlturaDaRolagem(ev.nativeEvent.layout.height)}>
    <Tela bordas={[]}>
      <View ref={blocoMedido} style={estilos.conteudo} onLayout={(ev) => { setArea(ev.nativeEvent.layout.width); medirBloco(); }}>
        {/* Só depois de medir: desenhar em uma coluna e trocar para duas remontava as séries e apagava o que o aluno já digitava. */}
        {!medido ? null : (<>
          {emColunas ? null : cabecalho}
          <ExercicioAluno
            acaoDescanso={<DescansoManual sugeridoSegundos={descansoDoPlano} />}
            acaoDor={<SentiDor exercicioId={e.exercicioId} exercicio={e.nome} data={data < dia.hoje ? data : dia.hoje} />}
            acaoHistorico={<HistoricoDoExercicio exercicio={e} ultimaVez={dia.ultimaVezDe(e)} ultima={dia.ultimaCarga(e)} cardio={cardio} />}
            key={`${e.uid}|${data}|${e.exercicioId ?? ''}`}
            exercicio={e}
            data={data}
            cargaDoDia={dia.cargaDoDia(e)}
            ultima={dia.ultimaCarga(e)}
            registroDe={dia.registroDe}
            rascunhoDe={(serieUid) => dia.rascunhoDe(e, serieUid)}
            salvarRascunho={digitar}
            online={online}
            aoAbrirSerie={aoAbrirSerie}
            config={dia.config}
            aoMudarCargaDoDia={(c) => dia.salvarCargaDoDia(e, c)}
            aoRegistrar={registrarSerie}
            aoMarcarTodas={marcarTodas}
            recordes={dia.recordesDe(e)}
            ultimaVez={dia.ultimaVezDe(e)}
            aoIniciarPausa={iniciarDescanso}
            aoCancelarPausa={cancelarDescansoDe}
            chaveDaExecucao={dia.chaveDaExecucao}
            descansoNaSerie={!noGrupo || noGrupo.descansoPorSerie}
            anotarAquecimento={anotar.ligado}
            aoAnotarAquecimento={anotar.mudar}
            demonstracao={demonstracao}
            videoProprio={videoDaEquipe ? { ...videoDaEquipe, buscar: () => abrirVideoDoExercicio(repositorio.usuarioId, e.exercicioId!, videoDaEquipe.videoId) } : null}
            nota={nota}
            emColunas={emColunas ? {
              topo: cabecalho, fim, proximo: cartaoDoProximo, historico: historicoAberto,
              alturaForaDaRolagem: alturaDaRolagem === null ? 0 : Math.max(0, janela.height - alturaDaRolagem) + FOLGA_NO_FIM_DA_ROLAGEM,
            } : undefined}
          />
          {emColunas ? null : fim}
        </>)}
      </View>
    </Tela>
    </View>
    {/* Fixa embaixo, fora da rolagem: o descanso (azul) quando conta, senão o "Próximo" (na web larga, na coluna das séries). */}
    {/* Sem a navegação de baixo na execução (30/11), a barra fica colada no fim, acima da barra de gestos e do indicador. */}
    <SafeAreaView edges={['bottom']}><BarraDescanso proximo={conteudoDaBarra} coluna={colunaDaBarra} /></SafeAreaView>
    </AlvoDoVidro>
    <AvisoDeRecorde aviso={aviso} aoFechar={fecharAviso} alvo={alvoDoVidro} />
    <PublicaSerieEmFoco exercicio={e} sessaoUid={sessao.uid} data={data} dia={dia} />
    </View>
  );
}

/**
 * Sem tela: publica a série ativa (a primeira por fazer) para a notificação fixa fora do app. Carga e repetições saem como o
 * campo da série as mostra: o digitado (rascunho) ou, sem ele, a sugestão da tela (`valoresDaSerie`); nunca inventadas.
 * Mora num componente para ficar depois dos retornos antecipados da tela; só publica quando o conteúdo muda.
 */
function PublicaSerieEmFoco({ exercicio, sessaoUid, data, dia }: { exercicio: ExercicioPlano; sessaoUid: string; data: string; dia: ReturnType<typeof useSessaoDoDia> }) {
  const publicar = useTreinoEmAndamentoAtual()?.publicarSerieEmFoco;
  const unidade = useUnidadeDeCarga();
  const placas = usePlacasDoExercicio(exercicio.exercicioId);
  const emPlacas = exercicioPodeEmPlacas(exercicio) && placas.emPlacas;
  const { preferencias } = useTema();
  const { aparelhos } = useAparelhosDoAluno();
  const daMaquina = exercicio.exercicioId ? maquinaDoExercicio(aparelhos, exercicio.exercicioId)?.pesos : null;
  const chave = JSON.stringify(serieEmFocoDaTela({ exercicio, sessaoUid, data, dia, unidade, emPlacas, pesoDaPlacaKg: placas.pesoDaPlacaKg, preferencias, placasKg: kgDasPlacas(daMaquina, unidade) }));
  useEffect(() => {
    publicar?.(JSON.parse(chave) as SerieEmFoco | null);
  }, [chave, publicar]);
  return null;
}

function serieEmFocoDaTela({ exercicio: e, sessaoUid, data, dia, unidade, emPlacas, pesoDaPlacaKg, preferencias, placasKg }: {
  exercicio: ExercicioPlano; sessaoUid: string; data: string; dia: ReturnType<typeof useSessaoDoDia>; unidade: UnidadeDeCarga; emPlacas: boolean; pesoDaPlacaKg: number | null;
  /** A academia do aparelho: a mesma conta da tela do exercício (`ExercicioAluno`). */
  preferencias: Parameters<typeof cargasPossiveisDoExercicio>[0];
  /** As placas da máquina de pino usada neste exercício. */
  placasKg: number[];
}): SerieEmFoco | null {

  const indice = indiceDaSerieAtiva(e.series, dia.estaFeita, (x) => ehSerieSomenteGuia(x, e, dia.config.metodologia));
  if (indice === -1) return null;
  const serie = e.series[indice]!;
  const base = { sessaoUid, data, exercicioUid: e.uid, exercicioNome: e.nome, serieNumero: indice + 1, totalDeSeries: e.series.length };
  // Cardio e série com etapas têm cartão próprio, sem campo de carga nem de repetições.
  if (ehExercicioDeCardio(e) || etapasDaSerie(serie)) return { ...base, carga: null, repeticoes: null };
  // A mesma conta da tela do exercício (`ExercicioAluno`): base do dia ou última carga, e as cargas das séries já feitas.
  const cargaDoDia = dia.cargaDoDia(e);
  const ultima = dia.ultimaCarga(e);
  const cargasDoDia: Record<string, number | null> = {};
  for (const s of e.series) cargasDoDia[s.uid] = cargaQueContaComoReferencia(dia.registroDe(s.uid));
  const calculada = calcularCargasDoExercicio(e, cargaDoDia ?? ultima?.carga ?? null, cargasDoDia, {
    ...dia.config, ultima, cargaManual: cargaDoDia != null, unidade, cargasPossiveis: cargasPossiveisDoExercicio(preferencias, e, emPlacas, placasKg),
  })[indice]!;
  const rascunho = dia.rascunhoDe(e, serie.uid);
  const semCampoDePeso = e.unidade === 'nenhuma' || cargaDeFormaDesconhecida(serie.carga);
  let carga: string | null = null;
  if (!semCampoDePeso) {
    if (emPlacas) {
      const n = rascunho?.placas ?? placasDaSugestao(calculada.sugestao, pesoEfetivoDaPlaca(pesoDaPlacaKg), sobeDaAnterior(serie) ? 'cima' : 'proximo');
      carga = n != null ? textoDasPlacas(n) : null;
    } else {
      const kg = rascunho?.carga ?? calculada.sugestao;
      carga = kg != null ? textoDaCarga(kg, unidade) : null;
    }
  }
  const reps = rascunho?.repeticoes ?? calculada.sugestaoReps;
  return { ...base, carga, repeticoes: reps != null ? String(reps) : null };
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  fim: { marginTop: espaco(1), gap: espaco(1) },
  nome: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), marginBottom: -espaco(1) },
  nomeTexto: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  // Folga no fim: a última série aparece inteira acima da barra fixa.
  conteudo: { gap: espaco(3), paddingBottom: espaco(2) },
  barra: { width: '100%' },
  barraEmColunas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  proximoEmColunas: { flex: 1, minWidth: 0 },
  faixa: { fontFamily: fontes.semi },
  textosDoGrupo: { flex: 1, gap: espaco(0.5) },
  linhaGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
