import { CalendarDays, ChevronRight, CircleCheck, Dumbbell, HeartPulse, Layers, Target, TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao, ConteudoTreino, Problema } from '../../api/tipos';
import { totaisSemTrabalho } from '../../dominio/abasDasSessoes';
import { contarPlano, textoDosTotaisDaSessao, textoDosTotaisDoPlano } from '../../dominio/contagemDoTreino';
import { corDoTipoDeSerie, COR_DO_WORKING_SET } from '../../dominio/corDaSerie';
import { primeiraPendencia, type PrimeiraPendencia } from '../../dominio/editorDeTreino';
import { tipoPorCodigo } from '../../dominio/metodologia';
import type { ResumoDaSessaoPorContagem } from '../../dominio/inspetorDoTreino';
import { pontosDoPlano, resumoDasPendencias, type PontoParaRevisar } from '../../dominio/pontosParaRevisar';
import type { Preferencias } from '../../dominio/preferencias';
import { uidsDoPrimeiroProblema } from '../../dominio/problemasDoPlano';
import { textoDoSeloDeCardio, type CardioDoResumo } from '../../dominio/volumeDoTreino';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { coresDoBotaoDePerigo } from '../../ui/botaoDePerigo';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { BotaoDeEstadoDaValidacao, type FormaDaValidacao } from '../plano/BotaoDeEstadoDaValidacao';
import { TituloComContagens, type Contagem } from '../plano/SeloContagem';

/** Ids no DOM (web) da sessão e da configuração: o foco procura o campo marcado só dentro da área da pendência. */
export const idDaSessao = (uid: string) => `sessao-${uid}`;
export const ID_DA_CONFIGURACAO = 'configuracao-do-treino';

/** Tempo para a seleção (sessão, exercício, bloco) renderizar antes de procurar o campo marcado. */
export const ESPERA_DA_SELECAO = 80;

export interface PropsDoEstado {
  conteudo: ConteudoTreino;
  /** Erros vivos: a validação local (sempre ligada aqui) junto com os do servidor (`juntarProblemas`). */
  erros: readonly Problema[];
  /** Modelo do Planejamento: nada se publica, então "Sem pendências"; no plano do aluno, "Pronto para publicar". */
  modelo: boolean;
  /** Seleciona sessão, exercício e bloco da primeira pendência, abre o recolhido e foca o campo (o editor faz). */
  aoIrAPendencia: (p: PrimeiraPendencia, uids: string[]) => void;
  /**
   * Abre a série do ponto para revisar ("Série 5 sem descanso", SERIE-ABERTA 0.6): sessão, exercício e bloco. Só com ele
   * os pontos entram no selo; sem ele o selo conta só os erros, como antes da proposta de 27/11.
   */
  aoIrAoPonto?: (p: PontoParaRevisar) => void;
}

/**
 * O selo das Sessões (proposta de 27/11): "✓ Sem pendências" / "Pronto para publicar" ou "● N pendências", que leva à
 * primeira (o erro que impede publicar antes do ponto para revisar). Texto e tom vêm de `resumoDasPendencias`: vermelho
 * com erro, âmbar só com pontos. Só informa: nada trava salvar.
 */
