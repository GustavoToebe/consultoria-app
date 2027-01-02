import { NomeCompactoDoExercicio } from './TituloDoExercicio';
import { Moon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { contagem } from '../dominio/contagens';
import { TEXTO_PACOTE_RECUSADO, type EstadoDoHoje } from '../dominio/inicioDoAluno';
import { exerciciosNoHoje, textoDosOutrosExercicios } from '../dominio/resumoDoInicio';
import { contornoDoCartao } from '../dominio/preferencias';
import { nomeComDia, rotuloDoTipo } from '../dominio/semana';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, marcaAoPassar, RAIO, RAIO_CONTROLE, textoSobre } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Alerta, MensagemErro } from '../ui/Estados';
import { LinkTexto } from '../ui/LinkTexto';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';

interface Props {
  estado: EstadoDoHoje;
  /** "Ver a lista": só abre a lista do dia, nada inicia nem conclui. */
  aoVerTreino: () => void;
  /** "Começar treino": começa e abre o primeiro exercício por fazer. Sem ele (nenhum por fazer), só "Ver a lista". */
  aoComecar?: () => void;
  /** "Continuar treino →": volta ao exercício em que o aluno estava (o mesmo da barra). */
  aoContinuar?: () => void;
  /** "Escolher treino" (plano sem dia fixo): leva às divisões da semana. */
  aoEscolher: () => void;
  /** Falha ao carregar o plano: texto da API e "Tentar de novo". */
  erro?: { texto: string; aoTentarDeNovo: () => void; causa?: unknown };
  /** Dia de descanso: "Quarta · Treino B" (`dominio/inicioDoAluno.proximoTreino`); nulo = a linha some. */
  proximo?: string | null;
  /** Treino de hoje já concluído (N3): o cartão diz isso, com o resultado, e a ação vira "Ver resumo". `texto` vem de `textoDoHojeConcluido`. */
  concluido?: { texto: string; aoVerResumo: () => void } | null;
  /** Treino de hoje começado e não concluído: "1 de 6 séries feitas" no lugar da contagem e a ação vira "Continuar treino" (`aoContinuar`). */
  emAndamento?: string | null;
  /** Com o treino em andamento: o "Descartar treino em andamento" (`DescartarTreinoEmAndamento`), embaixo do botão. */
  descarte?: ReactNode;
  /** Web larga (27/11): a lista dos exercícios de hoje (nome e séries, até 5) entre a contagem e o botão. O celular não a tem. */
  comExercicios?: boolean;
}

/**
 * "Hoje" no início do aluno: o cartão é neutro em todo estado (superfície e `divisor`, Gustavo, 25/11: sem cartão pintado
 * nem faixa); no treino do dia e no plano sem dia fixo a marca fica só no rótulo ("TREINO C", `marcaTexto`) e no botão,
 * o único primário da tela (desenho do `Botao` primário, fundo `marcaPeca`). O cartão não é mais
 * todo um toque: a ação é o "Começar treino" (ou "Continuar treino"), com o "Ver a lista" (secundário) ao lado para consultar antes.
 * Falha ao carregar nunca é mostrada como "treino não publicado".
 */
