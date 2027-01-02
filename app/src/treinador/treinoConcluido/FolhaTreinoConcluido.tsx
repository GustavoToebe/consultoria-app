import { ChevronLeft, ChevronRight, Trophy } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeIso } from '../../aluno/useDiaDeHoje';
import { ErroApi } from '../../api/cliente';
import { cardiosParaTreinador, comparacaoDoTreino, linkDoVideoParaTreinador } from '../../api/rotas';
import type { CardioDoTreinador, SerieFeita, SessaoConcluidaDoServidor } from '../../api/tipos';
import { VIDEO_INDISPONIVEL } from '../../dominio/midiaDoTreino';
import { montagensDoAparelho } from '../../dominio/aparelho';
import { FEITO_SEM_TEMPO, textoPedidoXFeito } from '../../dominio/evolucaoDoCardio';
import { linhaDoCardio } from '../../dominio/fichaDoAluno';
import { exerciciosDoPainel, gruposDeSeries, textoDoAnterior, type ExercicioDoPainel } from '../../dominio/painelDoTreinoConcluido';
import { semOQueOQuadroDiz } from '../../dominio/pedidoEFeito';
import {
  nomeRegistrado, O_QUE_FICA_RESTRITO, ROTULO_DA_NOTA, ROTULO_DO_COMENTARIO, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO, separarMidias, tituloDoTreino,
} from '../../dominio/treinoConcluidoNaFicha';
import { montagensDaCargaExtra } from '../../dominio/unidadeDeCarga';
import { FEITO_NO_PLANO_ANTERIOR } from '../../dominio/planoConcluido';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { DicaDoBotao } from '../../ui/DicaDoBotao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinkTexto } from '../../ui/LinkTexto';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { TextoDoAparelho } from '../../ui/TextoDoAparelho';
import { useCarregar } from '../../ui/useCarregar';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { pesosDasPlacas } from '../placasNaFicha';
import { BotaoDeVisto } from './BotaoDeVisto';
import { FotoDoTreinoAberta, MidiasDoTreino } from './MidiasDoTreino';
import { ChipsDoTreino, SeloDor } from './PecasDoTreino';
import { QuadroPedidoEFeito } from './QuadroPedidoEFeito';
import { useRegistroDoTreino } from './useRegistroDoTreino';
import { VideoDoTreino } from './VideoDoTreino';

/** Largura no PC (22/12, pedido do Gustavo: ~560): o nome do exercício, a série e o "antes" cabem numa linha. */
const LARGURA_DO_PAINEL = 560;

interface Navegacao { /** Lugar na lista (0 = o primeiro). */ posicao: number; total: number; aoIr: (passo: -1 | 1) => void }
interface Visto { salvando: boolean; aoAlternar: () => void }

/**
 * O "Ver treino" (Acompanhamento › Treinos concluídos e as "Notas para ver" do Início): em chips, quando foi, a duração, o resultado e o
 * esforço; o comentário do aluno em destaque; os exercícios do plano, todos, com as séries iguais juntas, a carga anterior, o recorde,
 * a troca e a nota junto de cada um (os não feitos apagados; no cardio, o pedido e o feito); as fotos e o vídeo. No rodapé fixo, Anterior e Próximo pela lista e o
 * "Visto" (só com `navegacao` e `visto`: do Início abre um treino só). Cada parte é buscada só ao abrir; a nota e o comentário só
 * existem na tela (nunca em aviso ou log). Sem `ALUNO_SENSIVEL_LER` a linha vem `restrito` da API (decisão de 30/11) e a folha mostra
 * "Conteúdo restrito à sua permissão". Com a permissão e com nota, abrir marca o "Visto" das notas. Os dados do registro vêm de
 * `useRegistroDoTreino`, o mesmo do modal da lista do Início (`ModalDoTreinoConcluido`, 11/12), que tem desenho próprio.
 */
