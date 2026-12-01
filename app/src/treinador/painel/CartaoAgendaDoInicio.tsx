import { router, type Href } from 'expo-router';
import { Plus, RefreshCw, TriangleAlert } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import type { AgendaDoPainel } from '../../dominio/agendaCalendario';
import { type AgendaDoInicio, type DiaDaAgendaDoInicio, FRASE_AGENDA_VAZIA, type ItemDaAgendaDoInicio } from '../../dominio/agendaDoInicio';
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
 * Corpo do bloco "Agenda" do Início, em lista no jeito do Google Agenda: os próximos itens (até 8) agrupados por mês, com o
 * dia à esquerda ("dom." e o número; hoje num círculo na cor de ação) e cada item no bloco unificado da agenda (`BlocoDaAgenda`,
 * o mesmo do calendário: fundo tonal na cor da agenda, horário em Geist Mono e título). Dia sem nada não aparece. Sem rolagem dentro do cartão: "Ver agenda
 * completa" fica sempre no fim da lista (no vazio, só quando não há "Marcar na agenda"). Falha total: alerta com "Tentar de novo"; falha de uma fonte: o que veio e um aviso discreto.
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
  return (
    <View style={estilos.corpo}>
      {aviso ? (
        <View style={estilos.aviso} accessibilityRole="summary" aria-live="polite">
          <TriangleAlert size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden />
          <Texto variante="pequeno" style={estilos.textoDoAviso}>{aviso}</Texto>
          <Botao rotulo="Tentar de novo" tipo="fantasma" tamanho="pequeno" aoTocar={aoTentarDeNovo} />
        </View>
      ) : null}
      {agenda.vazia ? (
        <View style={estilos.vazio}>
          <Texto variante="suave">{FRASE_AGENDA_VAZIA}</Texto>
          {escondidas ? <Texto variante="pequeno">{escondidas === 1 ? 'Uma agenda está escondida pelo filtro.' : `${escondidas} agendas estão escondidas pelo filtro.`}</Texto> : null}
          {podeCriar ? <Botao rotulo={ROTULO_DE_CRIAR} tipo="acao" Icone={Plus} aoTocar={aoCriar} style={estilos.botaoDoVazio} /> : null}
        </View>
      ) : (
        agenda.meses.map((mes) => (
          <View key={mes.chave} style={estilos.mes}>
            <Texto variante="rotulo" nivel={3}>{mes.titulo}</Texto>
            <View role="list" style={estilos.dias}>
              {mes.dias.map((dia) => <LinhaDoDia key={dia.data} dia={dia} hoje={hoje} aoAbrirItem={aoAbrirItem} />)}
            </View>
          </View>
        ))
      )}
      {/* Sempre com itens; no vazio só sem o "Marcar na agenda" (uma ação por vez, mas nunca nenhuma). */}
      {!agenda.vazia || !podeCriar ? (
        <Botao rotulo="Ver agenda completa" tipo="fantasma" aoTocar={() => router.push(enderecoCompleto as Href)} style={estilos.verTudo}
          rotuloAcessivel={agenda.total ? `Ver agenda completa: ${agenda.total} ${agenda.total === 1 ? 'item' : 'itens'} nos próximos 14 dias` : undefined} />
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
      <View role="list" aria-label={dia.rotulo} style={estilos.itens}>
        {dia.itens.map((item) => (
          <View key={item.chave} role="listitem">
            {/* O bloco mostra o título do Início ("3 alunos"); o balão e o editor recebem o item original. */}
            <BlocoDaAgenda item={paraOBloco(item, hoje)} hoje={hoje} aoAbrir={(_i, origem) => aoAbrirItem(original(item, hoje), origem ?? null)} />
          </View>
        ))}
      </View>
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

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  aviso: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1) },
  textoDoAviso: { flexShrink: 1 },
  vazio: { gap: espaco(1), alignItems: 'flex-start' },
  botaoDoVazio: { marginTop: espaco(0.5) },
  mes: { gap: espaco(1) },
  dias: { gap: espaco(1.5) },
  dia: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  colunaDoDia: { width: LARGURA_DO_DIA, alignItems: 'center', gap: 2, paddingTop: 2 },
  centro: { textAlign: 'center' },
  numero: { minWidth: 32, minHeight: 32, paddingHorizontal: 4, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  itens: { flex: 1, minWidth: 0, gap: 4 },
  // O texto do botão fantasma (recuo de 16) alinhado à coluna dos dias.
  verTudo: { alignSelf: 'flex-start', marginLeft: -espaco(2) },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  mais: { width: 40, height: 40, borderRadius: RAIO_CONTROLE, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  filtro: { gap: espaco(2) },
});
