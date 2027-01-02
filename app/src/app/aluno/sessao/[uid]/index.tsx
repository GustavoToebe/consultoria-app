import Animated, { FadeInUp, ReduceMotion } from 'react-native-reanimated';
import { useMovimentoReduzido } from '../../../../ui/useMovimentoReduzido';
import { usePrimeiraLista } from '../../../../ui/EntradaEmCascata';
import { router, useLocalSearchParams } from 'expo-router';
import { Play, Trophy } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CartaoExercicioDoDia } from '../../../../aluno/CartaoExercicioDoDia';
import { AvisoDeTreinoEmDataFutura } from '../../../../aluno/AvisoDeTreinoEmDataFutura';
import { ConcluirTreino } from '../../../../aluno/ConcluirTreino';
import { ExerciciosDoDia } from '../../../../aluno/ExerciciosDoDia';
import { colunasDoExercicio, FOLGA_NO_FIM_DA_ROLAGEM, TOPO_DA_COLUNA_DO_EXERCICIO } from '../../../../aluno/exercicio/colunasDoExercicio';
import { ResumoAoVivo } from '../../../../aluno/ResumoAoVivo';
import { useComecarTreino } from '../../../../aluno/barra/useComecarTreino';
import { useTreinoEmAndamentoAtual } from '../../../../aluno/barra/TreinoEmAndamento';
import { PorDataDoHistorico, RecentesDoHistorico, temHistorico } from '../../../../aluno/HistoricoDoExercicio';
import { ehExercicioDeCardio } from '../../../../aluno/serieDoAluno';
import { BotaoDoTreinoDoDia, CardioEObservacao, CartaoDoDia, EquipamentosDoDia, NOTA_DO_SALVAMENTO, OutrasDatas } from '../../../../aluno/treino/PecasDoDia';
import { ColunaDoProximo, type ProximoDoTreinoDoDia } from '../../../../aluno/treino/ColunaDoProximo';
import { useTelaAcesa } from '../../../../aluno/useTelaAcesa';
import { caminhoDaConclusao, caminhoDaSessao, useSessaoDoDia } from '../../../../aluno/useSessaoDoDia';
import { acaoPrincipalDaDivisao } from '../../../../dominio/acaoDaDivisao';
import { useAluno } from '../../../../offline/AlunoProvider';
import { posicaoNoGrupo } from '../../../../dominio/combinacoes';
import { contagem } from '../../../../dominio/contagens';
import { contagemDeSeries } from '../../../../dominio/conclusaoDoTreino';
import { equipamentosDoDia } from '../../../../dominio/equipamentosDoDia';
import { datasDoCartao } from '../../../../dominio/datasDaDivisao';
import { contagemDoExercicio, exercicioConcluido, nomeComDia, primeiroPorFazer } from '../../../../dominio/semana';
import { useSessao } from '../../../../sessao/SessaoProvider';
import { useTema } from '../../../../tema/TemaProvider';
import { espaco, LARGURA_MAXIMA } from '../../../../tema/tokens';
import { larguraMaximaDoConteudo, respiroLateralDaTela } from '../../../../dominio/larguraDoConteudo';
import { useFundoDaArea } from '../../../../ui/fundoDaArea';
import { useFaixaDeLargura } from '../../../../ui/useFaixaDeLargura';
import { Botao } from '../../../../ui/Botao';
import { Cabecalho } from '../../../../ui/Cabecalho';
import { Esqueleto } from '../../../../ui/Esqueleto';
import { Vazio } from '../../../../ui/Estados';
import { PrincipalComApoio } from '../../../../ui/PrincipalComApoio';
import { Tela } from '../../../../ui/Tela';
import { useAreaDaTela } from '../../../../ui/useAreaDaTela';
import { Texto } from '../../../../ui/Texto';
import { TelaDoAluno } from '../../../../aluno/TelaDoAluno';
import { temColunasDoAluno } from '../../../../aluno/treino/arranjoDoTreino';

