import { ArrowDown, Check, CheckCheck, CircleAlert, Clock, type LucideIcon, Smartphone, TriangleAlert } from 'lucide-react-native';
import { type Ref, useImperativeHandle, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import type { MensagemDaConversa } from '../../api/tipos';
import { horaEmBrasilia } from '../../dominio/agendaPresencial';
import { TAMANHO_DO_BALAO } from '../../dominio/balaoDoAgente';
import { plural } from '../../dominio/formatos';
import { autorDaMensagem, ehTexto, type LinhaDaConversa, motivoDoEnvio, nomeDoTipo, SITUACOES } from '../../dominio/mensagens';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

export interface RolagemDasMensagens {
  irAoFim: () => void;
}

interface Props {
  ref: Ref<RolagemDasMensagens>;
  /** Reserva à direita o lugar do balão do assistente, que senão cobriria a última mensagem enviada. */
  comBalao: boolean;
  linhas: LinhaDaConversa[];
  haAntigas: boolean;
  antigas: 'parada' | 'buscando' | 'falhou';
  aoCarregarAntigas: () => void;
  novas: number;
  /** Avisa se o fim da conversa está à vista. */
  aoRolar: (noFim: boolean) => void;
  /** Só com a permissão de responder e a resposta livre: sem isso o servidor recusaria. */
  podeReenviar: boolean;
  aoTentarDeNovo: (m: MensagemDaConversa, noAparelho: boolean) => void;
}

const web = Platform.OS === 'web';
/** Perto do fim já conta como fim (o último balão está à vista). */
const FOLGA_DO_FIM = 48;

/**
 * As mensagens, da mais antiga para a mais nova, presas ao fim: abrir mostra a última e carregar as anteriores não tira a
 * leitura do lugar. Na web a rolagem é uma coluna invertida (o zero dela é o fim), e o navegador faz as duas coisas sozinho; no
 * celular, o `maintainVisibleContentPosition` e o ir ao fim quando chega algo com o fim à vista.
 * shortcut: sem virtualização (50 por página, sob demanda); se uma conversa com milhares abertas pesar, trocar por FlatList invertida.
 */
export function Mensagens({ ref, comBalao, linhas, haAntigas, antigas, aoCarregarAntigas, novas, aoRolar, podeReenviar, aoTentarDeNovo }: Props) {
  const { cores } = useTema();
  const rolagem = useRef<ScrollView>(null);
  const noFim = useRef(true);
  const irAoFim = () => {
    noFim.current = true;
    aoRolar(true);
    if (web) rolagem.current?.scrollTo({ y: 0, animated: false });
    else rolagem.current?.scrollToEnd({ animated: false });
  };
  useImperativeHandle(ref, () => ({ irAoFim }));
  return (
    <View style={estilos.area}>
      <ScrollView ref={rolagem} testID="mensagens-da-conversa" style={web ? NA_WEB : estilos.rolagem} contentContainerStyle={[estilos.conteudo, comBalao && estilos.comBalao]} keyboardShouldPersistTaps="handled"
        maintainVisibleContentPosition={web ? undefined : { minIndexForVisible: 1 }} scrollEventThrottle={100}
        onContentSizeChange={web ? undefined : () => { if (noFim.current) rolagem.current?.scrollToEnd({ animated: false }); }}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          noFim.current = (web ? Math.abs(contentOffset.y) : contentSize.height - contentOffset.y - layoutMeasurement.height) <= FOLGA_DO_FIM;
          aoRolar(noFim.current);
        }}>
        {haAntigas ? (
          <View style={estilos.antigas}>
            {antigas === 'falhou' ? <Texto variante="pequeno" cor={cores.perigo} role="alert">Não deu para carregar as mensagens anteriores.</Texto> : null}
            <Botao rotulo={antigas === 'falhou' ? 'Tentar de novo' : 'Ver mensagens anteriores'} tipo="secundario" tamanho="pequeno" cheio={false} carregando={antigas === 'buscando'} aoTocar={aoCarregarAntigas} />
          </View>
        ) : null}
        {linhas.map((l) => (l.tipo === 'dia'
          ? <Texto key={l.chave} variante="pequeno" style={[estilos.dia, { backgroundColor: cores.superficie2 }]}>{l.rotulo}</Texto>
          : <Balao key={l.chave} linha={l} podeReenviar={podeReenviar} aoTentarDeNovo={aoTentarDeNovo} />))}
      </ScrollView>
      {novas > 0 ? (
        <Pressable accessibilityRole="button" onPress={irAoFim}
          style={(estado) => [estilos.novas, { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderColor: cores.bordaCampo }]}>
          <ArrowDown size={16} color={cores.texto} />
          <Texto style={estilos.textoDasNovas}>{plural(novas, 'mensagem nova', 'mensagens novas')}</Texto>
        </Pressable>
      ) : null}
    </View>
  );
}

const ICONES: Partial<Record<MensagemDaConversa['situacao'], LucideIcon>> = {
  ENVIANDO: Clock, ENVIADA: Check, ENTREGUE: CheckCheck, LIDA: CheckCheck, NAO_ENVIADA: CircleAlert, CONFERIR: TriangleAlert,
};

