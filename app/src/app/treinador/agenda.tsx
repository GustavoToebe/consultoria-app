import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import {
  alternarAgendaOculta, alturaDoRestoDaLateral, deslocarCalendario, diasDoPeriodo, type ItemDoCalendario, lerEnderecoDoCalendario, mesesNoMiniCalendario, modoDaVisao,
  periodoDoCalendario,
  type RetanguloNaJanela, type VisaoDoCalendario, visaoDoAtalho,
} from '../../dominio/agendaCalendario';
import { dicaDaGradeVazia, type TipoDaCriacao } from '../../dominio/agendaCriacao';
import { hojeEmBrasilia, OPCOES_SITUACAO } from '../../dominio/agendaPresencial';
import { caminhoListaAtualizacoes } from '../../dominio/atualizacao';
import { jeitoDaLateral, TOPO_DA_LATERAL_FIXA } from '../../dominio/lateralDaAgenda';
import {
  AGENDA_SEM_FILTRO, chipsDaAgenda, enderecoDaAgenda, type ChaveDoFiltroDaAgenda, type FiltrosDaAgenda, lerFiltrosDaAgenda, semOFiltroDaAgenda,
  SO_OS_MEUS, TODA_A_EQUIPE,
} from '../../dominio/filtrosDaAgenda';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { PeriodoDoCalendario, SegmentoDaVisao } from '../../treinador/agenda/BarraDoCalendario';
import { LARGURA_DO_PAINEL_DO_ITEM, PainelDoItemNaPagina } from '../../treinador/agenda/DetalhesDoItem';
import { EditorDaAgenda } from '../../treinador/agenda/EditorDaAgenda';
import { GradeDeHorarios } from '../../treinador/agenda/GradeDeHorarios';
import { CartaoSemData, ListaDoCalendario } from '../../treinador/agenda/ListaDoCalendario';
import { ancoraDoToque, iconeDoTom, type ItemDaAgenda } from '../../treinador/agenda/itemDaAgenda';
import { ItemDaAgendaAberto } from '../../treinador/agenda/ItemDaAgendaAberto';
import { MenuCriar } from '../../treinador/agenda/MenuCriar';
import { LARGURA_DA_LATERAL, MiniCalendario } from '../../treinador/agenda/MiniCalendario';
import { PainelDeAgendas, SecaoDaLateral } from '../../treinador/agenda/PainelDeAgendas';
import { useCalendario } from '../../treinador/agenda/useCalendario';
import { UmaOpcao } from '../../treinador/SeletoresDeFiltro';
import { VisaoDoAno } from '../../treinador/agenda/VisaoDoAno';
import { VisaoDoMes } from '../../treinador/agenda/VisaoDoMes';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { ALVOS_DO_TUTORIAL } from '../../dominio/tutorial';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { portalDaFolhaDoTopo } from '../../ui/historicoDasFolhas';
import { LinkTexto } from '../../ui/LinkTexto';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { Selo } from '../../ui/Selo';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';

/** Conteúdo a partir do qual o mini calendário e as agendas ficam numa coluna à esquerda (PC). */
const LARGURA_DO_PAINEL_LATERAL = 960;

/** O editor aberto (do G3): criar com o tipo, o dia e a hora sugeridos, ou editar um item. `vez` recomeça o editor. */
type Editor = { vez: number; inicial?: { tipo?: 'COMPROMISSO' | 'EVENTO'; data?: string; hora?: string }; editar?: ItemDaAgenda };

type Parametros = { meus?: string; membro?: string; visao?: string; data?: string; situacao?: string | string[]; novo?: string };

const NOMES_DAS_FONTES: Record<string, string> = {
  agendas: 'Agendas', compromissos: 'Compromissos', eventos: 'Eventos', atualizacoes: 'Atualizações', resumo: 'Resumo do ano',
};

