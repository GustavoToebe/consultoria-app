import { router, type Href } from 'expo-router';
import { ArrowRight, Banknote, ClipboardCheck, FileSignature, Funnel, type LucideIcon, Plus, RefreshCw, SquareArrowOutUpRight, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import type { AgendaDoPainel } from '../../dominio/agendaCalendario';
import {
  diaDaAgenda, type DiaDaAgendaDoInicio, type DiaDoMesDaAgenda, enderecoDoDiaNaAgenda, FRASE_DIA_VAZIO, FRASE_NADA_MARCADO, type ItemDaAgendaDoInicio,
  mesDaAgenda, proximosDaAgenda,
} from '../../dominio/agendaDoInicio';
import { somarDias } from '../../dominio/formatos';
import { outroMes, tituloDoMes } from '../../dominio/mapaDeTreinos';
import type { LinhaDoResumo } from '../../dominio/resumoDaAgendaDoInicio';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { BlocoDaAgenda, type ItemDaAgenda, itemDeAniversario, MarcadorDaAgenda, useCorDaAgenda } from '../agenda/itemDaAgenda';
import { PainelDeAgendas } from '../agenda/PainelDeAgendas';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { DiaDaGrade, MesEmGrade } from '../../ui/MesEmGrade';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { AgendaDoInicio } from './useAgendaDoInicio';

/** Até onde o calendário anda (os mesmos anos da tela Agenda). */
const LIMITES = { primeiro: '2000-01', ultimo: '2100-12' };

interface Props {
  hoje: string;
  agenda: AgendaDoInicio;
  /** As contagens de prazos (`dominio/resumoDaAgendaDoInicio`). */
  resumo: { linhas: readonly LinhaDoResumo[]; falhou: boolean };
  /** `AGENDA_ALTERAR`: o "Marcar neste dia". */
  podeCriar: boolean;
  /** Só os meus compromissos: segue nos links para a Agenda. */
  meus: boolean;
  enderecoCompleto: string;
  /** Abre o editor, no dia tocado. */
  aoCriar: (data: string) => void;
  aoAbrirItem: (item: ItemDaAgenda, origem: HTMLElement | null) => void;
  /** Busca de novo a agenda e as contagens. */
  aoTentarDeNovo: () => void;
}

/**
 * Corpo do bloco "Agenda" do Início (21/12): o calendário do mês (a mesma `MesEmGrade` dos "Dias de treino" do aluno), com
 * até três pontos por dia na cor de cada agenda, a lista "Próximos" (30 dias, até 5 itens, por dia) e o resumo de prazos, só
 * com contagens. Tocar num dia troca a lista pelos itens dele, com "Marcar neste dia". No cartão largo o calendário fica à
 * esquerda; no estreito e no celular, em cima. A altura é a do conteúdo, sem rolagem por dentro; lado a lado, as duas colunas
 * terminam juntas.
 * Falha total: alerta com "Tentar de novo"; falha de uma fonte: o que veio e um aviso discreto.
 */
export function CartaoAgendaDoInicio(p: Props) {
  const { agenda, resumo, aoTentarDeNovo } = p;
  if (agenda.situacao === 'carregando') return null;
  return (
    <View style={estilos.corpo}>
      {agenda.situacao === 'falhou' ? (
        <>
          <Alerta tom="perigo" texto="A agenda não carregou.">
            <Botao rotulo="Tentar de novo" rotuloAcessivel="Tentar carregar a agenda de novo" tipo="secundario" Icone={RefreshCw} aoTocar={aoTentarDeNovo} />
          </Alerta>
          <Resumo {...resumo} aoTentarDeNovo={aoTentarDeNovo} />
        </>
      ) : <CalendarioEProximos {...p} />}
    </View>
  );
}

function CalendarioEProximos({ hoje, agenda, resumo, podeCriar, meus, enderecoCompleto, aoCriar, aoAbrirItem, aoTentarDeNovo }: Props) {
  const { cores } = useTema();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const { mes, situacaoDoMes } = agenda;
  const semanas = mesDaAgenda(mes, agenda.itensDoMes, hoje);
  const dias = semanas.flat().filter((d): d is DiaDoMesDaAgenda => !!d);
  const selecionado = dias.find((d) => d.data === escolhida)?.data ?? null;
  // Lista longa: o resumo vai para uma faixa embaixo das duas colunas, senão sobra um vazio sob o calendário. Depende só dos
  // Próximos, não do dia tocado, para nada pular ao tocar.
  const resumoEmbaixo = proximosDaAgenda(agenda.itens, hoje).total >= ITENS_PARA_O_RESUMO_DESCER;
  const titulo = tituloDoMes(mes);
  const anterior = outroMes(mes, -1, LIMITES);
  const proximo = outroMes(mes, 1, LIMITES);
  const irPara = (m: string) => { agenda.irParaMes(m); setEscolhida(null); };
  const andar = (salto: number) => {
    const alvo = somarDias(selecionado ?? (mes === hoje.slice(0, 7) ? hoje : `${mes}-01`), salto);
    agenda.irParaMes(alvo.slice(0, 7));
    setEscolhida(alvo);
  };
  // A legenda só das agendas com ponto no mês: a cor nunca fala sozinha.
  const comPonto = new Set(dias.flatMap((d) => d.cores));
  const legenda = agenda.filtro.filter((a) => a.visivel && comPonto.has(a.cor));

  return (
    <>
      {agenda.aviso ? <AvisoComTentar texto={agenda.aviso} aoTentarDeNovo={aoTentarDeNovo} /> : null}
      <View style={estilos.partes}>
        <View testID="agenda-calendario" style={estilos.calendario}>
          <MesEmGrade titulo={titulo} rotulo={`Calendário da agenda: ${titulo}`} semanas={semanas}
            aoAnterior={anterior ? () => irPara(anterior) : undefined} aoProximo={proximo ? () => irPara(proximo) : undefined} aoAndar={andar}
            desenharDia={(d) => (
              <DiaDaGrade dia={d.dia} rotulo={d.rotulo} hoje={d.hoje} selecionado={d.data === selecionado} corDoNumero={d.doMes ? cores.texto : cores.textoSuave}
                sinal={d.cores.length ? <Pontos cores={d.cores} /> : undefined} aoTocar={() => setEscolhida(d.data === selecionado ? null : d.data)} />
            )} />
          {situacaoDoMes === 'falhou' ? <AvisoComTentar texto="Este mês não carregou inteiro." aoTentarDeNovo={aoTentarDeNovo} /> : null}
          {legenda.length ? (
            <View style={estilos.legenda}>
              {legenda.map((a) => (
                <View key={a.chave} style={estilos.itemDaLegenda}><MarcadorDaAgenda cor={a.cor} /><Texto variante="pequeno">{a.nome}</Texto></View>
              ))}
            </View>
          ) : null}
        </View>
        <View testID="agenda-lista" style={estilos.apoio}>
          {selecionado ? (
            <DiaTocado data={selecionado} hoje={hoje} itens={agenda.itensDoMes} carregando={situacaoDoMes === 'carregando'} podeCriar={podeCriar} meus={meus}
              aoCriar={aoCriar} aoAbrirItem={aoAbrirItem} aoVoltar={() => setEscolhida(null)} />
          ) : <Proximos itens={agenda.itens} hoje={hoje} enderecoCompleto={enderecoCompleto} aoAbrirItem={aoAbrirItem} />}
          {resumoEmbaixo ? null : <Resumo {...resumo} aoTentarDeNovo={aoTentarDeNovo} />}
        </View>
      </View>
      {resumoEmbaixo ? <Resumo {...resumo} emFaixa aoTentarDeNovo={aoTentarDeNovo} /> : null}
    </>
  );
}

function Proximos({ itens, hoje, enderecoCompleto, aoAbrirItem }: {
  itens: readonly ItemDaAgendaDoInicio[]; hoje: string; enderecoCompleto: string; aoAbrirItem: Props['aoAbrirItem'];
}) {
  const { dias, total } = proximosDaAgenda(itens, hoje);
  return (
    <View style={estilos.secao}>
      <Topo titulo="Próximos" />
      {dias.length ? dias.map((d) => <LinhaDoDia key={d.data} dia={d} hoje={hoje} comTitulo aoAbrirItem={aoAbrirItem} />)
        : <Texto variante="suave">{FRASE_NADA_MARCADO}</Texto>}
      <Botao rotulo="Ver agenda completa" rotuloAcessivel={total ? `Ver agenda completa: ${total} ${total === 1 ? 'item' : 'itens'} nos próximos 30 dias` : undefined}
        tipo="fantasma" tamanho="pequeno" style={estilos.verAgenda} aoTocar={() => router.push(enderecoCompleto as Href)} />
    </View>
  );
}

function DiaTocado({ data, hoje, itens, carregando, podeCriar, meus, aoCriar, aoAbrirItem, aoVoltar }: {
  data: string; hoje: string; itens: readonly ItemDaAgendaDoInicio[]; carregando: boolean; podeCriar: boolean; meus: boolean;
  aoCriar: Props['aoCriar']; aoAbrirItem: Props['aoAbrirItem']; aoVoltar: () => void;
}) {
  const { dia, total } = diaDaAgenda(itens, data, hoje);
  const mais = total - dia.itens.length;
  return (
    <View style={estilos.secao}>
      <Topo titulo={dia.titulo} acao="Ver próximos" aoTocar={aoVoltar} />
      {dia.itens.length ? <LinhaDoDia dia={dia} hoje={hoje} aoAbrirItem={aoAbrirItem} />
        : <Texto variante="suave" accessibilityLiveRegion="polite">{carregando ? 'Carregando…' : FRASE_DIA_VAZIO}</Texto>}
      {mais > 0 || (podeCriar && data >= hoje) ? (
        <View style={estilos.acoes}>
          {podeCriar && data >= hoje ? (
            <Botao rotulo="Marcar neste dia" rotuloAcessivel={`Marcar neste dia: ${dia.rotulo}`} tipo="secundario" Icone={Plus} aoTocar={() => aoCriar(data)} />
          ) : null}
          {mais > 0 ? (
            <Botao rotulo={`Ver mais ${mais} na agenda`} tipo="fantasma" aoTocar={() => router.push(enderecoDoDiaNaAgenda(data, meus) as Href)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Título da parte da direita; com o dia tocado, a volta na mesma linha. */
function Topo({ titulo, acao, aoTocar }: { titulo: string; acao?: string; aoTocar?: () => void }) {
  return (
    <View style={estilos.topo}>
      <Texto variante="subtitulo" nivel={3} accessibilityLiveRegion="polite" style={estilos.encolhe}>{titulo}</Texto>
      {acao && aoTocar ? <Botao rotulo={acao} tipo="fantasma" tamanho="pequeno" aoTocar={aoTocar} /> : null}
    </View>
  );
}

function LinhaDoDia({ dia, hoje, comTitulo = false, aoAbrirItem }: { dia: DiaDaAgendaDoInicio; hoje: string; comTitulo?: boolean; aoAbrirItem: Props['aoAbrirItem'] }) {
  return (
    <View style={estilos.dia}>
      {/* O título curto ("sex. 25/12") fica fora do leitor de tela: a lista se chama "sexta-feira, 25 de dezembro". */}
      {comTitulo ? (
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.colunaDoDia}><Texto variante="rotulo">{dia.titulo}</Texto></View>
      ) : null}
      <View role="list" aria-label={dia.rotulo} style={estilos.itens}>
        {dia.itens.map((item) => (
          <View key={item.chave} role="listitem">
            {/* O bloco mostra o título do Início ("3 alunos"); o balão e o editor recebem o item original. */}
            <BlocoDaAgenda item={paraOBloco(item, hoje)} hoje={hoje} atualizacaoEhLink aoAbrir={(_i, origem) => aoAbrirItem(original(item, hoje), origem ?? null)} />
          </View>
        ))}
      </View>
    </View>
  );
}

function Pontos({ cores }: { cores: DiaDoMesDaAgenda['cores'] }) {
  const corDe = useCorDaAgenda();
  return <View style={estilos.pontos}>{cores.map((c) => <View key={c} style={[estilos.ponto, { backgroundColor: corDe(c) }]} />)}</View>;
}

const ICONE_DO_RESUMO: Record<LinhaDoResumo['tipo'], LucideIcon> = { atualizacoes: ClipboardCheck, cobrancas: Banknote, contratos: FileSignature };

/** Os prazos que o app já tem, uma linha por tipo: a contagem e o link; o detalhe (com nomes) fica na tela própria. */
function Resumo({ linhas, falhou, emFaixa = false, aoTentarDeNovo }: Props['resumo'] & { emFaixa?: boolean; aoTentarDeNovo: () => void }) {
  const { cores } = useTema();
  if (!linhas.length && !falhou) return null;
  return (
    <View style={[estilos.resumo, emFaixa ? estilos.faixa : null, { borderTopColor: cores.divisor }]}>
      {linhas.map((l) => {
        const Icone = ICONE_DO_RESUMO[l.tipo];
        const href = l.href as Href;
        return (
          <Pressable key={l.tipo} accessibilityRole="link" {...propsDeLink(href, () => router.push(href))}
            style={(e) => [estilos.linhaDoResumo, emFaixa ? estilos.linhaNaFaixa : null, sobre(e) ? { backgroundColor: cores.sobre } : null]}>
            <Icone size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
            <Texto numerico style={estilos.textoDoResumo}>{l.texto}</Texto>
            <ArrowRight size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />
          </Pressable>
        );
      })}
      {falhou ? <AvisoComTentar texto="Parte dos prazos não carregou." aoTentarDeNovo={aoTentarDeNovo} /> : null}
    </View>
  );
}

function AvisoComTentar({ texto, aoTentarDeNovo }: { texto: string; aoTentarDeNovo: () => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.aviso} accessibilityRole="summary" aria-live="polite">
      <TriangleAlert size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden />
      <Texto variante="pequeno" style={estilos.encolhe}>{texto}</Texto>
      <Botao rotulo="Tentar de novo" tipo="fantasma" tamanho="pequeno" aoTocar={aoTentarDeNovo} />
    </View>
  );
}

/**
 * As ações da faixa: "Marcar" (o único botão de criar do cartão), abrir a tela e filtrar, com o número de filtros valendo. Sem
 * "Atualizar": o cartão busca de novo ao voltar para o Início e depois de cada mudança feita nele.
 */
export function AcoesDaAgenda({ podeCriar, abrir, rotuloDoFiltro, filtrosAtivos, aoCriar, aoFiltrar }: {
  podeCriar: boolean; abrir: string; rotuloDoFiltro: string; filtrosAtivos: number; aoCriar: () => void; aoFiltrar: () => void;
}) {
  const { cores } = useTema();
  return (
    <>
      {podeCriar ? <Botao rotulo="Marcar" rotuloAcessivel="Marcar na agenda" tipo="acao" Icone={Plus} aoTocar={aoCriar} /> : null}
      <IconeBotao Icone={SquareArrowOutUpRight} rotulo="Abrir agenda" dica="Abrir agenda" aoTocar={() => router.push(abrir as Href)} />
      <View>
        <IconeBotao Icone={Funnel} rotulo={rotuloDoFiltro} dica="Filtrar a agenda" moldura={filtrosAtivos > 0} aoTocar={aoFiltrar} />
        {filtrosAtivos ? (
          <View aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[estilos.contador, { backgroundColor: cores.texto }]}>
            <Texto variante="pequeno" numerico cor={cores.superficie} style={estilos.numeroDoContador}>{filtrosAtivos}</Texto>
          </View>
        ) : null}
      </View>
    </>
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

/** Com 4 itens a lista já tem a altura do calendário. */
const ITENS_PARA_O_RESUMO_DESCER = 4;

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  // Lado a lado quando cabem os 7 dias de 44 px, o vão e a lista (~564 px de miolo); senão a lista desce. Sem medir, sem salto.
  // Esticadas: a mais curta leva o rodapé dela (legenda ou "Ver agenda completa") até a base da outra (regra "sem faixa vazia").
  partes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', justifyContent: 'center', columnGap: espaco(3), rowGap: espaco(2) },
  calendario: { flexGrow: 1, flexShrink: 1, flexBasis: 7 * ALVO_TOQUE, minWidth: 0, maxWidth: 448, gap: espaco(1) },
  apoio: { flexGrow: 3, flexShrink: 1, flexBasis: 232, minWidth: 0, gap: espaco(2) },
  legenda: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  pontos: { height: espaco(1.25), flexDirection: 'row', alignItems: 'center', gap: 2 },
  ponto: { width: 6, height: 6, borderRadius: 3 },
  secao: { flexGrow: 1, gap: espaco(1) },
  verAgenda: { marginTop: 'auto', alignSelf: 'flex-start', marginLeft: -espaco(1.5) },
  // A ação fantasma encosta o texto dela na borda direita da coluna.
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE, marginRight: -espaco(1) },
  encolhe: { flexShrink: 1 },
  dia: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  colunaDoDia: { width: 72, minHeight: ALVO_TOQUE, justifyContent: 'center' },
  itens: { flex: 1, minWidth: 0, gap: 4 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  resumo: { borderTopWidth: 1, paddingTop: espaco(1) },
  faixa: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3) },
  linhaNaFaixa: { flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  linhaDoResumo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, borderRadius: RAIO_CONTROLE },
  textoDoResumo: { flex: 1, minWidth: 0 },
  aviso: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1) },
  contador: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  numeroDoContador: { fontSize: 12, lineHeight: 16 },
  filtro: { gap: espaco(2) },
});
