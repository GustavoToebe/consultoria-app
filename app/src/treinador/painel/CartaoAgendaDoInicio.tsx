import { router, type Href } from 'expo-router';
import { Plus, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import type { AgendaDoPainel } from '../../dominio/agendaCalendario';
import {
  type AgendaDoInicio, type DiaDaAgendaDoInicio, FRASE_HOJE_VAZIO, fraseDaAgendaVazia, type ItemDaAgendaDoInicio, textoDoFimDaAgenda,
} from '../../dominio/agendaDoInicio';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, misturar, RAIO_CONTROLE } from '../../tema/tokens';
import { BlocoDaAgenda, type ItemDaAgenda, itemDeAniversario } from '../agenda/itemDaAgenda';
import { PainelDeAgendas } from '../agenda/PainelDeAgendas';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

export const ROTULO_DE_CRIAR = 'Marcar na agenda';

/**
 * Corpo do bloco "Agenda" do Início, no jeito do widget de agenda do celular (`docs/planos/agenda-mes-03-12.md`): de hoje ao fim
 * do mês (nos 7 últimos dias, também o mês seguinte), com o mês como cabeçalho, o dia à esquerda ("dom." e o número; hoje num
 * círculo na cor de ação) e cada item no bloco unificado da agenda (`BlocoDaAgenda`: fundo tonal na cor da agenda, horário e
 * selo da situação). Hoje sempre aparece ("Nada agendado"); os outros dias, só com algo. A lista rola dentro do cartão (altura
 * máxima); o aviso fica acima e "Ver agenda completa" abaixo, sempre à vista (no vazio, só quando não há "Marcar na agenda").
 * Falha total: alerta com "Tentar de novo"; falha de uma fonte: o que veio e um aviso discreto.
 */
export function CartaoAgendaDoInicio({ situacao, agenda, aviso, escondidas, podeCriar, enderecoCompleto, hoje, aoCriar, aoAbrirItem, aoTentarDeNovo }: {
  hoje: string;
  situacao: 'carregando' | 'falhou' | 'pronta';
  agenda: AgendaDoInicio;
  aviso: string | null;
  /** Agendas escondidas pelo filtro: o vazio diz que pode ser o filtro. */
  escondidas: number;
  /** `AGENDA_ALTERAR`: o "+" do vazio. */
  podeCriar: boolean;
  enderecoCompleto: string;
  aoCriar: () => void;
  aoAbrirItem: (item: ItemDaAgenda, origem: HTMLElement | null) => void;
  aoTentarDeNovo: () => void;
}) {
  const { cores } = useTema();
  if (situacao === 'carregando') return null;
  if (situacao === 'falhou') {
    return (
      <Alerta tom="perigo" texto="A agenda não carregou.">
        <Botao rotulo="Tentar de novo" rotuloAcessivel="Tentar carregar a agenda de novo" tipo="secundario" Icone={RefreshCw} aoTocar={aoTentarDeNovo} />
      </Alerta>
    );
  }
  const fim = textoDoFimDaAgenda(agenda.ate);
  return (
    <View style={estilos.corpo}>
      {aviso ? (
        <View style={estilos.aviso} accessibilityRole="summary" aria-live="polite">
          <TriangleAlert size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden />
          <Texto variante="pequeno" style={estilos.textoDoAviso}>{aviso}</Texto>
          <Botao rotulo="Tentar de novo" tipo="fantasma" tamanho="pequeno" aoTocar={aoTentarDeNovo} />
        </View>
      ) : null}
      {/* Só a lista rola: o resto da página não cresce com ela. Na web a região entra no Tab (rolar pelo teclado).
          shortcut: sem virtualização (um mês dá dezenas de itens, 150 no teste); trocar por FlatList se a equipe passar de uns 300 por mês. */}
      <ScrollView style={[estilos.rolagem, ROLAGEM_DA_WEB]} contentContainerStyle={estilos.meses} nestedScrollEnabled
        role="region" aria-label={`Agenda de hoje a ${fim}`} focusable={Platform.OS === 'web'}>
        {agenda.meses.map((mes) => (
          <View key={mes.chave} style={estilos.mes}>
            <Texto variante="rotulo" nivel={3}>{mes.titulo}</Texto>
            <View role="list" style={estilos.dias}>
              {mes.dias.map((dia) => <LinhaDoDia key={dia.data} dia={dia} hoje={hoje} aoAbrirItem={aoAbrirItem} />)}
            </View>
          </View>
        ))}
      </ScrollView>
      {agenda.vazia ? (
        <View style={estilos.vazio}>
          <Texto variante="suave">{fraseDaAgendaVazia(agenda.ate)}</Texto>
          {escondidas ? <Texto variante="pequeno">{escondidas === 1 ? 'Uma agenda está escondida pelo filtro.' : `${escondidas} agendas estão escondidas pelo filtro.`}</Texto> : null}
          {podeCriar ? <Botao rotulo={ROTULO_DE_CRIAR} tipo="acao" Icone={Plus} aoTocar={aoCriar} style={estilos.botaoDoVazio} /> : null}
        </View>
      ) : null}
      {/* Sempre com itens; no vazio só sem o "Marcar na agenda" (uma ação por vez, mas nunca nenhuma). */}
      {!agenda.vazia || !podeCriar ? (
        <Botao rotulo="Ver agenda completa" tipo="fantasma" aoTocar={() => router.push(enderecoCompleto as Href)} style={estilos.verTudo}
          rotuloAcessivel={agenda.total ? `Ver agenda completa: ${agenda.total} ${agenda.total === 1 ? 'item' : 'itens'} até ${fim}` : undefined} />
      ) : null}
    </View>
  );
}

