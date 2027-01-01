import { PortalHost } from '@rn-primitives/portal';
import { Ban, Copy, Pencil, SquareArrowOutUpRight, Trash2, X } from 'lucide-react-native';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { posicaoDoResumo, type RetanguloNaJanela } from '../../dominio/agendaCalendario';
import { linkParaAbrir } from '../../dominio/links';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { escDeOutraCamada, Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PortalDaFolha } from '../../ui/portalDaFolha';
import { Texto } from '../../ui/Texto';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { AbrirNoGoogle } from '../googleAgenda/PecasDoGoogle';
import { AcoesDoRetorno, AlunosDoItem, BotaoDaAtualizacao, BotaoDaFicha, BotaoDeEntrar, CabecalhoDoItem, ConfirmacaoDoItem, LinhasDoItem, MensagemDoItem } from './PecasDoItem';
import { PresencaRapida } from './PresencaDoItem';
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
  aoDuplicar?: () => void;
  meus: boolean;
}

/**
 * O balão do item (visão rápida, como no Google Agenda; 30/11): na linha do título, os ícones Editar, Abrir
 * detalhes, Excluir ou Cancelar (perigo, com confirmação no próprio balão) e Fechar; embaixo o chip, as linhas com ícone
 * (só as preenchidas), os alunos e, no compromisso que já começou, "Realizado" e "Falta", e as ações: abrir a ficha ou a atualização (22/12), duplicar e, no cancelado, reabrir ou excluir. O mesmo
 * cabeçalho e as mesmas linhas para compromisso, evento e aniversário (que só informa, sem editar nem excluir). No PC
 * fica ao lado do bloco, sem escurecer a tela (Esc e clique fora fecham); no celular, numa `Folha`.
 */
export function BalaoDoItem({ aberto, ancora, aoFechar, aoEditar, aoAbrirDetalhes, aoDuplicar, meus }: Props) {
  const { cores } = useTema();
  const { item, remover, excluir } = aberto;
  const salvando = aberto.enviando !== null;
  // O nome do diálogo: "Resumo do compromisso", "Resumo do evento", "Aniversário", "Retorno de interessado" ou o nome da agenda extra.
  const titulo = item.origem === 'ANIVERSARIO' || item.origem === 'EXTRA' || item.origem === 'RETORNO_INTERESSADO' || item.origem === 'GOOGLE' ? nomeDoTipo(item) : `Resumo ${item.origem === 'ATUALIZACAO' ? 'da' : 'do'} ${nomeDoTipo(item).toLowerCase()}`;
  const link = aberto.compromisso && !aberto.compromisso.cancelado ? aberto.compromisso.linkChamada : null;
  // Só o endereço que passa na mesma conferência de quem abre (https); sem ele, sem botão.
  const noGoogle = linkParaAbrir(aberto.google?.link);
  const icones = <>
    {aoEditar ? <IconeBotao Icone={Pencil} rotulo="Editar" aoTocar={aoEditar} /> : null}
    {aoAbrirDetalhes ? <IconeBotao Icone={SquareArrowOutUpRight} rotulo="Abrir detalhes" aoTocar={aoAbrirDetalhes} /> : null}
    {remover?.destrutivo ? <IconeBotao Icone={item.origem === 'COMPROMISSO' ? Ban : Trash2} rotulo={remover.rotulo} cor={cores.perigo} aoTocar={remover.pedir}
      desabilitado={!remover.disponivel || aberto.enviando !== null} /> : null}
  </>;
  const emLinha = !!ancora;
  const atualizacao = item.origem === 'ATUALIZACAO' && item.fonte.origem === 'ATUALIZACAO' ? item.fonte.atualizacao : null;
  // A ficha: o aluno do compromisso (um só), o da atualização, o do aniversário ou o da agenda extra.
  const alunoDaFicha = item.origem === 'ANIVERSARIO' ? item.alunoId : item.fonte.origem === 'EXTRA' ? item.fonte.extra.alunoId : atualizacao ? atualizacao.alunoId : aberto.compromisso?.participantes.length === 1 ? aberto.compromisso.participantes[0]?.id : undefined;
  const sair = (ir: () => void) => { aoFechar(); if (ancora) ir(); else depoisDeFecharAsFolhas(ir); };
  // No PC os ícones ficam na linha do título; na folha (celular) já estão no topo dela, ao lado do título "Resumo do ...".
  const corpo = <>
    <CabecalhoDoItem aberto={aberto} noBalao acoes={emLinha ? <>{icones}<IconeBotao Icone={X} rotulo="Fechar" aoTocar={aoFechar} /></> : undefined} />
    {/* O retorno não tem detalhes: o que fazer aparece inteiro aqui. */}
    <LinhasDoItem aberto={aberto} comDescricao={!!aberto.retorno} />
    <AlunosDoItem aberto={aberto} />
    <PresencaRapida aberto={aberto} aoAbrirDetalhes={aoAbrirDetalhes} />
    {atualizacao && atualizacao.fase !== 'ENVIADA' && atualizacao.fase !== 'REVISADA' ? <Texto variante="pequeno">A data é o prazo do aluno. Para adiar, ele usa “Vou atrasar” no app dele.</Texto> : null}
    {!alunoDaFicha && !aberto.retorno && !aoDuplicar && !excluir && !link && !noGoogle ? null : <LinhaDeAcoes>
      {link ? <BotaoDeEntrar link={link} /> : null}
      {noGoogle ? <AbrirNoGoogle rotulo="Abrir no Google" endereco={noGoogle} /> : null}
      {atualizacao ? <BotaoDaAtualizacao atualizacao={atualizacao} meus={meus} aoSair={sair} /> : null}
      {aberto.retorno ? <AcoesDoRetorno aberto={aberto} retorno={aberto.retorno} aoSair={sair} /> : null}
      {alunoDaFicha ? <BotaoDaFicha alunoId={alunoDaFicha} /> : null}
      {aoDuplicar ? <Botao rotulo="Duplicar" tipo="secundario" Icone={Copy} aoTocar={aoDuplicar} desabilitado={salvando || aberto.copia === undefined}
        motivo={salvando ? 'Salvando.' : 'Carregando o evento.'} /> : null}
      {remover && !remover.destrutivo ? <Botao rotulo={remover.rotulo} tipo="secundario" aoTocar={remover.pedir} desabilitado={salvando} motivo="Salvando." /> : null}
      {excluir ? <Botao rotulo="Excluir compromisso" tipo="perigo" Icone={Trash2} aoTocar={excluir.pedir} desabilitado={salvando} motivo="Salvando." /> : null}
    </LinhaDeAcoes>}
    <MensagemDoItem aberto={aberto} />
    <ConfirmacaoDoItem aberto={aberto} emLinha={emLinha} />
  </>;
  if (!ancora) return <Folha visivel titulo={titulo} aoFechar={aoFechar} acaoNoTopo={<View style={estilos.icones}>{icones}</View>}>{corpo}</Folha>;
  return (
    // Esc com a confirmação aberta volta só dela (fecha primeiro o que está por cima).
    <CartaoAncorado ancora={ancora} titulo={titulo} aoFechar={aoFechar} aoEsc={aberto.pergunta ? aberto.voltar : aoFechar}>
      {corpo}
    </CartaoAncorado>
  );
}

