import { X } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, SlideInDown } from 'react-native-reanimated';

import { acaoDaTecla, andamentoDoTutorial } from '../dominio/tutorial';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO } from '../tema/tokens';
import { useBarraAoRolar } from '../ui/BarraAoRolar';
import { Botao } from '../ui/Botao';
import { IconeBotao } from '../ui/IconeBotao';
import { ListaComIcones } from '../ui/ListaComIcones';
import { SecaoRecolhivel } from '../ui/SecaoRecolhivel';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useMovimentoReduzido } from '../ui/useMovimentoReduzido';
import { useTeclado } from '../ui/usoWeb';
import type { PassoDoTutorial } from './tutorial';

/** Nome do painel para o leitor de tela e o e2e (`getByRole('complementary', { name })`). */
export const NOME_DO_PAINEL = 'Tutorial passo a passo';

export type VistaDoTutorial =
  | { tipo: 'retomar'; posicao: number }
  | { tipo: 'passo'; posicao: number };

interface Props {
  vista: VistaDoTutorial;
  /** Os passos que a pessoa vê, na ordem: "Passo N de M" conta só estes. */
  passos: readonly PassoDoTutorial[];
  /** `true` no PC e no tablet (painel à direita, `largura`); `false` no celular (folha de baixo, até metade da altura). */
  lateral: boolean;
  largura: number;
  alturaMaxima: number;
  irPara: (posicao: number) => void;
  /** ✕ ou Esc: encerra e guarda onde parou. */
  fechar: () => void;
  /** "Concluir" no último passo e "Pular tutorial": encerra e esquece o progresso. */
  encerrar: () => void;
}

/**
 * Painel do Tutorial passo a passo (11/12): ao lado da tela no PC e numa folha de baixo no celular, sem véu e sem prender o
 * foco (não é diálogo: é uma região `complementary`, e a tela real continua clicável). Cabeçalho com "Passo N de M", a
 * barra segmentada (cada segmento leva ao passo) e o título; o corpo rola com o resumo, os pontos com ícone e o "Ver
 * detalhes" com o texto completo do guia; o rodapé fica fixo. Com o foco dentro do painel, ← e → trocam de passo e Esc
 * fecha; com o foco solto na página (nada focado e nenhum diálogo aberto), Esc também fecha.
 */
export function PainelDoTutorial({ vista, passos, lateral, largura, alturaMaxima, irPara, fechar, encerrar }: Props) {
  const { cores, bordas } = useTema();
  const reduzido = useMovimentoReduzido();
  const barra = useBarraAoRolar();
  const caixa = useRef<View>(null);
  const titulo = useRef<View>(null);
  const andamento = andamentoDoTutorial(vista.posicao, passos.length);
  const passo = passos[andamento.posicao];

  // Ao abrir (e ao trocar de "continuar" para o passo), o foco vai ao título: o leitor de tela lê onde está. Trocar de passo
  // pelo botão deixa o foco no botão (a região ao vivo do cabeçalho anuncia o passo novo).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (titulo.current as unknown as HTMLElement | null)?.focus?.({ preventScroll: true });
  }, [vista.tipo]);

  useTeclado(true, ({ key, alvo }) => {
    const raiz = caixa.current as unknown as HTMLElement | null;
    const ativo = typeof document === 'undefined' ? null : document.activeElement;
    const dentro = !!raiz && !!alvo && raiz.contains(alvo);
    const solto = !dentro && key === 'Escape' && (!ativo || ativo === document.body) && !document.querySelector('[aria-modal="true"]');
    if (!dentro && !solto) return false;
    const emCampo = !!alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable);
    const acao = acaoDaTecla(key, emCampo);
    if (acao === 'fechar') fechar();
    else if (acao === 'anterior' && vista.tipo === 'passo' && !andamento.primeiro) irPara(andamento.posicao - 1);
    else if (acao === 'proximo' && vista.tipo === 'passo' && !andamento.ultimo) irPara(andamento.posicao + 1);
    else return false;
    return true;
  });

  if (!passo) return null;
  const entrada = reduzido ? undefined : (lateral ? FadeIn.duration(150) : SlideInDown.duration(200)).reduceMotion(ReduceMotion.System);
  const forma = lateral
    ? [estilos.lateral, { width: largura, borderLeftColor: cores.divisor, borderLeftWidth: bordas.bloco }]
    // A barra de baixo do aluno fica por cima do conteúdo (`ui/BarraAoRolar`): a folha sobe acima dela.
    : [estilos.folha, { maxHeight: alturaMaxima, borderTopColor: cores.divisor, borderTopWidth: bordas.bloco, marginBottom: barra?.dona ? barra.altura : 0 }];

  const fecharBotao = <IconeBotao Icone={X} rotulo="Fechar o tutorial" aoTocar={fechar} />;
  let cabeca: ReactNode;
  let corpo: ReactNode;
  let rodape: ReactNode;
  if (vista.tipo === 'retomar') {
    cabeca = (
      <View style={estilos.linhaDoTopo}>
        <View ref={titulo} tabIndex={-1} style={estilos.tituloDoRetomar}>
          <Texto variante="bloco" nivel={2}>Continuar o tutorial?</Texto>
        </View>
        {fecharBotao}
      </View>
    );
    corpo = <Texto numerico>{`Você parou no passo ${andamento.posicao + 1} de ${passos.length}: ${passo.titulo}.`}</Texto>;
    rodape = (
      <View style={estilos.direita}>
        <Botao rotulo="Recomeçar" tipo="secundario" aoTocar={() => irPara(0)} />
        <Botao rotulo={`Continuar do passo ${andamento.posicao + 1}`} aoTocar={() => irPara(andamento.posicao)} />
      </View>
    );
  } else {
    cabeca = (
      <>
        <View style={estilos.linhaDoTopo}>
          {/* O passo e o título numa região ao vivo: trocar de passo anuncia "Passo 3 de 17, Alunos". */}
          <View accessibilityLiveRegion="polite" aria-live="polite" style={estilos.anuncio}>
            <Texto variante="pequeno" numerico>{andamento.progresso}</Texto>
            <View ref={titulo} tabIndex={-1}>
              <Texto variante="bloco" nivel={2}>{passo.titulo}</Texto>
            </View>
          </View>
          {fecharBotao}
        </View>
        <Segmentos passos={passos} atual={andamento.posicao} irPara={irPara} />
      </>
    );
    corpo = (
      <>
        <Texto>{passo.resumo}</Texto>
        <ListaComIcones itens={passo.pontos} />
        {/* Uma seção por passo: o passo seguinte começa com os detalhes fechados. */}
        <SecaoRecolhivel key={passo.titulo} titulo="Ver detalhes" nivel={3}>
          <Texto variante="suave">{passo.texto}</Texto>
        </SecaoRecolhivel>
      </>
    );
    rodape = (
      <>
        <Botao rotulo="Pular tutorial" tipo="fantasma" tamanho="pequeno" aoTocar={encerrar} />
        <View style={estilos.direita}>
          {andamento.primeiro ? null : <Botao rotulo="Anterior" tipo="secundario" aoTocar={() => irPara(andamento.posicao - 1)} />}
          {andamento.ultimo
            ? <Botao rotulo="Concluir" aoTocar={encerrar} />
            : <Botao rotulo="Próximo" aoTocar={() => irPara(andamento.posicao + 1)} />}
        </View>
      </>
    );
  }

  return (
    <Animated.View entering={entrada} style={[forma, { backgroundColor: cores.superficie }]}>
      <View ref={caixa} role="complementary" aria-label={NOME_DO_PAINEL} style={estilos.caixa}>
        <View style={estilos.cabeca}>{cabeca}</View>
        <ScrollView style={[estilos.rolagem, lateral ? estilos.rolagemLateral : null]} contentContainerStyle={estilos.corpo}>{corpo}</ScrollView>
        <View style={[estilos.rodape, { borderTopColor: cores.divisor }]}>{rodape}</View>
      </View>
    </Animated.View>
  );
}