export function EstadoDasPendencias(props: PropsDoEstado) {
  const { cores } = useTema();
  const { resumo, ir } = useIrAPendencia(props);
  const { erros, modelo } = props;
  if (!resumo.alvo) {
    return (
      <View style={estilos.estado}>
        <Selo tipo="sucesso" Icone={CircleCheck} texto={resumo.texto} />
      </View>
    );
  }
  // Com erro, vira botão da altura dos vizinhos ("Colar treino", seletor do modo): alerta + texto + seta, no tom do botão de
  // perigo tonal. No plano do aluno o nome acessível diz o que impede; só pontos para revisar seguem como selo âmbar.
  if (resumo.tom === 'perigo') {
    const c = coresDoBotaoDePerigo(cores);
    const qtd = erros.length;
    const nome = modelo ? `${resumo.texto} · Ir à primeira pendência`
      : `Ver ${qtd} ${qtd === 1 ? 'problema que impede' : 'problemas que impedem'} publicar · Ir à primeira pendência`;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={nome} onPress={ir}
        style={(estado) => [estilos.botaoDePerigo, { backgroundColor: c.fundo, borderColor: sobre(estado) ? c.bordaAoPassar : c.borda }]}>
        <TriangleAlert size={18} color={c.texto} strokeWidth={2} />
        <Texto numberOfLines={2} style={[estilos.rotuloDoBotao, { color: c.texto }]}>{resumo.texto}</Texto>
        <ChevronRight size={18} color={c.texto} strokeWidth={2} />
      </Pressable>
    );
  }
  // Na tela, o selo e a seta; o nome acessível diz o que o toque faz ("… · Ir à primeira pendência").
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${resumo.texto} · Ir à primeira pendência`} onPress={ir}
      style={(estado) => [estilos.estado, estilos.clicavel, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      <Selo tipo="atencao" texto={resumo.texto} />
      <ChevronRight size={16} color={cores.textoSuave} strokeWidth={2} />
    </Pressable>
  );
}

/**
 * O resumo das pendências (`resumoDasPendencias`) e o "ir à primeira": a primeira pendência (o erro que impede publicar
 * antes do ponto para revisar) é selecionada, aberta e focada. `ir` não faz nada sem pendência.
 */
function useIrAPendencia({ conteudo, erros, modelo, aoIrAPendencia, aoIrAoPonto }: PropsDoEstado) {
  const { rolarAte } = useRolagem();
  const resumo = resumoDasPendencias({ erros, pontos: aoIrAoPonto ? pontosDoPlano(conteudo) : [], modelo });
  const alvo = resumo.alvo;
  const ir = () => {
    if (!alvo) return;
    if (alvo.tipo === 'ponto') {
      aoIrAoPonto?.(alvo.ponto);
      if (Platform.OS !== 'web') rolarAte([alvo.ponto.exercicioUid, alvo.ponto.sessaoUid]);
      return;
    }
    const pendencia = primeiraPendencia(conteudo, erros);
    if (!pendencia) return;
    const uids = uidsDoPrimeiroProblema(conteudo, erros);
    aoIrAPendencia(pendencia, uids);
    if (Platform.OS !== 'web') { rolarAte(uids); return; }
    // Depois de a seleção abrir sessão, exercício, bloco e o recolhido: foca o 1º campo marcado e o põe no meio da tela
    // (fora da barra grudada). Pendência sem campo (sessão de treino sem exercício) só rola até o item.
    // shortcut: no celular nativo só rola até o item, sem focar o campo; trocar por ref por campo se pedirem foco lá.
    // Vindo do "Mais ações" (celular), espera o menu sair: ele prende o foco e, ao fechar, o devolve ao ⋯.
    depoisDeFecharAsFolhas(() => setTimeout(() => {
      const area = pendencia.sessaoUid ? `[id="${idDaSessao(pendencia.sessaoUid)}"]` : `[id="${ID_DA_CONFIGURACAO}"]`;
      const campo = document.querySelector<HTMLElement>(`${area} [aria-invalid="true"]`);
      if (!campo) { rolarAte(uids); return; }
      campo.focus({ preventScroll: true });
      campo.scrollIntoView({ block: 'center' });
    }, ESPERA_DA_SELECAO));
  };
  return { resumo, ir };
}

/**
 * Validação do plano do aluno num lugar só (09/12): o "Validar" e o selo das Sessões viram um botão de estado ao lado do
 * "Publicar treino", da altura dele. Verde "Pronto para publicar" ou âmbar "N problemas para publicar" / "N pontos para
 * revisar" (pedido do Gustavo: âmbar também com erro; o vermelho fica no campo). O clique roda a validação de sempre
 * (`aoValidar`: salva, valida no servidor e abre o cartão do resultado) e, com pendência, leva à primeira, como o selo fazia.
 */
export function BotaoDaValidacao({ aoValidar, validando, forma, ...estado }: PropsDoEstado & { aoValidar: () => void; validando: boolean; forma?: FormaDaValidacao }) {
  const { resumo, ir } = useIrAPendencia(estado);
  return (
    <BotaoDeEstadoDaValidacao texto={resumo.texto} pronto={!resumo.alvo} validando={validando} forma={forma}
      rotuloAcessivel={`${resumo.texto} · Validar${resumo.alvo ? ' · Ir à primeira pendência' : ''}`}
      aoTocar={() => { aoValidar(); ir(); }} />
  );
}

/**
 * Cabeçalho das Sessões do editor (proposta de 27/11): "Sessões" e, na mesma linha, os totais do plano ("7 sessões · 27
 * exercícios · 81 séries"); os da sessão aberta moram no cabeçalho dela. À direita, o seletor Simples · Avançado (`antes`,
 * 03/12), o selo das pendências (a mesma validação da publicação, ao vivo) e depois a ação ("Colar treino").
 */
export function ContadoresDoTreino({ acao, antes, porCima, semPendencias, ...estado }: PropsDoEstado & {
  /** Plano do aluno (09/12): o estado das pendências mora no botão da validação do topo, não aqui. */
  semPendencias?: boolean;
  /** Ação do cabeçalho, depois do selo ("Colar treino (Docs / PDF)"). */
  acao?: ReactNode;
  /** Antes do selo: o seletor do modo do editor (`SegmentoDoModo`). */
  antes?: ReactNode;
  /** Um balão (o ⓘ do `antes`) está aberto: a linha sobe de camada para as abas das sessões não o cobrirem (web). */
  porCima?: boolean;
}) {
  return (
    <View style={[estilos.cabecalho, porCima ? estilos.porCima : null]}>
      <View style={estilos.titulo}>
        <TituloComContagens titulo="Sessões" contagens={contagensDoPlano(estado.conteudo)} />
      </View>
      <View style={[estilos.direita, porCima ? estilos.porCima : null]}>
        {antes}
        {semPendencias ? null : <EstadoDasPendencias {...estado} />}
        {acao}
      </View>
    </View>
  );
}

/** "7 sessões · 23 exercícios · 119 séries" em três selos (10/12): o texto e a ordem de `textoDosTotaisDoPlano`. */
function contagensDoPlano(conteudo: ConteudoTreino): Contagem[] {
  const [sessoes, exercicios, series] = textoDosTotaisDoPlano(contarPlano(conteudo)).split(' · ');
  return [
    { texto: sessoes, Icone: CalendarDays, cor: 'AZUL' },
    { texto: exercicios, Icone: Dumbbell, cor: 'CIANO' },
    { texto: series, Icone: Layers, cor: 'VIOLETA' },
  ];
}

/**
 * "6 exercícios · 25 séries · 9 de trabalho" em selos (11/12), no cabeçalho e no Resumo da sessão: exercícios e séries com
 * o ícone e a cor das Sessões, e o "de trabalho" na cor do Working set: a do treinador (`config`) e, no modo daltônico, a da
 * paleta distinguível, a mesma do ladrilho "WS" do Resumo (`ui/useCorDosTipos.doResumo`; também no modo "Cor de ação",
 * porque é a cor do tipo, não da série). O texto é o de `textoDosTotaisDaSessao`
 * (`totaisSemTrabalho` na sessão toda simples, que não tem o "de trabalho"). Com `cardio` (11/12, `resumoDoTreino`), o selo
 * "Cardio N min" no fim, só quando há cardio com tempo: é ele que o cabeçalho da sessão e a linha da semana mostram.
 */
export function contagensDaSessao(
  r: TotaisDaSessao,
  semTrabalho = false,
  config?: Configuracao | null,
  preferencias?: Pick<Preferencias, 'modoDaltonico'>,
): Contagem[] {
  const cardio = r.cardio ? textoDoSeloDeCardio(r.cardio) : null;
  const [exercicios, series, trabalho] = (semTrabalho ? totaisSemTrabalho(r) : textoDosTotaisDaSessao(r)).split(' · ');
  return [
    { texto: exercicios, Icone: Dumbbell, cor: 'CIANO' },
    { texto: series, Icone: Layers, cor: 'VIOLETA' },
    ...(trabalho ? [{ texto: trabalho, Icone: Target, cor: corDoWorkingSet(config, preferencias), dica: 'Séries de trabalho (Working set)' }] : []),
    // Magenta: a única cor de identificação que os outros selos da linha não usam.
    ...(cardio ? [{ texto: cardio, Icone: HeartPulse, cor: 'MAGENTA' as const }] : []),
  ];
}

function corDoWorkingSet(config: Configuracao | null | undefined, preferencias?: Pick<Preferencias, 'modoDaltonico'>) {
  return corDoTipoDeSerie('WORKING', null, tipoPorCodigo(config, 'WORKING')?.cor, { modoDaltonico: preferencias?.modoDaltonico }) ?? COR_DO_WORKING_SET;
}

/** O que os selos da sessão (e da semana) leem: os totais e, quando quem chama tem, o tempo de cardio. */
export type TotaisDaSessao = Pick<ResumoDaSessaoPorContagem, 'exercicios' | 'series' | 'seriesDeTrabalho'> & { cardio?: Pick<CardioDoResumo, 'segundos'> };

const estilos = StyleSheet.create({
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  // Título e totais na mesma linha; em 390 px ou com texto grande os totais descem para baixo do título.
  titulo: { flexGrow: 1, flexShrink: 1, flexBasis: 280 },
  direita: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), maxWidth: '100%' },
  porCima: { zIndex: 10 },
  // A altura do "Colar treino" ao lado; o selo clicável tem o alvo de 44.
  estado: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, maxWidth: '100%' },
  clicavel: { paddingHorizontal: espaco(1), borderRadius: RAIO },
  // Botão de erro: a altura, o raio, o padding e o texto do `Botao` ("Colar treino") ao lado.
  botaoDePerigo: {
    maxWidth: '100%', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1),
    paddingHorizontal: espaco(2), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  rotuloDoBotao: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
});