/** Dia de treino: os exercícios da sessão em cartões, com o progresso da data escolhida. */
export default function SessaoAluno() {
  const { uid, data: dataDaRota } = useLocalSearchParams<{ uid: string; data?: string }>();
  const dia = useSessaoDoDia(uid, dataDaRota);
  useTelaAcesa();
  const { sessao, data, hoje } = dia;
  const reduzido = useMovimentoReduzido();
  const { cores, preferencias } = useTema();
  const fundo = useFundoDaArea();
  const medida = useFaixaDeLargura();
  const { retornoHabilitado } = useSessao();
  // Outro treino em andamento: pergunta antes de começar este (continuar aquele ou descartá-lo).
  const { comecar, painel } = useComecarTreino();
  const andamento = useTreinoEmAndamentoAtual()?.andamento ?? null;
  const { sessaoConcluidaDe } = useAluno();
  // O topo (cabeçalho e resumo ao vivo) fica fora da rolagem: as colunas fixas só podem ter a altura da área que rola,
  // como no Exercício (`alturaForaDaRolagem`), senão numa janela baixa o topo delas sai da vista ao rolar.
  const janela = useWindowDimensions();
  const [alturaDaRaiz, setAlturaDaRaiz] = useState<number | null>(null);
  const [alturaDoTopo, setAlturaDoTopo] = useState(0);
  const alturaForaDaRolagem = alturaDaRaiz === null ? 0 : Math.max(0, janela.height - (alturaDaRaiz - alturaDoTopo)) + FOLGA_NO_FIM_DA_ROLAGEM;

  if (!dia.carregado) {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo="Treino" voltar="/aluno/treino" />
        <Esqueleto />
      </Tela>
    );
  }
  if (!dia.treino || !sessao) {
    return (
      <Tela bordas={['top']}>
        <Cabecalho titulo="Treino" voltar="/aluno/treino" />
        <Vazio texto="Esta sessão não está mais no seu plano. Volte para ver o treino atual."
          acao={{ rotulo: 'Ver meu treino', aoTocar: () => router.replace('/aluno/treino') }} />
      </Tela>
    );
  }

  // "x de y séries" conta só trabalho e pós-trabalho (D6), e o exercício pendente segue a mesma conta.
  const { total, feitas } = contagemDeSeries(sessao, dia.estaFeita, dia.config.metodologia);
  // Cada exercício como vale hoje (a alternativa, quando a troca já tem série marcada): nomes, cargas e equipamentos seguem ele.
  const doDia = { ...sessao, exercicios: sessao.exercicios.map((e) => dia.diaDe(e)) };
  const equipamentos = equipamentosDoDia(doDia);
  const pendente = primeiroPorFazer(doDia.exercicios, dia.estaFeita, dia.config.metodologia);
  const exerciciosFeitos = doDia.exercicios.filter((e) => exercicioConcluido(e, dia.estaFeita, dia.config.metodologia)).length;
  // Este treino já começou (série marcada, ou "Começar treino" tocado e o aluno voltou do exercício sem marcar): "Continuar",
  // nunca um "Começar treino" de novo, que não zera nada mas contradiz a barra do treino em andamento.
  const continuar = feitas > 0 || (andamento?.sessao.uid === sessao.uid && andamento.data === data);
  // Treino de hoje concluído (01/12): o principal vira "Ver resumo" e o "Começar/Continuar" desce a "Treinar de novo".
  const acao = acaoPrincipalDaDivisao({
    data, hoje, comecado: continuar, temPendente: !!pendente,
    concluida: retornoHabilitado && !!sessaoConcluidaDe(dia.treino.versaoId, sessao.uid, data)?.concluida,
  });
  const verResumo = acao.principal === 'VER_RESUMO';
  // O mesmo efeito de antes, com o rótulo novo quando o treino já foi concluído: nada aqui zera a conclusão.
  const comecarOuContinuar = () => {
    if (!pendente) return;
    if (continuar) abrir(pendente.uid);
    else comecar({ sessaoUid: sessao.uid, data }, () => { dia.comecar(); abrir(pendente.uid); });
  };
  const rotuloDoComecar = pendente ? (continuar ? `Continuar: ${pendente.nome}` : 'Começar treino') : '';
  const datas = datasDoCartao(sessao, dia.treino.inicio, dia.treino.fim, hoje, dia.datasComRegistro);
  const abrir = (exercicioUid: string) => router.push(caminhoDaSessao(sessao.uid, data, exercicioUid));
  // "Concluir treino" no topo e no rodapé (some com a chave desligada): os dois leem a mesma conclusão.
  const conclusao = { versaoId: dia.treino.versaoId, sessao, data, hoje, metodologia: dia.config.metodologia, feita: dia.estaFeita, preenchida: dia.estaPreenchida };

  // Logo depois do cartão do dia, antes de "Outras datas": em 390×844 o começar aparece sem rolar (auditoria de 03/11).
  const dataFutura = data === hoje ? dia.datasFuturas[0] : undefined;
  const lateral = (largo: boolean) => (<>
      {dataFutura ? <AvisoDeTreinoEmDataFutura data={dataFutura} mover={() => dia.moverParaHoje(dataFutura)} /> : null}
      <CartaoDoDia data={data} hoje={hoje} feitas={feitas} total={total} recordesNoDia={dia.recordesNoDia} largo={largo} conclusao={conclusao} verResumo={verResumo}
        exerciciosFeitos={exerciciosFeitos} exercicios={doDia.exercicios.length}
        acao={acao.principal ? (
          <View style={estilos.acoes}>
            <BotaoDoTreinoDoDia
              rotulo={verResumo ? 'Ver resumo' : rotuloDoComecar}
              rotuloAcessivel={verResumo ? 'Ver o resumo do treino' : rotuloDoComecar}
              Icone={verResumo ? Trophy : Play}
              aoTocar={verResumo ? () => router.push(caminhoDaConclusao(sessao.uid, data)) : comecarOuContinuar}
            />
            {acao.treinarDeNovo ? <Botao rotulo="Treinar de novo" tipo="secundario" cheio Icone={Play} aoTocar={comecarOuContinuar} /> : null}
          </View>
        ) : null} />
      <EquipamentosDoDia equipamentos={equipamentos} data={data} hoje={hoje} />
      {sessao.exercicios.length ? <OutrasDatas sessao={sessao} datas={datas} hoje={hoje} atual={data} situacaoEm={dia.situacaoEm} aoAbrir={(d) => router.replace(caminhoDaSessao(sessao.uid, d))} /> : null}
      <CardioEObservacao sessao={sessao} />
  </>);
  // Web larga: o exercício a fazer (o mesmo do "Começar/Continuar") e o histórico dele numa 3ª coluna. Sem nada por fazer
  // (treino todo marcado, ou dia sem exercício) não há próximo e a coluna não abre: a lista volta a ocupar a largura.
  const posicaoDoPendente = pendente ? doDia.exercicios.indexOf(pendente) : -1;
  const grupoDoPendente = pendente ? posicaoNoGrupo(sessao, posicaoDoPendente, dia.config.metodologia) : null;
  const proximo: ProximoDoTreinoDoDia | null = pendente ? {
    titulo: continuar ? 'Próximo exercício' : 'Primeiro exercício',
    cartao: (
      <CartaoExercicioDoDia exercicio={pendente} posicao={posicaoDoPendente}
        contagem={contagemDoExercicio(pendente, dia.estaFeita, dia.config.metodologia)}
        cargaDoDia={dia.cargaDoDia(pendente)} placas={dia.placasDoCartao(pendente)} ultima={dia.ultimaCarga(pendente)}
        tipoTrabalho={dia.config.tipoTrabalho} metodologia={dia.config.metodologia}
        descansoNaSerie={!grupoDoPendente || grupoDoPendente.descansoPorSerie}
        href={caminhoDaSessao(sessao.uid, data, pendente.uid)} aoAbrir={() => abrir(pendente.uid)} />
    ),
    historico: temHistorico(pendente, ehExercicioDeCardio(pendente)) ? {
      titulo: `Histórico de ${pendente.nome}`,
      recentes: <RecentesDoHistorico exercicio={pendente} ultimaVez={dia.ultimaVezDe(pendente)} ultima={dia.ultimaCarga(pendente)} />,
      porData: (comRotulo: boolean) => <PorDataDoHistorico exercicio={pendente} rotulo={comRotulo} />,
    } : null,
  } : null;
  const exercicios = (largo: boolean, animar: boolean) => (<>
      <ExerciciosDoDia
        sessao={doDia}
        metodologia={dia.config.metodologia}
        tipoTrabalho={dia.config.tipoTrabalho}
        contagemDe={(e) => contagemDoExercicio(e, dia.estaFeita, dia.config.metodologia)}
        cargaDoDia={dia.cargaDoDia}
        placasDe={dia.placasDoCartao}
        ultimaCarga={(e) => dia.ultimaCarga(e)}
        feitaHoje={(e) => dia.cargaFeitaHoje(e)}
        href={(e) => caminhoDaSessao(sessao.uid, data, e.uid)}
        aoAbrir={(e) => abrir(e.uid)}
        animar={animar}
        emColunas={largo}
      />
      {/* Rodapé: primário só quando já não há o "Começar/Continuar" lá em cima (um primário por área). */}
      <ConcluirTreino {...conclusao} tipo={pendente ? 'secundario' : 'primario'} cheio={!largo} />
      {largo ? null : <Texto variante="suave">{NOTA_DO_SALVAMENTO}</Texto>}
  </>);

  // O cabeçalho e o resumo ao vivo ficam fora da rolagem (fixos, como o topo do exercício), no mesmo recuo e largura da
  // `Tela` de baixo; por cima dela (`zIndex`), porque o balão do ⓘ do volume abre para baixo.
  const lateralDaTela = respiroLateralDaTela(medida.faixa) ?? espaco(2);
  const tetoDaTela = larguraMaximaDoConteudo(LARGURA_MAXIMA, preferencias.larguraConteudo);
  return (
    <View style={estilos.raiz} onLayout={(ev) => setAlturaDaRaiz(ev.nativeEvent.layout.height)}>
      <SafeAreaView edges={['top']} onLayout={(ev) => { medida.aoMedir(ev); setAlturaDoTopo(ev.nativeEvent.layout.height); }}
        style={[estilos.topo, { backgroundColor: fundo, borderBottomColor: cores.divisor, paddingHorizontal: lateralDaTela }]}>
        <View style={[estilos.topoConteudo, tetoDaTela === undefined ? null : { maxWidth: tetoDaTela }]}>
          <Animated.View entering={reduzido ? undefined : FadeInUp.duration(220).reduceMotion(ReduceMotion.System)}>
            <Cabecalho
              titulo={nomeComDia(sessao)}
              subtitulo={contagem(sessao.exercicios.length, 'exercício programado', 'exercícios programados')}
              voltar="/aluno/treino"
            />
          </Animated.View>
          <ResumoAoVivo versaoId={conclusao.versaoId} sessao={doDia} data={data} hoje={hoje} registroDe={dia.registroDe} />
        </View>
      </SafeAreaView>
      {painel}
      <TelaDoAluno bordas={[]}>
        <ArranjoDoDia lateral={lateral} exercicios={exercicios} proximo={proximo} alturaForaDaRolagem={alturaForaDaRolagem} />
      </TelaDoAluno>
    </View>
  );
}