function Balao({ linha, podeReenviar, aoTentarDeNovo }: { linha: Extract<LinhaDaConversa, { tipo: 'mensagem' }>; podeReenviar: boolean; aoTentarDeNovo: Props['aoTentarDeNovo'] }) {
  const { cores } = useTema();
  const { usuario } = useSessao();
  const { mensagem: m, reacoes, citada, noAparelho } = linha;
  const nossa = m.origem !== 'CONTATO';
  const hora = horaEmBrasilia(m.enviadaEm);
  const autor = autorDaMensagem(m, usuario?.id);
  const motivo = motivoDoEnvio(m);
  const Icone = nossa ? ICONES[m.situacao] : undefined;
  const cor = m.situacao === 'NAO_ENVIADA' ? cores.perigo : m.situacao === 'CONFERIR' ? cores.atencao : cores.textoSuave;
  // Entregue e lida têm o mesmo desenho: a palavra diz qual é (a cor sozinha não diria).
  const situacao = m.situacao === 'ENTREGUE' || m.situacao === 'ENVIADA' ? null : SITUACOES[m.situacao];
  return (
    <View role="group" aria-label={`${nossa ? 'Mensagem enviada' : 'Mensagem recebida'} às ${hora}`} style={[estilos.balao, nossa && estilos.nossa]}>
      <View style={[estilos.caixa, { backgroundColor: nossa ? cores.superficie3 : cores.superficie2 }]}>
        {citada ? (
          <View style={[estilos.citada, { borderLeftColor: cores.bordaCampo }]}><Texto variante="pequeno" numberOfLines={2}>{citada}</Texto></View>
        ) : null}
        <Conteudo mensagem={m} />
        <View style={estilos.meta}>
          <Texto variante="pequeno">{[autor, hora, m.editadaEm && !m.apagadaEm ? 'editada' : null].filter(Boolean).join(' · ')}</Texto>
          {Icone ? <Icone size={14} color={cor} strokeWidth={2.25} aria-label={situacao ? undefined : SITUACOES[m.situacao]} aria-hidden={situacao ? true : undefined} /> : null}
          {nossa && situacao ? <Texto variante="pequeno" cor={cor}>{situacao}</Texto> : null}
        </View>
      </View>
      {reacoes.length ? (
        <View role="img" aria-label={`Reação: ${reacoes.join(' ')}`} style={[estilos.reacoes, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}><Texto aria-hidden>{reacoes.join(' ')}</Texto></View>
      ) : null}
      {motivo ? (
        <View style={[estilos.falha, nossa && estilos.nossa]}>
          <Texto variante="pequeno" cor={cores.texto} style={estilos.textoDaFalha}>{motivo}</Texto>
          {podeReenviar ? <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" cheio={false} style={estilos.repetir} aoTocar={() => aoTentarDeNovo(m, noAparelho)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Texto puro, sempre. O que o app ainda não mostra diz o que é e onde ver. */
function Conteudo({ mensagem: m }: { mensagem: MensagemDaConversa }) {
  const { cores } = useTema();
  if (m.apagadaEm) return <Texto variante="suave">Mensagem apagada</Texto>;
  if (ehTexto(m)) return <Texto selectable>{m.texto}</Texto>;
  if (m.tipo === 'REACAO') return <Texto>Reagiu com {m.texto}</Texto>;
  return (
    <>
      <View style={estilos.tipo}>
        <Smartphone size={18} color={cores.textoSuave} aria-hidden />
        <View style={estilos.textosDoTipo}>
          <Texto style={estilos.nomeDoTipo}>{nomeDoTipo(m.tipo)}</Texto>
          <Texto variante="pequeno">Veja no celular</Texto>
        </View>
      </View>
      {m.texto ? <Texto selectable>{m.texto}</Texto> : null}
    </>
  );
}

const NA_WEB = { flex: 1, flexDirection: 'column-reverse' } as ViewStyle;

const estilos = StyleSheet.create({
  area: { flex: 1, minHeight: 0 },
  rolagem: { flex: 1 },
  conteudo: { padding: espaco(2), gap: espaco(1) },
  comBalao: { paddingRight: TAMANHO_DO_BALAO + espaco(3) },
  antigas: { alignItems: 'center', gap: espaco(1), paddingBottom: espaco(1) },
  dia: { alignSelf: 'center', borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5), paddingVertical: 2, marginVertical: espaco(1), overflow: 'hidden' },
  balao: { alignSelf: 'flex-start', alignItems: 'flex-start', maxWidth: '82%' },
  nossa: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  // 640: por volta de 80 letras por linha, o limite da leitura confortável no monitor largo.
  caixa: { maxWidth: 640, minWidth: 0, borderRadius: RAIO, paddingHorizontal: espaco(1.75), paddingVertical: espaco(1), gap: espaco(0.5) },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 6 },
  citada: { borderLeftWidth: 3, paddingLeft: espaco(1) },
  reacoes: { borderWidth: 1, borderRadius: 14, paddingHorizontal: espaco(0.75), marginTop: -6, marginHorizontal: espaco(1) },
  falha: { alignItems: 'flex-start', gap: espaco(0.5), paddingTop: espaco(0.5), maxWidth: 640 },
  repetir: { alignSelf: 'flex-end' },
  textoDaFalha: { flexShrink: 1 },
  tipo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  textosDoTipo: { flexShrink: 1 },
  nomeDoTipo: { fontFamily: fontes.medio },
  novas: {
    position: 'absolute', bottom: espaco(1.5), alignSelf: 'center', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75),
    paddingHorizontal: espaco(2), borderRadius: ALVO_TOQUE / 2, borderWidth: 1,
  },
  textoDasNovas: { fontFamily: fontes.semi, fontSize: 14 },
});