/**
 * Barra de progresso segmentada: um segmento por passo visível; o feito em `textoSuave`, o atual em `texto`, o que falta em
 * `superficie3` (neutros: progresso não é situação). Cada segmento é um botão "Ir ao passo N: título" de 24 px de altura;
 * a largura passa abaixo de 24 px com 17 passos, e o mesmo caminho existe em Anterior e Próximo (WCAG 2.5.8, controle equivalente).
 */
function Segmentos({ passos, atual, irPara }: { passos: readonly PassoDoTutorial[]; atual: number; irPara: (posicao: number) => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.segmentos}>
      {passos.map((p, i) => {
        const cor = i === atual ? cores.texto : i < atual ? cores.textoSuave : cores.superficie3;
        return (
          <Pressable key={p.titulo} accessibilityRole="button" aria-label={`Ir ao passo ${i + 1}: ${p.titulo}`}
            aria-current={i === atual ? 'step' : undefined} onPress={() => irPara(i)} style={estilos.segmento}>
            {(estado) => <View style={[estilos.traco, { backgroundColor: sobre(estado) && i !== atual ? cores.textoSuave : cor }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  lateral: { alignSelf: 'stretch' },
  folha: { flexShrink: 0, borderTopLeftRadius: RAIO, borderTopRightRadius: RAIO, overflow: 'hidden' },
  caixa: { flexShrink: 1, flexGrow: 1, minHeight: 0 },
  cabeca: { paddingHorizontal: espaco(2), paddingTop: espaco(2), paddingBottom: espaco(1), gap: espaco(1) },
  linhaDoTopo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  anuncio: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  tituloDoRetomar: { flex: 1, minWidth: 0, alignSelf: 'center' },
  segmentos: { flexDirection: 'row', gap: 4 },
  segmento: { flex: 1, height: 24, justifyContent: 'center' },
  traco: { height: 6, borderRadius: 3 },
  rolagem: { flexGrow: 0, flexShrink: 1 },
  // No PC o rodapé fica no pé do painel, como numa folha lateral; na folha de baixo, logo abaixo do texto.
  rolagemLateral: { flexGrow: 1 },
  corpo: { paddingHorizontal: espaco(2), paddingBottom: espaco(2), gap: espaco(2) },
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), padding: espaco(2), borderTopWidth: 1 },
  direita: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginLeft: 'auto' },
});