function LinhaDoDia({ dia, hoje, aoAbrirItem }: { dia: DiaDaAgendaDoInicio; hoje: string; aoAbrirItem: (item: ItemDaAgenda, origem: HTMLElement | null) => void }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={estilos.dia}>
      {/* O dia visível é curto ("dom. 6") e fica fora do leitor de tela: a lista do dia se chama "domingo, 6 de dezembro". */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.colunaDoDia}>
        <Texto variante="pequeno" style={estilos.centro}>{dia.curto}</Texto>
        <View style={[estilos.numero, dia.hoje && { backgroundColor: cores.acao }]}>
          <Texto variante="bloco" numerico cor={dia.hoje ? cores.sobreAcao : cores.texto}>{dia.numero}</Texto>
        </View>
      </View>
      {dia.itens.length ? (
        <View role="list" aria-label={dia.rotulo} style={estilos.itens}>
          {dia.itens.map((item) => (
            <View key={item.chave} role="listitem">
              {/* O bloco mostra o título do Início ("3 alunos"); o balão e o editor recebem o item original. */}
              <BlocoDaAgenda item={paraOBloco(item, hoje)} hoje={hoje} atualizacaoEhLink aoAbrir={(_i, origem) => aoAbrirItem(original(item, hoje), origem ?? null)} />
            </View>
          ))}
        </View>
      ) : (
        // Só hoje fica vazio (D2): a frase na altura de um item, com o dia por extenso para o leitor de tela.
        <View style={[estilos.itens, estilos.diaVazio]}>
          <Texto variante="suave" accessibilityLabel={`${dia.rotulo}: ${FRASE_HOJE_VAZIO}`}>{FRASE_HOJE_VAZIO}</Texto>
        </View>
      )}
    </View>
  );
}

/** O "+" da faixa do bloco (ação tonal, como o botão `acao`): cria compromisso ou evento. */
export function BotaoCriarNaAgenda({ aoTocar }: { aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={ROTULO_DE_CRIAR} onPress={aoTocar} style={estilos.alvo}>
      {(e) => (
        <View style={[estilos.mais, {
          backgroundColor: sobre(e) ? misturar(cores.acaoSuave, cores.acao, 0.12) : cores.acaoSuave, borderColor: misturar(cores.acaoSuave, cores.acao, 0.35),
        }]}>
          <Plus size={20} color={cores.acao} strokeWidth={2.25} />
        </View>
      )}
    </Pressable>
  );
}