/** O foco está num campo de digitar (os atalhos de teclado não valem ali). */
function focoEmCampo(): boolean {
  const el = typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null);
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/** Alguma Folha, painel ou menu aberto por cima da agenda. */
function algoPorCima(menuAberto: boolean): boolean {
  if (menuAberto || portalDaFolhaDoTopo() !== undefined) return true;
  return typeof document !== 'undefined' && document.querySelector('[role="dialog"],[role="alertdialog"]') !== null;
}

/**
 * Agenda do treinador, no jeito do Google Agenda: Dia, Semana, Mês e Ano (`?visao=&data=` no endereço), com as três fontes
 * juntas: compromissos com alunos (`AGENDA_LER`), eventos pessoais das agendas visíveis e as atualizações que vencem
 * (`ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`). No PC, Dia e Semana são a grade de horários e o mini calendário, as agendas e
 * os filtros ficam à esquerda; no celular, a lista por dia e o painel abre numa folha. Setas e "Hoje" trocam a data sem
 * empilhar passos; trocar de visão e abrir um dia empilham (o voltar desfaz). Atalhos D, W, M e Y (só web). Datas e horas
 * de Brasília. `?novo=1` (atalho da busca) abre a janela de criação no compromisso e `?novo=evento`, no evento; os dois saem
 * do endereço. Criar (agenda: criar unificado, 23/11): o "Criar" fica no topo da coluna da esquerda no PC (no cabeçalho sem
 * ela) e abre o `EditorDaAgenda`, o mesmo do clique num horário vazio da grade e do "Editar". Tocar num compromisso ou
 * evento abre o mesmo balão (`ItemDaAgendaAberto`); "Abrir detalhes" vai ao painel ao lado do calendário com "Na lateral"
 * e espaço, senão à folha de detalhe (30/11). Uma barra só acima da grade: "Hoje", setas e o
 * período à esquerda; "Filtros" e o segmento da visão à direita.
 */