/**
 * Web, da faixa `normal` em diante (`docs/planos/orientacoes-de-design-26-11.md`, 1.3): o resumo, o começar e as datas no apoio
 * à esquerda, fixo ao rolar (empilhado, antes dos exercícios), e os exercícios na ordem. Na `larga` e na `ultralarga` (item 7
 * do pedido de 27/11) a régua é a do Exercício (`colunasDoExercicio`, sobre a largura útil medida): a lista para em 880 e o
 * resto vira a 3ª coluna, também fixa ao rolar, com o próximo exercício e o histórico dele (em duas a partir de 752). Próximo
 * sem histórico (cardio, exercício livre): a 3ª coluna fica com a largura do apoio e a lista com o resto (em colunas). Sem
 * próximo, ou abaixo de 640 para a lista, a coluna não abre. Celular: uma pilha, como antes (o vão é o da `Tela`).
 */
function ArranjoDoDia({ lateral, exercicios, proximo, alturaForaDaRolagem }: {
  lateral: (largo: boolean) => ReactNode;
  exercicios: (largo: boolean, animar: boolean) => ReactNode;
  proximo: ProximoDoTreinoDoDia | null;
  /** O que fica fora da área que rola (topo da rota e o que o layout põe embaixo): limita a altura das colunas fixas. */
  alturaForaDaRolagem: number;
}) {
  const area = useAreaDaTela();
  // A última largura real: a tela escondida que meça 0 não desmonta o que já foi desenhado.
  const [largura, setLargura] = useState(0);
  if (area.largura > 0 && area.largura !== largura) setLargura(area.largura);
  const faixa = area.faixaMedida;
  const animar = usePrimeiraLista(!!faixa && largura > 0);
  // Desenhar antes de medir punha a pilha do celular e a trocava por colunas: o "Começar treino" saía de baixo do clique.
  if (!faixa || !largura) return null;
  if (!temColunasDoAluno(faixa)) return <View style={estilos.pilha}>{lateral(false)}{exercicios(false, animar)}</View>;
  const c = proximo ? colunasDoExercicio(largura, faixa, { proximo: true, historico: !!proximo.historico }) : null;
  // A peça de dentro existe sempre (sem apoio ela não desenha nada): abrir ou fechar a 3ª coluna não remonta a lista.
  // O topo desta rota fica fora da rolagem (como no Exercício): com o grude padrão de 80, um apoio mais baixo que a lista
  // nascia 64 px abaixo dela (visto em 1920 depois que as Outras datas encolheram, 04/12).
  return (
    <PrincipalComApoio apoioAEsquerda apoioNoTopo rotuloDoApoio="Resumo do treino" larguraInicial={largura} larguraDoApoio={c?.apoio} alturaForaDaRolagem={alturaForaDaRolagem} topoDoApoio={TOPO_DA_COLUNA_DO_EXERCICIO}
      apoio={lateral(true)} principal={
        <PrincipalComApoio larguraDoApoio={c?.extras} rotuloDoApoio="Próximo exercício e histórico" idDoApoio="coluna-do-proximo" alturaForaDaRolagem={alturaForaDaRolagem} topoDoApoio={TOPO_DA_COLUNA_DO_EXERCICIO}
          principal={exercicios(true, animar)} apoio={proximo && c && c.colunasDosExtras > 0 ? <ColunaDoProximo {...proximo} emDuas={c.colunasDosExtras === 2} /> : null} />
      } />
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  topo: { zIndex: 1, borderBottomWidth: 1, paddingTop: espaco(2), paddingBottom: espaco(1.5) },
  topoConteudo: { width: '100%', alignSelf: 'center', gap: espaco(1.5) },
  pilha: { gap: espaco(3) },
  // O principal e o "Treinar de novo" são um grupo: vão menor que o da pilha.
  acoes: { gap: espaco(1) },
});
