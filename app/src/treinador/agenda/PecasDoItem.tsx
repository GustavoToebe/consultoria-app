import type { Href } from 'expo-router';
import { AlignLeft, Bell, Clock, Lock, MapPin, Repeat, UserRound, type LucideIcon } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { alunosAVista, linhasDoItem, type LinhaDoItem, type TipoDaLinha } from '../../dominio/agendaItem';
import { nomesPorExtenso } from '../../dominio/agendaPresencial';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { LinkTexto } from '../../ui/LinkTexto';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import type { ItemAberto } from './useItemAberto';
import { MarcadorDaAgenda, nomeDoTipo, seloDoCompromissoComIcone } from './itemDaAgenda';

const ICONES: Record<Exclude<TipoDaLinha, 'agenda'>, LucideIcon> = {
  quando: Clock, repeticao: Repeat, responsavel: UserRound, local: MapPin, notificacoes: Bell, descricao: AlignLeft, observacao: Lock,
};
/** Título com a bolinha da cor da agenda e o chip do tipo ou da situação ("Agendado", "Realizado", "Falta", "Evento"). */
export function CabecalhoDoItem({ aberto, grande = false }: { aberto: ItemAberto; grande?: boolean }) {
  const { item, compromisso: c } = aberto;
  // O compromisso diz os alunos por extenso (o bloco abrevia).
  const titulo = c ? nomesPorExtenso(c) : item.titulo;
  const selo = c ? seloDoCompromissoComIcone(c) : null;
  return (
    <View style={estilos.cabecalho}>
      <View style={estilos.titulo}>
        <View style={grande ? estilos.pontoGrande : estilos.ponto}><MarcadorDaAgenda cor={item.cor} /></View>
        <Texto variante={grande ? 'titulo' : 'bloco'} nivel={2} style={[estilos.flex, item.cancelado && estilos.riscado]}>{titulo}</Texto>
      </View>
      <View style={estilos.chip}>
        {selo ? <Selo texto={selo.texto} tipo={selo.tipo} Icone={selo.Icone} /> : <Selo texto={nomeDoTipo(item)} />}
      </View>
    </View>
  );
}

/**
 * As linhas do item com ícone, só as que têm texto (`linhasDoItem`): quando, repetição, agenda, responsável, local,
 * notificações e, nos detalhes, a descrição; a observação do compromisso (só com `ALUNO_SENSIVEL_LER`) diz "Só a equipe vê".
 */
export function LinhasDoItem({ aberto, comDescricao }: { aberto: ArgumentoDasLinhas; comDescricao: boolean }) {
  const linhas = linhasDoItem(comDescricao ? aberto.campos : { ...aberto.campos, descricao: null });
  return <View style={estilos.linhas}>{linhas.map((l) => (
    <Linha key={l.tipo} linha={l} cor={aberto.item.cor} longa={comDescricao} falado={l.tipo === 'quando' ? aberto.quandoFalado : null} />
  ))}</View>;
}
type ArgumentoDasLinhas = Pick<ItemAberto, 'campos' | 'item' | 'quandoFalado'>;

/** `falado`: o nome acessível no lugar do texto (o "quando" diz "das 9h às 10h" em vez de "09:00 – 10:00"). */
function Linha({ linha, cor, longa, falado }: { linha: LinhaDoItem; cor: string; longa: boolean; falado: string | null }) {
  const { cores } = useTema();
  const Icone = linha.tipo === 'agenda' ? null : ICONES[linha.tipo];
  const corrido = linha.tipo === 'descricao' || linha.tipo === 'observacao';
  return (
    <View style={estilos.linha}>
      <View style={estilos.icone} aria-hidden importantForAccessibility="no-hide-descendants">
        {Icone ? <Icone size={16} color={cores.textoSuave} strokeWidth={2} /> : <MarcadorDaAgenda cor={cor} />}
      </View>
      <View style={estilos.flex}>
        {falado ? (
          <View accessible accessibilityRole="text" accessibilityLabel={falado}>
            <Texto style={estilos.tabular}>{linha.texto}</Texto>
          </View>
        ) : <Texto numberOfLines={corrido && !longa ? 3 : undefined}>{linha.texto}</Texto>}
        {linha.tipo === 'observacao' ? <Texto variante="pequeno" cor={cores.textoSuave}>Só a equipe vê</Texto> : null}
      </View>
    </View>
  );
}

