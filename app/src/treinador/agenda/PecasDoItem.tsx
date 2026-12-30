import { router, type Href } from 'expo-router';
import { AlignLeft, Bell, Cake, Check, Clock, ExternalLink, Lock, MapPin, Repeat, UserCheck, UserCog, UsersRound, Video, type LucideIcon } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { abrirEmNovaJanela } from '../../desktop/gerenciadorDeJanelas';
import { alunosAVista, fundoDoBloco, linhasDoItem, type LinhaDoItem, type TipoDaLinha } from '../../dominio/agendaItem';
import { nomeDoCompromisso, nomesPorExtenso } from '../../dominio/agendaPresencial';
import { caminhoAtualizacaoTreinador } from '../../dominio/atualizacao';
import { centavosParaTela } from '../../dominio/formatos';
import type { RetornoPendente } from '../../api/inscricoesTipos';
import type { AtualizacaoDaLista } from '../../api/tipos';
import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { LinkTexto } from '../../ui/LinkTexto';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { AbrirNoGoogle, IconeDoGoogle } from '../googleAgenda/PecasDoGoogle';
import type { ItemAberto } from './useItemAberto';
import { iconeDoTipo, MarcadorDaAgenda, nomeDoTipo, seloDaAtualizacaoNaAgenda, seloDoCompromissoComIcone, seloDoItem, useCorDaAgenda } from './itemDaAgenda';
import { TABULAR } from './NumeroDoDia';

const ICONES: Record<Exclude<TipoDaLinha, 'agenda'>, LucideIcon> = {
  quando: Clock, repeticao: Repeat, responsavel: UserCog, confirmacao: UserCheck, local: MapPin, notificacoes: Bell, descricao: AlignLeft, observacao: Lock,
};
/** O rótulo pequeno das linhas cujo ícone sozinho não diz o que é ("Responsável · Ana"); data, agenda e textos corridos vão sem. */
const ROTULOS: Partial<Record<TipoDaLinha, string>> = { responsavel: 'Responsável', local: 'Local', notificacoes: 'Lembrete' };

/**
 * O cabeçalho do item, o mesmo para compromisso, evento e aniversário: o título (com `acoes` na mesma linha, como no balão
 * do PC) e embaixo o chip, alinhado ao título: a situação do compromisso, o tipo do evento ou o "Aniversário" com o bolo
 * na cor da categoria. A cor da agenda aparece uma vez só (na linha da agenda; no aniversário, no chip), nunca no título.
 * No balão (`noBalao`) o compromisso com um aluno põe o aluno no título, com as iniciais, e em grupo diz "N alunos" (a lista
 * dos nomes vem logo abaixo).
 */
export function CabecalhoDoItem({ aberto, grande = false, acoes, noBalao = false }: { aberto: ItemAberto; grande?: boolean; acoes?: ReactNode; noBalao?: boolean }) {
  const { item, compromisso: c } = aberto;
  const { cores } = useTema();
  const corDe = useCorDaAgenda();
  const unico = noBalao && c?.participantes.length === 1 ? c.participantes[0] : null;
  // O compromisso diz os alunos por extenso (o bloco abrevia).
  const titulo = c ? (noBalao && c.participantes.length > 1 ? `${c.participantes.length} alunos` : nomesPorExtenso(c)) : aberto.retorno?.inscricaoNome ?? item.titulo;
  const selo = c ? seloDoCompromissoComIcone(c) : null;
  const daAtualizacao = item.origem === 'ATUALIZACAO' && item.fonte.origem === 'ATUALIZACAO' ? seloDaAtualizacaoNaAgenda(item.fonte.atualizacao, aberto.hoje) : null;
  const doRetorno = aberto.retorno && item.origem === 'RETORNO_INTERESSADO' ? seloDoItem(item, aberto.hoje) : null;
  const faixa = corDe(item.cor);
  const chip = selo ? <Selo texto={selo.texto} tipo={selo.tipo} Icone={selo.Icone} pilula />
    : item.origem === 'ANIVERSARIO'
      ? <Selo texto={nomeDoTipo(item)} Icone={Cake} corDoIcone={faixa} categoria={{ cor: cores.texto, fundo: fundoDoBloco(faixa, cores.superficie, true) }} />
      : <Selo texto={nomeDoTipo(item)} Icone={iconeDoTipo(item)} pilula />;
  // Ao lado: o tipo do compromisso (o "Outro" não diz nada) e o prazo da atualização ou do retorno, quando diz algo além do dia.
  const aoLado = c && c.tipo !== 'OUTRO' ? <Selo texto={nomeDoCompromisso(c)} pilula />
    : daAtualizacao ? <Selo texto={daAtualizacao.curto} tipo={daAtualizacao.tipo} Icone={daAtualizacao.Icone} pilula />
      : doRetorno ? <Selo texto={doRetorno.texto} tipo={doRetorno.tipo} Icone={doRetorno.Icone} pilula />
      : item.origem !== 'ANIVERSARIO' && item.fonte.origem === 'EXTRA' && item.fonte.extra.valorCentavos != null ? <Selo texto={centavosParaTela(item.fonte.extra.valorCentavos)} pilula /> : null;
  return (
    <View style={estilos.cabecalho}>
      <View style={estilos.titulo}>
        {unico ? <View aria-hidden importantForAccessibility="no-hide-descendants"><IniciaisDePerfil nome={unico.nome} tamanho={grande ? 40 : 36} /></View> : null}
        <Texto variante={grande ? 'titulo' : 'bloco'} nivel={2} style={[estilos.flex, item.cancelado && estilos.riscado]}>{titulo}</Texto>
        {acoes ? <View style={estilos.acoesDoTopo}>{acoes}</View> : null}
      </View>
      <View style={[estilos.chip, unico && { paddingLeft: (grande ? 40 : 36) + espaco(1.5) }]}>{chip}{aoLado}</View>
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
  ))}{aberto.item.origem === 'GOOGLE' ? <LinhaDoGoogle texto="Só leitura: para mudar, edite no Google. Só você vê aqui." />
    : aberto.item.origem !== 'ANIVERSARIO' && aberto.item.google === 'SO_LA' ? <LinhaDoGoogle texto="Vem do Google Agenda. Edite no Google."><AbrirNoGoogle /></LinhaDoGoogle>
      : aberto.item.origem !== 'ANIVERSARIO' && aberto.item.google ? <LinhaDoGoogle texto="Está no Google Agenda" /> : null}</View>;
}
type ArgumentoDasLinhas = Pick<ItemAberto, 'campos' | 'item' | 'quandoFalado'>;