export function FolhaTreinoConcluido({ alunoId, sessao, aoFechar, naMidia, navegacao, visto, exercicioUid }: {
  alunoId: string; sessao: SessaoConcluidaDoServidor | null; aoFechar: () => void;
  /** Aberto pela nota de um exercício ("Notas para ver"): a folha rola até ele quando a lista chega. */
  exercicioUid?: string;
  /** Abriu pela miniatura: começa na foto (ou no vídeo), com "Voltar ao treino". */
  naMidia?: boolean; navegacao?: Navegacao; visto?: Visto;
}) {
  const nome = sessao ? nomeRegistrado(sessao) : null;
  return (
    <Folha visivel={!!sessao} titulo={sessao ? tituloDoTreino(sessao) : 'Treino'} subtitulo={nome && sessao?.sessaoNome ? `Treino do plano: ${sessao.sessaoNome}` : undefined}
      aoFechar={aoFechar} lateral detalhe largura={LARGURA_DO_PAINEL} telaCheiaNoCelular
      rodape={sessao && (navegacao || visto) ? <Rodape sessao={sessao} navegacao={navegacao} visto={visto} /> : undefined}>
      {sessao ? <CorpoDoTreino key={sessao.id} alunoId={alunoId} sessao={sessao} naMidia={!!naMidia} exercicioUid={exercicioUid} /> : null}
    </Folha>
  );
}

/** Anterior · "2 de 4" · Próximo e o "Visto": tudo com lugar e largura fixos, para passar de treino em treino sem tirar o mouse do botão. */
function Rodape({ sessao, navegacao: n, visto }: { sessao: SessaoConcluidaDoServidor; navegacao?: Navegacao; visto?: Visto }) {
  const hojeDeAgora = useHojeIso();
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const seta = (passo: -1 | 1) => {
    const anterior = passo === -1;
    const acaba = anterior ? n!.posicao <= 0 : n!.posicao >= n!.total - 1;
    const rotulo = anterior ? 'Anterior' : 'Próximo';
    return (
      <DicaDoBotao acima rotulo={anterior ? 'Treino anterior' : 'Próximo treino'} motivo={acaba ? (anterior ? 'Este é o primeiro da lista.' : 'Este é o último da lista.') : undefined}>
        {/* No celular o motivo é o "1 de 4" ao lado: escrito embaixo, o rodapé mudaria de altura a cada passo. */}
        {() => <Botao cheio={false} tipo="secundario" Icone={anterior ? ChevronLeft : ChevronRight} rotulo={rotulo} rotuloAcessivel={anterior ? 'Treino anterior' : 'Próximo treino'}
          desabilitado={acaba} aoTocar={() => n!.aoIr(passo)} style={estilos.seta} />}
      </DicaDoBotao>
    );
  };
  return (
    <View style={[estilos.rodape, largo ? null : estilos.rodapeNoCelular]}>
      {n && n.total > 1 ? (
        <View style={estilos.navegacao}>
          {seta(-1)}
          <Texto variante="pequeno" style={[TABULAR, estilos.lugar]} accessibilityLiveRegion="polite" accessibilityLabel={`Treino ${n.posicao + 1} de ${n.total}`}>{`${n.posicao + 1} de ${n.total}`}</Texto>
          {seta(1)}
        </View>
      ) : <View />}
      {visto ? <BotaoDeVisto sessao={sessao} treino={tituloDoTreino(sessao)} hoje={hojeDeAgora} salvando={visto.salvando} aoAlternar={visto.aoAlternar} style={largo ? null : estilos.vistoNoCelular} /> : null}
    </View>
  );
}

/** A comparação ainda não existe nesta API (ou o retorno está desligado): o painel fica só com o que foi registrado, sem erro. */
const semComparacao = (e: unknown) => e instanceof ErroApi && (e.status === 403 || e.status === 404 || e.status === 503);

