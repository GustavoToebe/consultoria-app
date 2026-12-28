import { Check, ChevronDown, Ellipsis, Pause, Play, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { metaDoCronometro } from '../../dominio/cardioDoAluno';
import { partesDaPrevia, tempoCurto } from '../../dominio/cardio';
import { tempoDoCardio } from '../../dominio/registroDeCardio';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { FolhaDeAcoes } from '../../treinador/FolhaDeAcoes';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { vibrar } from '../../ui/vibrar';
import { useTelaAcesa } from '../useTelaAcesa';
import { horaDoInstante, rotuloDoTipo, segundosDoAndamento } from './alvoDoCardio';
import { ALTURA_DO_BOTAO, BotoesDaJanela, EtapaDaJanela, JANELA_BAIXA, type PropsDoDurante } from './EtapaDaJanela';
import { IconeDoCardio } from './IconeDoCardio';
import { TempoGigante } from './TempoGigante';
import { useAgora } from './useAgora';
import { useAnuncio } from './useRelogioDoIntervalado';

/** Cada uso simultâneo da trava tem a sua etiqueta: soltar a do cardio não apaga a tela do exercício. */
export const TRAVA_DO_CARDIO = 'cardio';

/** Seta para baixo (sai sem parar o tempo), o que está no meio e o menu com "Descartar". */
export function TopoDoDurante({ children, aoFechar, aoDescartar }: { children: React.ReactNode; aoFechar: () => void; aoDescartar: () => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <>
      <IconeBotao Icone={ChevronDown} rotulo="Sair da tela, o tempo continua" moldura aoTocar={aoFechar} />
      <View style={estilos.meioDoTopo}>{children}</View>
      <IconeBotao Icone={Ellipsis} rotulo="Mais opções do cardio" moldura aoTocar={() => setMenu(true)} />
      {menu ? <FolhaDeAcoes titulo="Cardio" aoFechar={() => setMenu(false)} acoes={[{ rotulo: 'Descartar cardio', detalhe: 'Apaga o tempo e não registra nada.', Icone: Trash2, perigo: true, aoTocar: aoDescartar }]} /> : null}
    </>
  );
}

/**
 * O contínuo: o tempo é o que se lê de longe. Com meta (a do aluno ou o tempo do treinador) o anel enche e aparece "Faltam"; sem
 * ela, só o tempo. Na meta vibra uma vez e continua contando; quem finaliza é o aluno. A tela fica acesa só enquanto conta.
 */
export function DuranteOCardio({ andamento, aoFechar, aoPausarOuRetomar, aoFinalizar, aoDescartar, aoAvisarMeta }: PropsDoDurante & { aoAvisarMeta: () => void }) {
  const { cores } = useTema();
  const { width, height } = useWindowDimensions();
  const pausado = andamento.timer.pausadoEm != null;
  useTelaAcesa(!pausado, TRAVA_DO_CARDIO);
  const agora = useAgora(!pausado);
  const feitos = segundosDoAndamento(andamento, agora);
  const meta = metaDoCronometro(andamento);
  const chegou = meta != null && feitos >= meta;
  const { anuncio, anunciar } = useAnuncio();
  // O aviso guardado no aparelho vale para a próxima abertura; a trava por ref, para o redesenho antes de ele chegar.
  const avisou = useRef(!!andamento.avisouMeta);
  useEffect(() => {
    if (!chegou || avisou.current) return;
    avisou.current = true;
    vibrar.sucesso();
    anunciar('Meta concluída. O tempo continua contando.');
    aoAvisarMeta();
  });
  const mudar = () => { aoPausarOuRetomar(); anunciar(pausado ? 'Cardio retomado' : 'Cardio pausado'); };

  const baixa = height < JANELA_BAIXA;
  // O anel é o que sobra depois do topo, dos cartões e dos botões; nunca menor que o tempo legível.
  const anel = Math.max(200, Math.min(360, width - espaco(6), height - (baixa ? 160 : 400)));
  const corDoTempo = pausado ? cores.textoSuave : cores.texto;
  const texto = tempoDoCardio(feitos);
  const tempo = (largura: number, teto: number) => <TempoGigante texto={texto} tempo={`${tempoCurto(feitos)}${pausado ? ', pausado' : ''}`} largura={largura} teto={teto} cor={corDoTempo} />;
  const situacao = pausado ? 'Pausado' : chegou ? 'Meta concluída' : meta != null ? `de ${tempoCurto(meta)}` : null;
  const linhaDaSituacao = (
    <View style={estilos.situacao}>
      {chegou && !pausado ? <Check size={18} color={cores.sucesso} strokeWidth={3} aria-hidden /> : null}
      <Texto numerico style={pausado || chegou ? estilos.forte : null} cor={chegou && !pausado ? cores.sucesso : pausado ? cores.texto : cores.textoSuave}>{situacao ?? 'Contando'}</Texto>
    </View>
  );
  // O pedido só de distância não tem anel: o alvo fica escrito.
  const pedido = andamento.cardio ? partesDaPrevia(andamento.cardio).slice(1).join(' · ') : '';
  return (
    <EtapaDaJanela noMeio
      topo={(
        <TopoDoDurante aoFechar={aoFechar} aoDescartar={aoDescartar}>
          <IconeDoCardio tipo={andamento.tipo} />
          <Texto nivel={1} numberOfLines={1} style={estilos.tipo}>{rotuloDoTipo(andamento.tipo)}</Texto>
        </TopoDoDurante>
      )}
      rodape={(
        <BotoesDaJanela>
          <Botao rotulo={pausado ? 'Retomar' : 'Pausar'} rotuloAcessivel={pausado ? 'Retomar cardio' : 'Pausar cardio'} Icone={pausado ? Play : Pause} tipo="secundario" cheio style={[estilos.botao, baixa && estilos.metade]} aoTocar={mudar} />
          <Botao rotulo="Finalizar" rotuloAcessivel="Finalizar cardio" tipo="acaoCheia" cheio style={[estilos.botao, baixa && estilos.metade]} aoTocar={aoFinalizar} />
        </BotoesDaJanela>
      )}>
      <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">{anuncio}</Texto>
      {meta != null ? (
        <View style={[estilos.anel, { width: anel, height: anel }]}>
          <AnelProgresso proporcao={feitos / meta} rotulo="Meta de tempo" tamanho={anel} espessura={14} duracao={250} cor={pausado ? cores.bordaCampo : chegou ? cores.sucesso : cores.informacao} trilho={cores.superficie3} />
          <View style={estilos.dentroDoAnel} pointerEvents="none">{tempo(anel * 0.74, 112)}{linhaDaSituacao}</View>
        </View>
      ) : (
        <View style={estilos.semAnel}>{tempo(Math.min(width, 640) - espaco(4), width >= LARGURA_MENU_LATERAL ? 152 : 120)}{linhaDaSituacao}</View>
      )}
      {pedido ? <Texto variante="suave" numerico style={estilos.centro}>Pedido: {pedido}</Texto> : null}
      <View style={estilos.cartoes}>
        {meta != null ? <Dado rotulo={chegou ? 'Além da meta' : 'Faltam'} valor={tempoDoCardio(Math.abs(meta - feitos))} /> : null}
        {andamento.comecouEm != null ? <Dado rotulo="Começou às" valor={horaDoInstante(andamento.comecouEm)} /> : null}
      </View>
      <View style={estilos.situacao}>
        <Check size={16} color={cores.textoSuave} aria-hidden />
        <Texto variante="suave">{pausado ? 'Pode sair da tela, o tempo fica guardado' : 'Pode sair da tela, o tempo continua'}</Texto>
      </View>
    </EtapaDaJanela>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.dado, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="suave">{rotulo}</Texto>
      <Texto numerico style={estilos.valor}>{valor}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  meioDoTopo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  tipo: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  anel: { alignSelf: 'center' },
  dentroDoAnel: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  semAnel: { alignItems: 'center', gap: espaco(1), paddingVertical: espaco(3) },
  situacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75) },
  forte: { fontFamily: fontes.semi },
  centro: { textAlign: 'center' },
  cartoes: { flexDirection: 'row', gap: espaco(1), width: '100%', maxWidth: 480, alignSelf: 'center' },
  dado: { flex: 1, minWidth: 0, alignItems: 'center', borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(1), gap: 2 },
  valor: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  botao: { minHeight: ALTURA_DO_BOTAO },
  metade: { flex: 1 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