export default function AgendaDoTreinador() {
  const p = useLocalSearchParams<Parametros>();
  const { pode, usuario, offline } = useSessao();
  const { preferencias, preferenciasLidas, escolherPreferencia } = useTema();
  const permissoes = useMemo(() => ({
    agenda: pode('AGENDA_LER'),
    atualizacoes: pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER'),
    painel: pode('PAINEL_VER'),
    equipe: pode('ALUNO_LER') || pode('INSCRICAO_LER'),
  }), [pode]);
  const podeAlterar = permissoes.agenda && pode('AGENDA_ALTERAR');

  const hoje = hojeEmBrasilia();
  // Celular × PC é pela janela (abaixo de 768 px há a barra de baixo, como no resto do app); o painel lateral é pelo conteúdo
  // medido, que desconta o menu lateral.
  const { width: larguraDaJanela, height: alturaDaJanela } = useWindowDimensions();
  const [largura, setLargura] = useState(0);
  const { visao, data } = lerEnderecoDoCalendario(p, hoje, larguraDaJanela);
  // Filtros aplicados (responsável, situação), lidos do endereço; o painel "Filtros da agenda" grava lá só no Aplicar.
  const filtros = useMemo(() => lerFiltrosDaAgenda({ meus: p.meus, membro: p.membro, situacao: p.situacao }, permissoes),
    [p.meus, p.membro, p.situacao, permissoes]);
  const meus = filtros.responsavel === SO_OS_MEUS;
  const membro = meus || filtros.responsavel === TODA_A_EQUIPE ? null : filtros.responsavel;
  const { situacoes } = filtros;
  const modo = modoDaVisao(visao, larguraDaJanela);
  const lateral = largura >= LARGURA_DO_PAINEL_LATERAL;
  // "Detalhes abrem: Na lateral" com espaço para a coluna da esquerda, a grade e o painel do item lado a lado.
  const detalhesNaPagina = preferencias.detalhesAbrem === 'LATERAL' && largura >= LARGURA_DO_PAINEL_LATERAL + LARGURA_DO_PAINEL_DO_ITEM + espaco(3);

  const cal = useCalendario(permissoes, {
    visao, data, meus, membro, situacoes, usuarioId: usuario?.id ?? null, ocultasGravadas: preferencias.agendasOcultas, preferenciasLidas,
  });
  const { recarregarTudo } = cal;
  useFocusEffect(useCallback(() => { recarregarTudo(); }, [recarregarTudo]));

  // Endereço: setas, "Hoje", mini calendário e o dia do Mês no celular substituem; trocar de visão e abrir um dia empilham.
  const ir = (novos: Partial<Parametros>, como: 'replace' | 'push') => {
    const atual: Parametros = {
      visao: visao === 'semana' ? undefined : visao, data: data === hoje ? undefined : data,
      ...enderecoDaAgenda(filtros),
    };
    const juntos = { ...atual, ...novos };
    const params = Object.fromEntries(Object.entries(juntos).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;
    const destino = { pathname: '/treinador/agenda' as const, params };
    if (como === 'push') router.push(destino); else router.replace(destino);
  };
  const paraVisao = (v: VisaoDoCalendario) => (v === 'semana' ? undefined : v);
  const mudarVisao = (v: VisaoDoCalendario) => { if (v !== visao) ir({ visao: paraVisao(v) }, 'push'); };
  const abrirDia = (d: string) => ir({ visao: 'dia', data: d === hoje ? undefined : d }, 'push');
  const escolherData = (d: string) => ir({ data: d === hoje ? undefined : d }, 'replace');

  // Atalhos D/W/M/Y (web): nunca num campo, com algo aberto por cima ou com Ctrl/Alt/Meta.
  const [menuAberto, setMenuAberto] = useState(false);
  const aoAtalho = useRef<(v: VisaoDoCalendario) => void>(mudarVisao);
  const menuAbertoRef = useRef(menuAberto);
  useEffect(() => {
    aoAtalho.current = mudarVisao;
    menuAbertoRef.current = menuAberto;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const ouvir = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const v = visaoDoAtalho(e.key, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, emCampo: focoEmCampo(), sobreposto: algoPorCima(menuAbertoRef.current) });
      if (!v) return;
      e.preventDefault();
      aoAtalho.current(v);
    };
    document.addEventListener('keydown', ouvir, true);
    return () => document.removeEventListener('keydown', ouvir, true);
  }, []);

  // O editor (criar ou editar; `?novo=` abre e sai do endereço na hora), o item aberto (balão e detalhes) e, no celular, as agendas.
  const [editor, setEditor] = useState<Editor | null>(null);
  // Cada abertura ganha um número novo: o editor começa limpo mesmo no mesmo dia e na mesma hora.
  const vezes = useRef(0);
  const abrirCriacao = (tipo: TipoDaCriacao, dia: string, hora?: string) => {
    vezes.current += 1;
    setEditor({ vez: vezes.current, inicial: { tipo: tipo === 'evento' ? 'EVENTO' : 'COMPROMISSO', data: dia, hora } });
  };
  const [aberto, setAberto] = useState<{ item: ItemDaAgenda; ancora: RetanguloNaJanela | null } | null>(null);
  // Detalhes "Na lateral" com a Agenda larga: o painel ao lado do calendário (sem modal).
  const [naPagina, setNaPagina] = useState<ItemDaAgenda | null>(null);
  const [agendasAbertas, setAgendasAbertas] = useState(false);
  // `setParams` e não `replace`/`push`: troca o endereço sem remontar a tela e sem criar passo (o Voltar não desfaz o filtro).
  // O painel lateral chama o `aoAplicar` depois de fechar (fora da entrada de histórico dele).
  const aplicarFiltros = (f: FiltrosDaAgenda) => router.setParams(enderecoDaAgenda(f));
  const diaSugerido = data < hoje ? hoje : data;
  useEffect(() => {
    if ((p.novo !== '1' && p.novo !== 'evento') || !podeAlterar) return;
    let vivo = true;
    const tipo: TipoDaCriacao = p.novo === 'evento' ? 'evento' : 'compromisso';
    void Promise.resolve().then(() => {
      if (!vivo) return;
      vezes.current += 1;
      setEditor({ vez: vezes.current, inicial: { tipo: tipo === 'evento' ? 'EVENTO' : 'COMPROMISSO', data: diaSugerido } });
      router.setParams({ novo: undefined });
    });
    return () => { vivo = false; };
  }, [p.novo, podeAlterar, diaSugerido]);
  // O item aberto no balão ou nos detalhes fica marcado na grade e na lista (contorno forte).
  const escolhido = aberto?.item.chave ?? (detalhesNaPagina ? naPagina?.chave : null) ?? null;
  // Compromisso e evento abrem o mesmo balão (ao lado do bloco no PC, numa folha no celular); a atualização é link.
  const abrirItem = (item: ItemDoCalendario, origem?: HTMLElement | null) => {
    if (item.origem === 'ATUALIZACAO') return;
    setNaPagina(null);
    setAberto({ item, ancora: ancoraDoToque(origem, larguraDaJanela) });
  };
  // O item aberto como está na lista agora (a recarga depois de uma mudança traz a versão nova).
  const atual = (i: ItemDaAgenda | null): ItemDaAgenda | null => (i ? cal.itens?.find((x) => x.chave === i.chave) ?? i : null);
  const recarregarItens = () => { cal.recarregarCompromissos(); cal.recarregarEventos(); };
  const editarItem = (item: ItemDaAgenda) => {
    if (item.origem !== 'COMPROMISSO' && item.origem !== 'EVENTO') return;
    vezes.current += 1;
    setNaPagina(null);
    setEditor({ vez: vezes.current, editar: item });
  };
  const alternar = (chave: string) => escolherPreferencia({ agendasOcultas: alternarAgendaOculta(cal.ocultas, chave) });

  const { de, ate } = periodoDoCalendario(visao, data);
  const nomesDasAgendas = useMemo(() => new Map((cal.agendas ?? []).map((a) => [a.id, a.nome])), [cal.agendas]);
  const itens = cal.itens ?? [];
  const vazio = cal.pronto && itens.length === 0 && cal.semData.length === 0 && (visao !== 'ano' || (cal.contagem?.size ?? 0) === 0);
  // O clique num horário vazio cria só na grade da web, com `AGENDA_ALTERAR` (`GradeDeHorarios`): a dica só fala nele aí.
  const criaNoHorario = podeAlterar && Platform.OS === 'web';
  const dicaDoVazio = vazio && modo === 'grade' && (visao === 'dia' || visao === 'semana') ? dicaDaGradeVazia(visao, criaNoHorario) : null;
  const comSemData = cal.semData.length > 0 && de <= hoje && hoje <= ate;

  const nomeDoMembro = (id: string) => cal.equipe.find((r) => r.id === id)?.nome;
  const opcoesDeResponsavel = [
    { valor: TODA_A_EQUIPE, rotulo: 'Toda a equipe' },
    { valor: SO_OS_MEUS, rotulo: 'Só os meus' },
    ...(permissoes.equipe ? cal.equipe.filter((r) => r.id !== usuario?.id).map((r) => ({ valor: r.id, rotulo: r.nome })) : []),
  ];
  const atrasadas = cal.atrasadas ? <SecaoDaLateral titulo="Atualizações" divisoria={cal.painelDeAgendas.length > 0}>
    <View style={estilos.atrasadas}>
      <Selo texto={cal.atrasadas} tipo="perigo" Icone={iconeDoTom('perigo')} />
      <LinkTexto texto="Ver atrasadas" href={caminhoListaAtualizacoes('ATRASADAS', meus)} />
    </View>
  </SecaoDaLateral> : null;
  // Sem faixa vazia embaixo das colunas (09/12): Dia e Semana esticam a lateral até a base da grade; Mês e Ano a deixam fixa ao rolar.
  const restoDaLateral = alturaDoRestoDaLateral(cal.painelDeAgendas.length, !!cal.atrasadas);
  const mesesNoMini = mesesNoMiniCalendario(alturaDaJanela, restoDaLateral);
  const jeito = jeitoDaLateral(visao, alturaDaJanela, mesesNoMini, restoDaLateral);
  const painel = cal.painelDeAgendas.length ? <PainelDeAgendas agendas={cal.painelDeAgendas} pessoais={cal.agendas} carregando={cal.agendasCarregando}
    podeAlterar={podeAlterar} aoAlternar={alternar} aoMudar={() => { cal.recarregarAgendas(); cal.recarregarEventos(); }} /> : null;

  const conteudo = !cal.pronto && !cal.erros.length ? <Esqueleto texto="Carregando a agenda" /> : <>
    {/* Grade: a dica fica no meio dela. Lista: cada dia com o seu "Nada marcado" (nunca esconder datas). Mês e Ano: a linha. */}
    {vazio && (modo === 'mes' || modo === 'mesCompacto' || modo === 'ano') ? <Texto variante="suave" accessibilityLiveRegion="polite">Nada neste período.</Texto> : null}
    {modo === 'grade' ? <GradeDeHorarios dias={diasDoPeriodo(de, ate)} itens={itens} hoje={hoje} meus={meus} chaveDoPeriodo={`${visao}:${de}`}
      aoAbrir={abrirItem} aoAbrirDia={visao === 'semana' ? abrirDia : undefined} vazio={dicaDoVazio}
      aoCriarNoHorario={podeAlterar ? (d, hora) => abrirCriacao('compromisso', d, hora) : undefined} escolhido={escolhido} /> : null}
    {modo === 'lista' ? <ListaDoCalendario itens={itens} de={de} ate={ate} hoje={hoje} meus={meus} nomesDasAgendas={nomesDasAgendas}
      semData={cal.semData} aoAbrir={abrirItem} escolhido={escolhido} /> : null}
    {modo === 'mes' ? <VisaoDoMes data={data} hoje={hoje} itens={itens} compacta={false} aoTocarDia={abrirDia} /> : null}
    {modo === 'mesCompacto' ? <>
      <VisaoDoMes data={data} hoje={hoje} itens={itens} compacta aoTocarDia={escolherData} />
      <ListaDoCalendario itens={itens} de={data} ate={data} hoje={hoje} meus={meus} nomesDasAgendas={nomesDasAgendas} aoAbrir={abrirItem} escolhido={escolhido} />
    </> : null}
    {modo === 'ano' && cal.contagem ? <VisaoDoAno ano={Number(data.slice(0, 4))} hoje={hoje} contagem={cal.contagem} aoAbrirDia={abrirDia}
      aoAbrirMes={(primeiro) => ir({ visao: 'mes', data: primeiro.slice(0, 7) === hoje.slice(0, 7) ? undefined : primeiro }, 'push')} /> : null}
    {comSemData && modo !== 'lista' && modo !== 'ano' ? <CartaoSemData semData={cal.semData} meus={meus} /> : null}
  </>;

  const avisos = <>
    {offline ? <MensagemErro texto="Sem conexão. A agenda precisa de internet; tente de novo quando ela voltar." tentarDeNovo={recarregarTudo} /> : null}
    {offline ? null : cal.erros.map((e) => <MensagemErro key={e.chave} texto={`${NOMES_DAS_FONTES[e.chave] ?? 'Agenda'}: ${textoDoErro(e.erro)}`} erro={e.erro}
      tentarDeNovo={e.tentarDeNovo} />)}
  </>;
  // A barra única: "Hoje", setas e período à esquerda; "Filtros" (com o contador) e a visão à direita. As etiquetas
  // "Filtrando" ficam embaixo da linha inteira. Uma árvore só nas duas larguras (o painel aberto sobrevive à troca).
  const barra = <BarraDeFiltros alvo={ALVOS_DO_TUTORIAL.filtrosDaAgenda} valor={filtros} aoAplicar={aplicarFiltros} limpo={AGENDA_SEM_FILTRO}
    chips={chipsDaAgenda(filtros, nomeDoMembro)} aoTirar={(chave) => aplicarFiltros(semOFiltroDaAgenda(filtros, chave as ChaveDoFiltroDaAgenda))}
    painelLateral={{ titulo: 'Filtros da agenda' }}
    seletores={(atuais, mudar) => <SeletoresDaAgenda filtros={atuais} aoMudar={mudar} opcoesDeResponsavel={opcoesDeResponsavel} comSituacao={permissoes.agenda} />}
    antes={<PeriodoDoCalendario visao={visao} data={data} aoDeslocar={(s) => escolherData(deslocarCalendario(visao, data, s))}
      aoHoje={() => { if (data !== hoje) ir({ data: undefined }, 'replace'); }} />}
    depois={<>
      <SegmentoDaVisao visao={visao} aoMudar={mudarVisao} />
      {lateral || (!painel && !atrasadas) ? null : <Botao rotulo="Agendas" tipo="secundario" Icone={CalendarDays} aoTocar={() => setAgendasAbertas(true)} />}
    </>} />;
  // PC com a coluna da esquerda: o Criar no topo dela; sem ela (celular, PC estreito), no cabeçalho. Antes de medir a área não há
  // Criar: no cabeçalho ele pulava para a coluna logo em seguida e o menu aberto sumia junto.
  const menuCriar = (naColuna: boolean) => (podeAlterar ? <MenuCriar naColuna={naColuna} aoMudarAberto={setMenuAberto}
    aoCompromisso={() => abrirCriacao('compromisso', diaSugerido)} aoEvento={() => abrirCriacao('evento', diaSugerido)} /> : undefined);

  return <Tela largura={LARGURA_LISTA} bordas={['top']}>
    <Cabecalho titulo="Agenda" mostrarMarca="celular" descricao="Seus compromissos com alunos e eventos pessoais, por dia, semana, mês ou ano. Crie, repita e cancele; o aluno vê no app os compromissos dele." acoes={largura === 0 || lateral ? undefined : menuCriar(false)} />
    <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
      {/* Uma árvore só nas duas larguras: a coluna principal (barra de filtros, grade) fica no mesmo lugar e só a lateral entra e
          sai, então cruzar o limite não remonta a barra (o painel de filtros aberto e o rascunho sobrevivem). */}
      {largura === 0 ? null : (
        <View style={lateral ? estilos.colunas : undefined}>
          {lateral ? (
            <View testID="lateral-da-agenda" style={[estilos.lateral, jeito === 'estica' ? estilos.cheio : jeito === 'gruda' ? LATERAL_FIXA : null]}>
              {menuCriar(true)}
              {/* Sem faixa vazia (08/12): o que sobra da altura da janela embaixo das agendas vira os mini meses seguintes. */}
              <MiniCalendario visao={visao} data={data} hoje={hoje} aoEscolher={escolherData} meses={mesesNoMini} esticar={jeito === 'estica'} />
              {painel}
              {atrasadas}
            </View>
          ) : null}
          <View style={estilos.principal}>
            {barra}
            {avisos}
            {conteudo}
          </View>
          {detalhesNaPagina && naPagina ? <PainelDoItemNaPagina key={naPagina.chave} item={atual(naPagina) ?? naPagina} hoje={hoje} agendas={cal.agendas}
            aoFechar={() => setNaPagina(null)} aoEditar={editarItem} aoAlterado={recarregarItens} /> : null}
        </View>
      )}
    </View>

    {lateral ? null : <Folha visivel={agendasAbertas} titulo="Agendas" aoFechar={() => setAgendasAbertas(false)}>
      <View style={estilos.painelDaFolha}>
        {painel}
        {atrasadas}
      </View>
    </Folha>}
    {permissoes.agenda ? <ItemDaAgendaAberto item={atual(aberto?.item ?? null)} ancora={aberto?.ancora} hoje={hoje} agendas={cal.agendas}
      aoFechar={() => setAberto(null)} aoEditar={editarItem} aoAlterado={recarregarItens}
      aoAbrirDetalhesNaPagina={detalhesNaPagina ? setNaPagina : undefined} /> : null}
    {podeAlterar ? <EditorDaAgenda key={editor?.vez ?? 0} visivel={editor !== null} inicial={editor?.inicial} editar={editor?.editar}
      responsaveis={cal.equipe} agendas={cal.agendas} carregados={cal.compromissosCarregados}
      aoFechar={() => setEditor(null)} aoSalvar={() => { recarregarItens(); cal.recarregarAgendas(); }} /> : null}
  </Tela>;
}

