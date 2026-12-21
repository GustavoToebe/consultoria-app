import { X } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { EventoAuditoria } from '../../api/equipeTipos';
import { detalheDoEvento } from '../../dominio/detalheDaAuditoria';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { FOLGA_DO_BOTAO } from '../../ui/folgaDoBotao';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinkTexto } from '../../ui/LinkTexto';
import { Texto } from '../../ui/Texto';
import { ACOES_AUDITORIA } from '../equipe/acoesAuditoria';
import { BolinhaDaCategoria, useCorDaCategoria } from './ListaDeEventos';

/** Largura do detalhe fixo ao lado da tabela, a partir da faixa `larga` (o pedido: ~420 px). */
export const LARGURA_DO_PAINEL_DO_EVENTO = 420;
const TITULO = 'Detalhe do evento';

/**
 * O que a auditoria guarda de um evento, e nada além, em blocos (21/12, `dominio/detalheDaAuditoria`): o quê (a ação, o
 * título do detalhe, com a categoria em texto); quem (nome · perfil), quando (Brasília, com segundos) e a origem; o objeto
 * afetado com o link quando ele ainda existe e há tela para ele; e os campos alterados, só pelo nome. A API não guarda
 * valores de antes e depois, IP nem aparelho além da origem, então não há campo para eles. Bloco sem dado (um login não tem
 * objeto) não aparece: um "Objeto —" só ocupa lugar (28/11). Os blocos se separam pelo espaço (o dobro do de dentro), sem fio.
 */
function ConteudoDoEvento({ evento }: { evento: EventoAuditoria }) {
  const { cores } = useTema();
  const corDe = useCorDaCategoria();
  const d = detalheDoEvento(evento, ACOES_AUDITORIA);
  return (
    <>
      <View style={estilos.acao}>
        <Texto variante="rotulo">O quê</Texto>
        <Texto variante="bloco" nivel={3}>{d.oQue.acao}</Texto>
        {d.oQue.categoria ? (
          <View style={estilos.categoria}>
            <BolinhaDaCategoria cor={corDe(evento.acao)} />
            <Texto variante="suave">{d.oQue.categoria}</Texto>
          </View>
        ) : null}
      </View>
      <View style={estilos.bloco}>
        <CampoLeitura rotulo="Quem" valor={d.quem} />
        <CampoLeitura rotulo="Quando" valor={d.quando} numerico />
        {d.origem ? <CampoLeitura rotulo="Origem" valor={d.origem} /> : null}
      </View>
      {d.objeto ? (
        <View style={estilos.bloco}>
          <CampoLeitura rotulo="Objeto" valor={d.objeto.texto} />
          {d.objeto.rota && d.objeto.rotuloDoLink ? <LinkTexto href={d.objeto.rota} texto={d.objeto.rotuloDoLink} /> : null}
        </View>
      ) : null}
      {d.camposAlterados.length ? (
        <View style={estilos.bloco}>
          <CampoLeitura rotulo="Campos alterados" valor={d.camposAlterados.join(', ')} />
          <Texto variante="pequeno" cor={cores.textoSuave}>Só o nome de cada campo: os valores não ficam guardados.</Texto>
        </View>
      ) : null}
    </>
  );
}

/**
 * `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo do `DetalhesDoItem` da Agenda): o
 * painel acompanha a rolagem da página com a altura da área visível (`height`, não `maxHeight`: sem evento o texto fica no
 * meio e não sobra vazio embaixo dele); o corpo rola sozinho quando o detalhe não cabe.
 */
// A altura desconta a folga do botão de voltar ao topo (`FOLGA_DO_BOTAO`, embaixo da rolagem): no fim da página o `sticky`
// não passa do fim da linha, e um painel da altura da janela subia 36 px e cortava o título e o "Fechar".
const grudado = (alturaDaJanela: number) =>
  (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), height: alturaDaJanela - espaco(2) - FOLGA_DO_BOTAO } : {}) as unknown as ViewStyle;