/** O item está na agenda "Overtraining" do Google, só se edita lá (no lugar do lápis e da lixeira) ou vem de outra agenda da pessoa. */
function LinhaDoGoogle({ texto, children }: { texto: string; children?: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={estilos.linha}>
      <View style={estilos.icone} aria-hidden importantForAccessibility="no-hide-descendants"><IconeDoGoogle color={cores.textoSuave} /></View>
      <View style={[estilos.flex, estilos.doGoogle]}>
        <Texto>{texto}</Texto>
        {children}
      </View>
    </View>
  );
}

/** `falado`: o nome acessível no lugar do texto (o "quando" diz "das 9h às 10h" em vez de "09:00 – 10:00"). */
function Linha({ linha, cor, longa, falado }: { linha: LinhaDoItem; cor: string; longa: boolean; falado: string | null }) {
  const { cores } = useTema();
  const Icone = linha.tipo === 'agenda' ? null : ICONES[linha.tipo];
  const corrido = linha.tipo === 'descricao' || linha.tipo === 'observacao';
  const rotulo = ROTULOS[linha.tipo];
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
        ) : rotulo ? <Texto><Texto cor={cores.textoSuave}>{`${rotulo} · `}</Texto><Texto>{linha.texto}</Texto></Texto>
          : <Texto numberOfLines={corrido && !longa ? 3 : undefined}>{linha.texto}</Texto>}
        {linha.tipo === 'observacao' ? <Texto variante="pequeno" cor={cores.textoSuave}>Só a equipe vê</Texto> : null}
      </View>
    </View>
  );
}

/** Os alunos de um compromisso em grupo: até 3 com as iniciais e o nome, depois "+N" (balão). Com um aluno só, ele é o título. */
export function AlunosDoItem({ aberto }: { aberto: ItemAberto }) {
  const { cores } = useTema();
  const c = aberto.compromisso;
  if (!c || c.participantes.length < 2) return null;
  const { visiveis, mais } = alunosAVista(c.participantes);
  return (
    <View style={estilos.linha}>
      <View style={estilos.icone} aria-hidden importantForAccessibility="no-hide-descendants">
        <UsersRound size={16} color={cores.textoSuave} strokeWidth={2} />
      </View>
      <View style={[estilos.flex, estilos.alunos]}>
        {visiveis.map((p) => (
          <View key={p.id} style={estilos.aluno}>
            <View aria-hidden importantForAccessibility="no-hide-descendants"><IniciaisDePerfil nome={p.nome} tamanho={28} /></View>
            <Texto numberOfLines={1} style={estilos.flex}>{p.nome ?? 'Aluno'}</Texto>
          </View>
        ))}
        {mais > 0 ? <Texto variante="suave" style={TABULAR}>{`+${mais} ${mais === 1 ? 'aluno' : 'alunos'}`}</Texto> : null}
      </View>
    </View>
  );
}