/** A série de cardio chega da API sem papel nem unidade de carga. */
const ehCardio = (s: SerieFeita) => s.tipo === 'Cardio' && s.unidade === 'nenhuma';

function CorpoDoTreino({ alunoId, sessao, naMidia, exercicioUid }: { alunoId: string; sessao: SessaoConcluidaDoServidor; naMidia: boolean; exercicioUid?: string }) {
  const hojeDeAgora = useHojeIso();
  const { restrito, exec, notas, midias, comMidias, exercicios, aberta, setAberta, erroDasNotas, regra, verRegras, planoAnterior } = useRegistroDoTreino(alunoId, sessao);
  const sessaoId = sessao.id;
  const comparacao = useCarregar(sessaoId ? `comparacao-treino:${alunoId}:${sessaoId}` : null, () => comparacaoDoTreino(alunoId, sessaoId!));
  // O tempo e a distância do cardio moram noutra rota; só o treino que tem cardio busca.
  const temCardio = !!exercicios?.some((e) => e.series.some(ehCardio));
  const cardios = useCarregar(temCardio ? `cardio-treino:${alunoId}:${sessao.data}` : null, () => cardiosParaTreinador(alunoId, sessao.data, sessao.data));
  const cardioDaSerie = cardios.dados
    ? new Map(cardios.dados.filter((c) => c.planoVersaoId === sessao.planoVersaoId && c.sessaoUid === sessao.sessaoUid).map((c) => [c.serieUid, c]))
    : null;
  const [soMidia, setSoMidia] = useState(naMidia && comMidias);
  // Anterior e Próximo montam outro corpo na mesma rolagem: o treino novo começa do topo.
  const { rolarAoInicio, rolarAte } = useRolagem();
  useEffect(() => { rolarAoInicio(); }, [rolarAoInicio]);
  const { fotos, videos } = separarMidias(midias.dados?.midias ?? []);
  const foto = aberta ?? (soMidia && fotos.length ? { fotos, indice: 0 } : null);
  const voltarAoTreino = () => { setSoMidia(false); setAberta(null); };
  if (foto && sessaoId) {
    return <FotoDoTreinoAberta alunoId={alunoId} sessaoId={sessaoId} abertas={foto} aoMudar={(indice) => setAberta({ ...foto, indice })} aoVoltar={voltarAoTreino} />;
  }
  if (soMidia && sessaoId && !midias.erro && (!midias.dados || videos.length)) {
    return (
      <View style={estilos.secao}>
        <Botao rotulo="Voltar ao treino" tipo="secundario" Icone={ChevronLeft} aoTocar={voltarAoTreino} />
        {videos[0] ? <VideoDoTreino jaAberto midia={videos[0]} textoSemArquivo={VIDEO_INDISPONIVEL} buscarLink={() => linkDoVideoParaTreinador(alunoId, sessaoId, videos[0].id)} /> : <Esqueleto texto="Carregando fotos e vídeo" cartoes={1} />}
      </View>
    );
  }
  const comentario = sessao.comentario?.trim();
  // A lista espera a comparação (o plano muda a ordem e acrescenta os não feitos) e o cardio: sem isso ela saltaria ao chegar.
  const prontos = exercicios && (comparacao.dados || comparacao.erro) && (!temCardio || cardios.dados || cardios.erro) ? exerciciosDoPainel(exercicios, comparacao.dados, sessao.resultado) : null;
  return (
    <View style={estilos.corpo}>
      {exercicioUid && prontos ? <RolarUmaVez chave={exercicioUid} rolarAte={rolarAte} /> : null}
      <ChipsDoTreino sessao={sessao} hoje={hojeDeAgora} comQuando />
      {planoAnterior ? <Texto variante="suave">{FEITO_NO_PLANO_ANTERIOR}</Texto> : null}

      {comentario ? <TextoDoAluno rotulo={ROTULO_DO_COMENTARIO} texto={comentario} dor={!!sessao.comentarioComDor} grande /> : null}

      {restrito ? (
        <View style={estilos.restrito}>
          <Texto variante="rotulo">{O_QUE_FICA_RESTRITO}</Texto>
          <Texto variante="suave">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>
        </View>
      ) : null}

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Exercícios</Texto>
        {regra ? (
          <View style={estilos.regra}>
            <Texto variante="pequeno">{regra}</Texto>
            {verRegras ? <LinkTexto href="/treinador/regras-de-atencao" texto="Regras de atenção" /> : null}
          </View>
        ) : null}
        {exec.erro ? <MensagemErro texto={textoDoErro(exec.erro)} erro={exec.erro} tentarDeNovo={exec.recarregar} /> : null}
        {erroDasNotas ? <MensagemErro texto="Não foi possível carregar as notas do aluno." erro={erroDasNotas} tentarDeNovo={notas.recarregar} /> : null}
        {comparacao.erro && !semComparacao(comparacao.erro) ? <MensagemErro texto="Não foi possível comparar com o plano: só aparece o que foi registrado." erro={comparacao.erro} tentarDeNovo={comparacao.recarregar} /> : null}
        {cardios.erro ? <MensagemErro texto="Não foi possível carregar o tempo e a distância do cardio." erro={cardios.erro} tentarDeNovo={cardios.recarregar} /> : null}
        {!prontos && !exec.erro ? <Esqueleto texto="Carregando os exercícios" cartoes={1} /> : null}
        {prontos && !prontos.length ? <Texto variante="suave">Nenhuma série registrada neste treino.</Texto> : null}
        {prontos?.length ? <View role="list">{prontos.map((e, i) => <AlvoDeRolagem key={e.chave} chave={e.chave}><Exercicio exercicio={e} cardioDaSerie={cardioDaSerie} primeiro={i === 0} /></AlvoDeRolagem>)}</View> : null}
      </View>

      {comMidias && sessaoId ? <MidiasDoTreino alunoId={alunoId} sessaoId={sessaoId} lista={midias} aoAbrirFoto={setAberta} /> : null}
    </View>
  );
}