/** Os alunos do compromisso: até 3 com as iniciais e o nome, depois "+N" (balão). */
export function AlunosDoItem({ aberto }: { aberto: ItemAberto }) {
  const { cores } = useTema();
  const c = aberto.compromisso;
  if (!c?.participantes.length) return null;
  const { visiveis, mais } = alunosAVista(c.participantes);
  return (
    <View style={estilos.linha}>
      <View style={estilos.icone} aria-hidden importantForAccessibility="no-hide-descendants">
        <UserRound size={16} color={cores.textoSuave} strokeWidth={2} />
      </View>
      <View style={[estilos.flex, estilos.alunos]}>
        {visiveis.map((p) => (
          <View key={p.id} style={estilos.aluno}>
            <View aria-hidden importantForAccessibility="no-hide-descendants"><IniciaisDePerfil nome={p.nome} tamanho={28} /></View>
            <Texto numberOfLines={1} style={estilos.flex}>{p.nome ?? 'Aluno'}</Texto>
          </View>
        ))}
        {mais > 0 ? <Texto variante="suave" numerico>{`+${mais} ${mais === 1 ? 'aluno' : 'alunos'}`}</Texto> : null}
      </View>
    </View>
  );
}

/**
 * "Realizado" e "Falta" como escolha única, na base do balão: só com um aluno, depois do início, com `AGENDA_ALTERAR` e com
 * o compromisso de pé. Tocar na escolhida volta para agendado. Em grupo, a presença é por aluno, nos detalhes.
 */
export function PresencaRapida({ aberto, aoAbrirDetalhes }: { aberto: ItemAberto; aoAbrirDetalhes?: () => void }) {
  const c = aberto.compromisso;
  if (!c || c.cancelado || !aberto.podeAlterar || !aberto.comecou) return null;
  if (c.participantes.length > 1) {
    return aoAbrirDetalhes ? <Botao rotulo="Marcar presença por aluno" tipo="secundario" aoTocar={aoAbrirDetalhes} /> : null;
  }
  const p = c.participantes[0];
  if (!p || p.situacao === 'CANCELADO') return null;
  const valor = p.situacao === 'REALIZADO' || p.situacao === 'FALTOU' ? p.situacao : null;
  const ocupado = aberto.enviando !== null;
  return (
    <Escolha<'REALIZADO' | 'FALTOU' | null> rotulo="Presença" valor={valor} limpavel distribuida
      opcoes={[
        { valor: 'REALIZADO', rotulo: 'Realizado', desabilitada: ocupado, motivo: ocupado ? 'Salvando.' : undefined },
        { valor: 'FALTOU', rotulo: 'Falta', desabilitada: ocupado, motivo: ocupado ? 'Salvando.' : undefined },
      ]}
      aoMudar={(v) => aberto.marcar(p, v === 'REALIZADO' ? { situacao: v, rotulo: 'Marcar realizado' }
        : v === 'FALTOU' ? { situacao: v, rotulo: 'Marcar falta' } : { situacao: 'AGENDADO', rotulo: 'Voltar para agendado' })} />
  );
}

/** O erro da última ação ou o aviso do 409, numa região viva. */
export function MensagemDoItem({ aberto }: { aberto: ItemAberto }) {
  if (aberto.mensagemDoErro) return <MensagemErro texto={aberto.mensagemDoErro} erro={aberto.erro} />;
  if (aberto.aviso) return <Texto variante="suave" accessibilityLiveRegion="polite">{aberto.aviso}</Texto>;
  return null;
}

/** Link para a ficha do aluno (com `ALUNO_LER`). */
export function LinkDaFicha({ alunoId, nome }: { alunoId: string; nome?: string | null }) {
  const { pode } = useSessao();
  if (!pode('ALUNO_LER')) return null;
  return <LinkTexto texto={nome ? `Abrir ficha de ${nome}` : 'Abrir ficha'} href={`/treinador/alunos/${alunoId}` as Href} />;
}