/**
 * O detalhe num painel fixo à direita da tabela (a partir da faixa `larga`, 27/11), no molde do antigo painel da cobrança: região
 * com o título como nome (não é diálogo: a tabela continua usável ao lado), corpo que rola sozinho. Sem evento escolhido,
 * diz o que fazer. Ao escolher um evento (ou outro, que remonta o conteúdo) o foco vai ao título; "Fechar" e o Esc
 * devolvem o foco à linha que abriu.
 */
export function PainelDoEvento({ evento, aoFechar }: { evento: EventoAuditoria | null; aoFechar: () => void }) {
  const { cores, bordas } = useTema();
  const { height } = useWindowDimensions();
  return (
    <View role="region" aria-label={TITULO}
      style={[estilos.painel, grudado(height), { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
      {evento ? <CorpoDoPainel key={evento.id} evento={evento} aoFechar={aoFechar} /> : (
        <View style={estilos.vazio}><Texto variante="suave" style={estilos.centro}>Escolha um evento para ver o detalhe.</Texto></View>
      )}
    </View>
  );
}

function CorpoDoPainel({ evento, aoFechar }: { evento: EventoAuditoria; aoFechar: () => void }) {
  const { cores } = useTema();
  const tituloRef = useRef<View>(null);
  // Quem tinha o foco ao abrir (a linha), lido no primeiro render, antes de o foco vir para cá.
  const [quemAbriu] = useState(() => (Platform.OS === 'web' ? (document.activeElement as HTMLElement | null) : null));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (tituloRef.current as unknown as HTMLElement | null)?.focus?.();
  }, []);
  const fechar = () => {
    aoFechar();
    if (quemAbriu?.isConnected) requestAnimationFrame(() => quemAbriu.focus());
  };
  const teclado = Platform.OS === 'web' ? {
    onKeyDown: (e: { key: string }) => { if (e.key === 'Escape') fechar(); },
  } : {};
  return (
    <View style={estilos.corpoDoPainel} {...teclado}>
      <View style={[estilos.topo, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <View ref={tituloRef} style={estilos.titulo} {...(Platform.OS === 'web' ? { tabIndex: -1 } : {})}>
          <Texto variante="bloco" nivel={2}>{TITULO}</Texto>
        </View>
        <IconeBotao Icone={X} rotulo="Fechar" aoTocar={fechar} moldura />
      </View>
      <ScrollView style={estilos.rolagem} contentContainerStyle={estilos.conteudo}><ConteudoDoEvento evento={evento} /></ScrollView>
    </View>
  );
}

/** Abaixo da faixa `larga` (ou com "Detalhes abrem: No centro"), o mesmo conteúdo numa `Folha` de detalhe. */
export function FolhaDoEvento({ evento, aoFechar }: { evento: EventoAuditoria | null; aoFechar: () => void }): ReactNode {
  return (
    <Folha visivel={!!evento} detalhe titulo={TITULO} aoFechar={aoFechar}>
      {evento ? <View style={estilos.conteudoDaFolha}><ConteudoDoEvento evento={evento} /></View> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  painel: { width: LARGURA_DO_PAINEL_DO_EVENTO, flexShrink: 0, alignSelf: 'flex-start', borderRadius: RAIO, overflow: 'hidden' },
  corpoDoPainel: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  topo: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1),
    paddingLeft: espaco(2), paddingRight: espaco(1.5), paddingVertical: espaco(1), borderBottomWidth: LINHA_DA_FAIXA,
  },
  titulo: { flex: 1 },
  rolagem: { flexShrink: 1 },
  // Entre blocos, o dobro do vão de dentro deles (o que agrupa é o espaço, não um fio).
  conteudo: { padding: espaco(2), gap: espaco(3) },
  conteudoDaFolha: { gap: espaco(3) },
  bloco: { gap: espaco(1.5) },
  vazio: { flexGrow: 1, padding: espaco(3), minHeight: 160, alignItems: 'center', justifyContent: 'center' },
  centro: { textAlign: 'center' },
  acao: { gap: espaco(0.5) },
  categoria: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