/** O erro da última ação ou o aviso do 409, numa região viva. */
export function MensagemDoItem({ aberto }: { aberto: ItemAberto }) {
  if (aberto.mensagemDoErro) return <MensagemErro texto={aberto.mensagemDoErro} erro={aberto.erro} />;
  if (aberto.aviso) return <Texto variante="suave" accessibilityLiveRegion="polite">{aberto.aviso}</Texto>;
  return null;
}

/** "Entrar" na chamada do compromisso online: abre fora do app, sem token nem cookie (o link nunca vai a log). */
export function BotaoDeEntrar({ link }: { link: string }) {
  const { avisar } = useAviso();
  return <Botao rotulo="Entrar" rotuloAcessivel="Entrar na chamada" Icone={Video} style={estilos.aoLado}
    aoTocar={() => void abrirLinkExterno(link).then((ok) => { if (!ok) avisar('Não foi possível abrir o link.', 'perigo'); })} />;
}

/** Link para a ficha do aluno (com `ALUNO_LER`). */
export function LinkDaFicha({ alunoId, nome }: { alunoId: string; nome?: string | null }) {
  const { pode } = useSessao();
  if (!pode('ALUNO_LER')) return null;
  const link = <LinkTexto texto={nome ? `Abrir ficha de ${nome}` : 'Abrir ficha'} href={`/treinador/alunos/${alunoId}` as Href} />;
  if (!ehDesktop()) return link;
  return (
    <View style={estilos.linkDaFichaDesktop}>
      {link}
      <Botao
        rotulo="Abrir em nova janela"
        tipo="fantasma"
        Icone={ExternalLink}
        aoTocar={() => void abrirEmNovaJanela({ rota: `/treinador/alunos/${alunoId}`, titulo: 'ficha', tipo: 'auxiliar', recursoId: alunoId })}
      />
    </View>
  );
}

/** "Abrir ficha" como botão secundário (balão do aluno e do aniversário); navega como o `LinkTexto`, com a guarda de saída. */
export function BotaoDaFicha({ alunoId }: { alunoId: string }) {
  const { pode } = useSessao();
  const { confirmar, pendente } = useSaidaGuardada();
  if (!pode('ALUNO_LER')) return null;
  const href = `/treinador/alunos/${alunoId}` as Href;
  return <Botao rotulo="Abrir ficha" tipo="secundario" style={estilos.aoLado}
    aoTocar={() => { if (pendente()) confirmar(() => router.navigate(href)); else router.navigate(href); }} />;
}

/** A tela da atualização, com a fila das próximas (`aoSair`: o balão fecha antes). */
export function BotaoDaAtualizacao({ atualizacao, meus, aoSair }: { atualizacao: AtualizacaoDaLista; meus: boolean; aoSair: (ir: () => void) => void }) {
  return <Botao rotulo="Abrir atualização" style={estilos.aoLado}
    aoTocar={() => aoSair(() => router.push(caminhoAtualizacaoTreinador(atualizacao, { situacao: 'PROXIMAS', meus }) as Href))} />;
}

/** As ações do retorno de interessado: concluir aqui mesmo ou abrir a inscrição (`aoSair`: o balão fecha antes). */
export function AcoesDoRetorno({ aberto, retorno, aoSair }: { aberto: ItemAberto; retorno: RetornoPendente; aoSair: (ir: () => void) => void }) {
  const { avisar } = useAviso();
  const { concluir } = aberto;
  const enviando = aberto.enviando !== null;
  return <>
    {concluir ? <Botao rotulo="Concluir retorno" Icone={Check} style={estilos.cheio} carregando={enviando} desabilitado={enviando} motivo="Concluindo."
      aoTocar={() => void concluir(() => avisar(`Retorno de ${retorno.inscricaoNome} concluído.`, 'sucesso'))} /> : null}
    <Botao rotulo="Abrir em Interessados" tipo={concluir ? 'secundario' : 'primario'} style={estilos.cheio}
      aoTocar={() => aoSair(() => router.push(`/treinador/interessados?abrir=${encodeURIComponent(retorno.inscricaoId)}` as Href))} />
  </>;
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
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  // Os ícones do topo têm alvo de 44 e o desenho de 20: o recuo negativo põe o último na margem do conteúdo.
  acoesDoTopo: { flexDirection: 'row', alignItems: 'center', marginRight: -espaco(1) },
  chip: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  aoLado: { alignSelf: 'flex-start' },
  /** Em duas linhas os dois botões do retorno terminam alinhados. */
  cheio: { flexGrow: 1 },
  flex: { flex: 1, minWidth: 0 },
  riscado: { textDecorationLine: 'line-through' },
  linhas: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  doGoogle: { alignItems: 'flex-start', gap: espaco(1) },
  icone: { width: 16, height: 22, alignItems: 'center', justifyContent: 'center' },
  alunos: { gap: espaco(1) },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  escopo: { gap: espaco(1) },
  linkDaFichaDesktop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  confirmacao: { gap: espaco(1.5), padding: espaco(2), borderRadius: RAIO },
});