/** Monta quando a lista de exercícios já está na tela (os alvos registrados), e rola até o da nota uma vez só. */
function RolarUmaVez({ chave, rolarAte }: { chave: string; rolarAte: (chaves: readonly string[]) => void }) {
  useEffect(() => { rolarAte([chave]); }, [chave, rolarAte]);
  return null;
}

/** O que o aluno escreveu, entre aspas: com dor, a barra e o selo em âmbar; sem ela, neutro. */
function TextoDoAluno({ rotulo, texto, dor, grande }: { rotulo: string; texto: string; dor: boolean; grande?: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.doAluno, { backgroundColor: cores.superficie2, borderLeftColor: dor ? cores.atencao : cores.bordaCampo }]}>
      <View style={estilos.linha}>
        <Texto variante="rotulo">{rotulo}</Texto>
        {dor ? <SeloDor /> : null}
      </View>
      <Texto style={grande ? estilos.comentario : null}>{`“${texto}”`}</Texto>
    </View>
  );
}

/** Um bloco de cardio com ✓: o pedido e o feito, sem nota nem opinião, e o resto do que o aluno registrou. */
function BlocoDoCardio({ cardio }: { cardio: CardioDoTreinador | undefined }) {
  const hoje = useHojeIso();
  const feito = cardio ? linhaDoCardio(cardio, hoje).metadados : FEITO_SEM_TEMPO;
  const comparado = textoPedidoXFeito(cardio?.pedido, cardio);
  return (
    <>
      <Texto style={TABULAR}><Texto cor="suave">{'Cardio · '}</Texto>{comparado ?? feito}</Texto>
      {cardio && comparado ? <Texto variante="pequeno" style={TABULAR}>{feito}</Texto> : null}
    </>
  );
}