/**
 * A confirmação (excluir, cancelar, escopo da série). `emLinha`: dentro do balão ancorado, que é um `Modal` próprio (o
 * `PainelConfirmacao` iria para o portal da raiz, atrás dele). Fora dele, o painel de sempre.
 */
export function ConfirmacaoDoItem({ aberto, emLinha }: { aberto: ItemAberto; emLinha: boolean }) {
  const p = aberto.pergunta;
  if (!p) return null;
  const carregando = aberto.enviando !== null;
  const escopo = p.escopos.length > 1 ? <View style={estilos.escopo}>
    <Escolha rotulo="Aplicar a" valor={aberto.escopo} aoMudar={aberto.setEscopo}
      opcoes={p.escopos.map((e) => ({ valor: e, rotulo: p.rotulosDoEscopo[e] }))} />
    <Texto variante="suave" accessibilityLiveRegion="polite">{p.explicar(aberto.escopo)}</Texto>
  </View> : null;
  const mensagem = p.mensagem(aberto.escopo);
  if (!emLinha) {
    return <PainelConfirmacao visivel titulo={p.titulo} mensagem={mensagem} perigo={p.perigo} rotuloConfirmar={p.rotuloConfirmar} rotuloCancelar="Voltar"
      carregando={carregando} aoConfirmar={aberto.confirmar} aoCancelar={aberto.voltar}>{escopo}</PainelConfirmacao>;
  }
  return (
    <ConfirmacaoEmLinha titulo={p.titulo}>
      <Texto variante="bloco" nivel={3}>{p.titulo}</Texto>
      {mensagem ? <Texto>{mensagem}</Texto> : null}
      {escopo}
      <RodapeDeAcoes empilhar={false}>
        <Botao rotulo="Voltar" tipo="secundario" aoTocar={aberto.voltar} desabilitado={carregando} motivo="Salvando." />
        <Botao rotulo={p.rotuloConfirmar} tipo={p.perigo ? 'perigo' : 'primario'} aoTocar={aberto.confirmar} carregando={carregando}
          desabilitado={carregando} motivo="Salvando." />
      </RodapeDeAcoes>
    </ConfirmacaoEmLinha>
  );
}

/**
 * A caixa da confirmação dentro do balão: ao aparecer recebe o foco (o leitor de tela lê a pergunta e ela entra à vista na
 * rolagem); ao sair, o foco volta a quem a abriu (o ícone da lixeira).
 */
function ConfirmacaoEmLinha({ titulo, children }: { titulo: string; children: ReactNode }) {
  const { cores, bordas } = useTema();
  const caixa = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const quemAbriu = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const no = caixa.current as unknown as HTMLElement | null;
    no?.focus?.();
    no?.scrollIntoView?.({ block: 'nearest' });
    return () => { if (quemAbriu?.isConnected) quemAbriu.focus(); };
  }, []);
  return (
    <View ref={caixa} role="alertdialog" aria-label={titulo} tabIndex={-1}
      style={[estilos.confirmacao, { borderColor: cores.divisor, borderWidth: bordas.bloco, backgroundColor: cores.superficie }]}>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  // O "quando" na fonte da linha, com algarismos tabulares (formato da hora, 01/12: sem Geist Mono).
  tabular: { fontVariant: ['tabular-nums'] },
  cabecalho: { gap: espaco(1) },
  titulo: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  ponto: { width: 16, height: 26, alignItems: 'center', justifyContent: 'center' },
  pontoGrande: { width: 16, height: 36, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', paddingLeft: 16 + espaco(1.5) },
  flex: { flex: 1, minWidth: 0 },
  riscado: { textDecorationLine: 'line-through' },
  linhas: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  icone: { width: 16, height: 22, alignItems: 'center', justifyContent: 'center' },
  alunos: { gap: espaco(1) },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  escopo: { gap: espaco(1) },
  confirmacao: { gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO },
});
