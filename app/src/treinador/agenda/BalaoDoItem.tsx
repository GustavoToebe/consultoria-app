import { Pencil, SquareArrowOutUpRight, Trash2, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { posicaoDoResumo, type RetanguloNaJanela } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { AlunosDoItem, CabecalhoDoItem, ConfirmacaoDoItem, LinhasDoItem, LinkDaFicha, MensagemDoItem, PresencaRapida } from './PecasDoItem';
import type { ItemAberto } from './useItemAberto';
import { nomeDoTipo } from './itemDaAgenda';

const LARGURA_DO_BALAO = 380;
const FOLGA = 16;

interface Props {
  aberto: ItemAberto;
  /** O bloco tocado (PC): o balão abre ao lado dele. Sem âncora (celular), vira folha. */
  ancora: RetanguloNaJanela | null;
  aoFechar: () => void;
  /** Sem permissão, sem o lápis. */
  aoEditar?: () => void;
  /** Sem ele (aniversário), sem o ↗. */
  aoAbrirDetalhes?: () => void;
}

/**
 * O balão do item (visão rápida, como no Google Agenda; 30/11): no topo, os ícones Editar, Abrir detalhes, Excluir ou
 * Cancelar (perigo, com confirmação no próprio balão) e Fechar; embaixo, as linhas com ícone (só as preenchidas), os alunos e,
 * no compromisso que já começou, "Realizado" e "Falta". O mesmo para compromisso e evento; o aniversário só informa. No PC
 * fica ao lado do bloco, sem escurecer a tela (Esc e clique fora fecham); no celular, numa `Folha`.
 */
export function BalaoDoItem({ aberto, ancora, aoFechar, aoEditar, aoAbrirDetalhes }: Props) {
  const { cores } = useTema();
  const { item, remover } = aberto;
  // O nome do diálogo: "Resumo do compromisso", "Resumo do evento" ou "Aniversário".
  const titulo = item.origem === 'ANIVERSARIO' ? nomeDoTipo(item) : `Resumo do ${nomeDoTipo(item).toLowerCase()}`;
  const icones = <>
    {aoEditar ? <IconeBotao Icone={Pencil} rotulo="Editar" aoTocar={aoEditar} /> : null}
    {aoAbrirDetalhes ? <IconeBotao Icone={SquareArrowOutUpRight} rotulo="Abrir detalhes" aoTocar={aoAbrirDetalhes} /> : null}
    {remover?.destrutivo ? <IconeBotao Icone={Trash2} rotulo={remover.rotulo} cor={cores.perigo} aoTocar={remover.pedir}
      desabilitado={!remover.disponivel || aberto.enviando !== null} /> : null}
  </>;
  const emLinha = !!ancora;
  const corpo = <>
    <CabecalhoDoItem aberto={aberto} />
    <LinhasDoItem aberto={aberto} comDescricao={false} />
    <AlunosDoItem aberto={aberto} />
    {item.origem === 'ANIVERSARIO' ? <LinkDaFicha alunoId={item.alunoId} nome={item.titulo} /> : null}
    <PresencaRapida aberto={aberto} aoAbrirDetalhes={aoAbrirDetalhes} />
    <MensagemDoItem aberto={aberto} />
    <ConfirmacaoDoItem aberto={aberto} emLinha={emLinha} />
  </>;
  if (!ancora) return <Folha visivel titulo={titulo} aoFechar={aoFechar} acaoNoTopo={<View style={estilos.icones}>{icones}</View>}>{corpo}</Folha>;
  return (
    // Esc com a confirmação aberta volta só dela (fecha primeiro o que está por cima).
    <CartaoAncorado ancora={ancora} titulo={titulo} aoFechar={aoFechar} aoEsc={aberto.pergunta ? aberto.voltar : aoFechar}
      icones={<>{icones}<IconeBotao Icone={X} rotulo="Fechar" aoTocar={aoFechar} /></>}>
      {corpo}
    </CartaoAncorado>
  );
}

/**
 * O cartão do PC: `Modal` transparente (a trava de foco e o Esc são dele), o fundo inteiro fecha no clique e o cartão fica
 * ao lado do bloco (`posicaoDoResumo`), na superfície elevada com o contorno do contêiner, sem sombra. O foco entra no
 * cartão (o leitor de tela lê o nome do diálogo e segue pelo conteúdo).
 */
function CartaoAncorado({ ancora, titulo, aoFechar, aoEsc, icones, children }: { ancora: RetanguloNaJanela; titulo: string; aoFechar: () => void; aoEsc: () => void; icones: ReactNode; children: ReactNode }) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const [altura, setAltura] = useState(0);
  const cartao = useRef<View>(null);
  const largura = Math.min(LARGURA_DO_BALAO, width - 2 * FOLGA);
  const lugar = posicaoDoResumo(ancora, { largura, altura }, { largura: width, altura: height }, FOLGA);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const relogio = setTimeout(() => (cartao.current as unknown as HTMLElement | null)?.focus?.(), 0);
    return () => clearTimeout(relogio);
  }, []);
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoEsc}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessible={false} focusable={false} tabIndex={-1} />
      <View ref={cartao} role="dialog" aria-modal aria-label={titulo} tabIndex={-1} testID="balao-do-item"
        onLayout={(e) => setAltura(Math.round(e.nativeEvent.layout.height))}
        style={[estilos.cartao, {
          left: lugar.esquerda, top: lugar.topo, width: largura, maxHeight: height - 2 * FOLGA,
          backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco,
        }]}>
        <View style={estilos.topo}>{icones}</View>
        <ScrollView contentContainerStyle={estilos.rolagem}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  icones: { flexDirection: 'row', alignItems: 'center' },
  cartao: { position: 'absolute', borderRadius: RAIO, overflow: 'hidden' },
  topo: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: espaco(0.5), paddingTop: espaco(0.5) },
  rolagem: { paddingHorizontal: espaco(2), paddingBottom: espaco(2), gap: espaco(2) },
});