function Exercicio({ exercicio: e, cardioDaSerie, primeiro }: {
  exercicio: ExercicioDoPainel;
  /** Nulo sem cardio no treino, ou quando a busca falhou: a série fica "feito". */
  cardioDaSerie: ReadonlyMap<string | null | undefined, CardioDoTreinador> | null;
  primeiro: boolean;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const anterior = textoDoAnterior(e.anterior, unidade);
  const detalhes: [string, string | null][] = [
    ['Em placas', pesosDasPlacas(e.series)], ['Carga extra', montagensDaCargaExtra(e.series)],
  ];
  const aparelhos = montagensDoAparelho(semOQueOQuadroDiz(e.series), unidade);
  let nota: ReactNode = null;
  if (e.nota?.texto) nota = <TextoDoAluno rotulo={ROTULO_DA_NOTA} texto={e.nota.texto} dor={!!e.nota.dor} />;
  else if (e.nota) nota = <View style={estilos.linha}><Selo texto={SELO_COM_NOTA} /><Texto variante="pequeno">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto></View>;
  return (
    <View role="listitem" style={[estilos.exercicio, primeiro ? null : { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
      <View style={estilos.linha}>
        <Texto cor={e.semSerie ? cores.textoSuave : cores.texto} style={e.semSerie ? estilos.nomeApagado : estilos.nome}>{e.nome}</Texto>
        {e.recorde ? <Selo texto="Recorde" Icone={Trophy} categoria={{ cor: cores.conquista, fundo: cores.conquistaSuave }} /> : null}
        {e.semSerie ? <Texto variante="suave" style={estilos.semSerie}>{e.semSerie}</Texto> : null}
      </View>
      {e.trocouPor ? <Texto variante="suave">{`Trocou por ${e.trocouPor}`}</Texto> : null}
      {cardioDaSerie ? e.series.filter(ehCardio).map((s) => <BlocoDoCardio key={s.id} cardio={cardioDaSerie.get(s.serieUid)} />) : null}
      {gruposDeSeries(cardioDaSerie ? e.series.filter((s) => !ehCardio(s)) : e.series, unidade).map((g) => (
        <Texto key={g.chave} style={TABULAR}><Texto cor="suave">{`${g.tipo} · `}</Texto>{g.valor}</Texto>
      ))}
      {/* Linha própria: ao lado das séries ele parecia ser o "antes" da primeira (o aquecimento). */}
      {anterior && e.series.length ? <Texto variante="pequeno" style={TABULAR}>{anterior}</Texto> : null}
      {detalhes.map(([rotulo, texto]) => (texto ? <Texto key={rotulo} variante="pequeno" style={TABULAR}>{`${rotulo}: ${texto}`}</Texto> : null))}
      <QuadroPedidoEFeito exercicio={e.nome} series={e.series} />
      {aparelhos ? <TextoDoAparelho style={TABULAR} texto={aparelhos} /> : null}
      {nota}
    </View>
  );
}

/** Números na fonte do app, com algarismos da mesma largura (não em mono). */
const TABULAR = { fontVariant: ['tabular-nums' as const] };

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  secao: { gap: espaco(1) },
  restrito: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  regra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  doAluno: { borderLeftWidth: 3, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5), gap: espaco(0.5) },
  comentario: { fontFamily: fontes.medio, fontSize: 16, lineHeight: 24 },
  exercicio: { paddingVertical: espaco(1.5), gap: espaco(0.5) },
  nome: { fontFamily: fontes.semi, flexShrink: 1 },
  nomeApagado: { flexShrink: 1 },
  semSerie: { marginLeft: 'auto' },
  rodape: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  // O "Visto" em cima: a dica dele abre para cima e, embaixo, cobria o "Próximo".
  rodapeNoCelular: { flexDirection: 'column-reverse', alignItems: 'stretch' },
  navegacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  seta: { width: 120 },
  lugar: { minWidth: 48, textAlign: 'center' },
  vistoNoCelular: { width: '100%' },
});