/**
 * Filtro do bloco: de quem são os compromissos (Todos ou Só os meus, a escolha do bloco) e quais agendas aparecem (a mesma
 * preferência `agendasOcultas` da tela Agenda). Cada toque vale na hora, como na lateral da Agenda.
 */
export function FolhaFiltroDaAgenda({ visivel, meus, agendas, pessoais, carregando, aoMudarMeus, aoAlternar, aoFechar }: {
  visivel: boolean;
  meus: boolean;
  agendas: readonly AgendaDoPainel[];
  pessoais: readonly AgendaPessoal[] | null;
  carregando: boolean;
  aoMudarMeus: (meus: boolean) => void;
  aoAlternar: (chave: string) => void;
  aoFechar: () => void;
}) {
  return (
    <Folha visivel={visivel} titulo="Filtrar a agenda" aoFechar={aoFechar}>
      <View style={estilos.filtro}>
        <Escolha rotulo="Compromissos com alunos de" valor={meus ? 'meus' : 'todos'}
          opcoes={[{ valor: 'todos', rotulo: 'Toda a equipe' }, { valor: 'meus', rotulo: 'Só os meus' }]} aoMudar={(v) => aoMudarMeus(v === 'meus')} />
        <PainelDeAgendas agendas={agendas} pessoais={pessoais} carregando={carregando} podeAlterar={false} aoAlternar={aoAlternar} aoMudar={() => undefined} />
        <Texto variante="pequeno">Os eventos pessoais são sempre só seus. Esconder uma agenda aqui também a esconde na tela Agenda.</Texto>
      </View>
    </Folha>
  );
}

/**
 * O item do bloco unificado: o aniversário vira `ItemDeAniversario`; o compromisso com vários alunos mostra "3 alunos" (o
 * bloco aberto ao passar o mouse ou focar continua dizendo todos os nomes).
 */
function paraOBloco(i: ItemDaAgendaDoInicio, hoje: string): ItemDaAgenda {
  const o = original(i, hoje);
  return o.titulo === i.titulo ? o : { ...o, titulo: i.titulo };
}

const original = (i: ItemDaAgendaDoInicio, hoje: string): ItemDaAgenda => (i.tipo === 'aniversario' ? itemDeAniversario(i.aluno, hoje) : i.item);

const LARGURA_DO_DIA = 48;
/** Uns 6 itens à vista: a faixa, a lista e o "Ver agenda completa" cabem juntos em 390 × 844. */
const ALTURA_MAXIMA_DA_LISTA = 440;
// Na web a rolagem para no fim da lista (não arrasta a página junto).
const ROLAGEM_DA_WEB = Platform.OS === 'web' ? ({ overscrollBehavior: 'contain' } as unknown as ViewStyle) : null;

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  aviso: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1) },
  textoDoAviso: { flexShrink: 1 },
  vazio: { gap: espaco(1), alignItems: 'flex-start' },
  botaoDoVazio: { marginTop: espaco(0.5) },
  rolagem: { maxHeight: ALTURA_MAXIMA_DA_LISTA, flexGrow: 0 },
  meses: { gap: espaco(2) },
  mes: { gap: espaco(1) },
  dias: { gap: espaco(1.5) },
  dia: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  colunaDoDia: { width: LARGURA_DO_DIA, alignItems: 'center', gap: 2, paddingTop: 2 },
  centro: { textAlign: 'center' },
  numero: { minWidth: 32, minHeight: 32, paddingHorizontal: 4, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  itens: { flex: 1, minWidth: 0, gap: 4 },
  diaVazio: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  // O texto do botão fantasma (recuo de 16) alinhado à coluna dos dias.
  verTudo: { alignSelf: 'flex-start', marginLeft: -espaco(2) },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  mais: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  filtro: { gap: espaco(2) },
});