/**
 * O que vai no painel "Filtros da agenda": o responsável (D19: toda a equipe, só os meus ou um membro, nas três fontes;
 * escolha única) e, com `AGENDA_LER`, a situação dos compromissos (várias; nenhuma = sem filtro).
 */
function SeletoresDaAgenda({ filtros, aoMudar, opcoesDeResponsavel, comSituacao }: {
  filtros: FiltrosDaAgenda; aoMudar: (f: FiltrosDaAgenda) => void;
  opcoesDeResponsavel: { valor: string; rotulo: string }[]; comSituacao: boolean;
}) {
  const { situacoes } = filtros;
  return <>
    <GrupoDoPainel titulo="Identificação" primeiro>
      <UmaOpcao rotulo="Responsável" valor={filtros.responsavel} opcoes={opcoesDeResponsavel} aoMudar={(responsavel) => aoMudar({ ...filtros, responsavel })} />
    </GrupoDoPainel>
    {comSituacao ? (
      <GrupoDoPainel titulo="Situação">
        <ChipsMultiplos rotulo="Compromissos" opcoes={OPCOES_SITUACAO.map((o) => ({ ...o, tom: o.valor === 'REALIZADO' ? 'sucesso' as const : o.valor === 'FALTOU' ? 'perigo' as const : undefined }))}
          marcados={situacoes} aoMudar={(marcados) => aoMudar({ ...filtros, situacoes: marcados })} />
        {situacoes.length && situacoes.length < OPCOES_SITUACAO.length
          ? <Texto variante="pequeno">Com vários alunos, aparecem os compromissos em que algum aluno está em alguma dessas situações.</Texto> : null}
      </GrupoDoPainel>
    ) : null}
  </>;
}

/**
 * Mês e Ano: a lateral fica fixa no topo ao rolar o mês ou o ano (`jeitoDaLateral`). `position: sticky` existe no
 * react-native-web (CSS), não no tipo do React Native (o mesmo jeito do `PainelDoItemNaPagina`).
 */
const LATERAL_FIXA = (Platform.OS === 'web' ? { position: 'sticky', top: TOPO_DA_LATERAL_FIXA, zIndex: 1 } : {}) as unknown as ViewStyle;

const estilos = StyleSheet.create({
  // `flex-start`: a lateral fixa (Mês e Ano) não estica até a altura do ano; a principal estica sempre (`principal`).
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  // F20: lateral compacta (272 px, seções com 16 px entre si); o resto da largura é da grade.
  lateral: { width: LARGURA_DA_LATERAL, gap: espaco(2) },
  // Vai até a base da linha: a grade, o mês e o ano dentro dela crescem quando a lateral é a coluna mais alta.
  principal: { flex: 1, minWidth: 0, gap: espaco(2), alignSelf: 'stretch' },
  painelDaFolha: { gap: espaco(3) },
  cheio: { alignSelf: 'stretch' },
  atrasadas: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
});