export function CartaoHoje({ estado, aoVerTreino, aoComecar, aoContinuar, aoEscolher, erro, proximo, concluido, emAndamento, descarte, comExercicios = false }: Props) {
  const { cores, marcaTexto, marcaPeca, preferencias } = useTema();
  const reduzido = useMovimentoReduzido();
  // O contorno do `Cartao` (`divisor`; `bordaCampo` no contraste alto), para o Hoje não ficar mais apagado que os vizinhos.
  const neutro = { backgroundColor: cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste) };

  if (estado.tipo === 'recusado') {
    return <View testID="pacote-recusado"><Alerta tom="atencao" texto={TEXTO_PACOTE_RECUSADO} /></View>;
  }
  if (estado.tipo === 'erro') {
    return <MensagemErro texto={erro?.texto ?? 'Não foi possível carregar o seu treino.'} tentarDeNovo={erro?.aoTentarDeNovo} erro={erro?.causa} />;
  }
  if (estado.tipo === 'carregando') {
    return <View accessibilityLabel="Carregando seu treino" style={[estilos.cartao, estilos.carregando, neutro]} />;
  }
  if (estado.tipo === 'preparando') {
    return (
      <View style={[estilos.cartao, neutro]}>
        <Texto variante="bloco" nivel={3}>Seu treino está sendo preparado</Texto>
        <Texto>Seu treinador ainda não publicou o treino. Quando ele publicar, ele aparece aqui.</Texto>
      </View>
    );
  }
  if (estado.tipo === 'descanso') {
    const cardio = estado.sessao?.cardio;
    return (
      <View style={[estilos.cartao, neutro]}>
        <View style={estilos.linhaDescanso}>
          <Moon size={20} color={cores.textoSuave} aria-hidden />
          <Texto variante="bloco" nivel={3}>Hoje é dia de descanso.</Texto>
        </View>
        {cardio ? <Texto>{estado.sessao ? `${rotuloDoTipo(estado.sessao)} · ${cardio}` : cardio}</Texto> : null}
        {proximo ? <Texto numerico>Próximo treino: {proximo}</Texto> : null}
        {/* Quem treina fora do dia previsto acha a saída aqui; secundário, porque descansar é o plano de hoje. */}
        <View style={estilos.linhaDoLink}><LinkTexto href="/aluno/treino" texto="Treinar mesmo assim" /></View>
      </View>
    );
  }
  if (estado.tipo === 'sem-exercicios') {
    return (
      <View style={[estilos.cartao, neutro]}>
        <Texto variante="bloco" nivel={3}>{nomeComDia(estado.sessao)}</Texto>
        <Texto variante="suave">Nada para registrar hoje.</Texto>
      </View>
    );
  }

  const treino = estado.tipo === 'treino';
  const andamento = treino && !concluido ? emAndamento ?? null : null;
  const comecar = treino && !concluido && !andamento ? aoComecar : undefined;
  const seguir = andamento ? aoContinuar : comecar;
  const rotuloDoBotao = treino ? (concluido ? 'Ver resumo →' : andamento ? 'Continuar treino →' : comecar ? 'Começar treino' : 'Ver a lista') : 'Escolher treino';
  const rotuloAcessivel = treino
    ? `${concluido ? 'Ver resumo do treino' : andamento ? 'Continuar treino' : rotuloDoBotao}: ${estado.sessao.nome}`
    : 'Escolher treino';
  // Botão na marca com o desenho do `Botao` primário: `marcaPeca` passa 3:1 sobre o cartão e o texto sobre ele, 4,5:1.
  const textoDoBotao = textoSobre(marcaPeca);
  return (
    <View style={[estilos.cartao, neutro]}>
      {treino ? <Texto variante="secao" cor={marcaTexto} style={estilos.rotulo}>{estado.rotulo}</Texto> : null}
      <Texto nivel={3} style={estilos.nome}>{treino ? estado.sessao.nome : 'Qual é o treino de hoje?'}</Texto>
      <Texto variante="suave">
        {treino ? (concluido ? concluido.texto : andamento ?? contagem(estado.sessao.exercicios.length, 'exercício', 'exercícios')) : 'Seu plano não tem dia fixo. Escolha uma divisão.'}
      </Texto>
      {treino && comExercicios && estado.sessao.exercicios.length ? <ExerciciosDeHoje lista={estado.sessao.exercicios} /> : null}
      <View style={estilos.acao}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={rotuloAcessivel}
          onPress={treino ? (concluido ? concluido.aoVerResumo : seguir ?? aoVerTreino) : aoEscolher}
          style={(estado) => [
            estilos.botao,
            !reduzido && Platform.OS === 'web' ? estilos.transicao : null,
            { backgroundColor: sobre(estado) ? marcaAoPassar(marcaPeca) : marcaPeca, borderColor: marcaPeca },
            estado.pressed && !reduzido ? estilos.apertado : null,
          ]}>
          <Texto style={[estilos.botaoTexto, { color: textoDoBotao }]}>{rotuloDoBotao}</Texto>
        </Pressable>
        {treino && seguir ? <Botao rotulo="Ver a lista" rotuloAcessivel={`Ver a lista: ${estado.sessao.nome}`} tipo="secundario" aoTocar={aoVerTreino} /> : null}
        {andamento ? descarte : null}
      </View>
    </View>
  );
}

/** Os exercícios do dia em linhas (nome e séries lado a lado, perto um do outro), com "+N exercícios" depois do quinto. */
function ExerciciosDeHoje({ lista }: { lista: Parameters<typeof exerciciosNoHoje>[0] }) {
  const { cores } = useTema();
  const { itens, mais } = exerciciosNoHoje(lista);
  return (
    <View style={estilos.lista}>
      <View role="list" aria-label="Exercícios de hoje">
        {itens.map((e, i) => (
          <View key={e.uid} role="listitem" style={[estilos.exercicio, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
            <Texto numerico variante="suave" style={estilos.ordem}>{i + 1}</Texto>
            <View style={estilos.nomeDoExercicio}><NomeCompactoDoExercicio nome={e.nome} /></View>
            <Texto variante="suave" numerico style={estilos.series}>{e.detalhe}</Texto>
          </View>
        ))}
      </View>
      {mais ? <Texto variante="suave" numerico>{textoDosOutrosExercicios(mais)}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(0.5), marginTop: espaco(1) },
  exercicio: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1.5), paddingVertical: espaco(1) },
  ordem: { width: 18, textAlign: 'right' },
  nomeDoExercicio: { flexShrink: 1, fontFamily: fontes.semi },
  series: { flexShrink: 0 },
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(0.75) },
  carregando: { minHeight: 140, opacity: 0.6 },
  linhaDescanso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O link fica do tamanho do texto (a linha inteira não é toque).
  linhaDoLink: { flexDirection: 'row' },
  rotulo: { fontFamily: fontes.negrito, letterSpacing: 1 },
  nome: { fontFamily: fontes.negrito, fontSize: 24, lineHeight: 30 },
  acao: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5), marginTop: espaco(0.75) },
  // Medidas do `Botao` primário (`ui/Botao`): 44 de altura, raio de controle, rótulo semi 15, afundar e 120 ms na web.
  botao: {
    minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE, borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
  },
  botaoTexto: { fontFamily: fontes.semi, fontSize: 15, textAlign: 'center' },
  apertado: { transform: [{ translateY: 1 }, { scale: 0.98 }] },
  transicao: { transitionProperty: 'background-color, border-color, transform', transitionDuration: '120ms' } as ViewStyle,
});