/**
 * O cartão do PC: `Modal` transparente (a trava de foco e o Esc são dele), o fundo inteiro fecha no clique e o cartão fica
 * ao lado do bloco (`posicaoDoResumo`), na superfície elevada com o contorno do contêiner, sem sombra. O foco entra no
 * cartão (o leitor de tela lê o nome do diálogo e segue pelo conteúdo). `topo` fica parado enquanto o conteúdo rola. Quem usa:
 * o balão do item, a lista do dia (`ItensDoDia`) e a janela "Criar" ao lado do horário (`EditorDaAgenda`).
 */
export function CartaoAncorado({ ancora, titulo, aoFechar, aoEsc = aoFechar, topo, rodape, largura: pedida = LARGURA_DO_BALAO, testID = 'balao-do-item', children }: {
  ancora: RetanguloNaJanela; titulo: string; aoFechar: () => void; aoEsc?: () => void; topo?: ReactNode; rodape?: ReactNode; largura?: number; testID?: string; children: ReactNode;
}) {
  const { cores, bordas } = useTema();
  const { width, height } = useWindowDimensions();
  const [altura, setAltura] = useState(0);
  const cartao = useRef<View>(null);
  // Confirmação aberta de dentro do cartão: no portal da raiz ela ficaria atrás deste `Modal`.
  const portal = useId();
  // No react-native-web o `ref` de uma View é o elemento do DOM (o cartão ancorado só existe na web).
  const [elemento, setElemento] = useState<HTMLElement | null>(null);
  const largura = Math.min(pedida, width - 2 * FOLGA);
  const lugar = posicaoDoResumo(ancora, { largura, altura }, { largura: width, altura: height }, FOLGA);
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const relogio = setTimeout(() => (cartao.current as unknown as HTMLElement | null)?.focus?.(), 0);
    return () => clearTimeout(relogio);
  }, []);
  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => { if (!escDeOutraCamada()) aoEsc(); }}>
      <PortalDaFolha.Provider value={{ nome: portal, elemento }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessible={false} focusable={false} tabIndex={-1} />
      <View ref={cartao} role="dialog" aria-modal aria-label={titulo} tabIndex={-1} testID={testID}
        onLayout={(e) => setAltura(Math.round(e.nativeEvent.layout.height))}
        style={[estilos.cartao, {
          left: lugar.esquerda, top: lugar.topo, width: largura, maxHeight: height - 2 * FOLGA,
          backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco,
        }]}>
        {topo}
        <ScrollView contentContainerStyle={estilos.rolagem}>{children}</ScrollView>
        {rodape}
      </View>
      <View ref={setElemento as unknown as (no: View | null) => void} style={StyleSheet.absoluteFill} pointerEvents="box-none"><PortalHost name={portal} /></View>
      </PortalDaFolha.Provider>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  icones: { flexDirection: 'row', alignItems: 'center' },
  cartao: { position: 'absolute', borderRadius: RAIO, overflow: 'hidden' },
  rolagem: { paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), gap: espaco(2) },
});
