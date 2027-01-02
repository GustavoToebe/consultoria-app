import { router, useFocusEffect, type Href } from 'expo-router';
import { Lock, Pencil, Plus, Search } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { aniversariantesDosAlunos, lembretesDaCobranca, pendenciasDeCobranca } from '../../api/rotas';
import type { PendenciaDeCobranca } from '../../api/financeiroTipos';
import type { FilaDeValidacao } from '../../api/comunidadeTipos';
import type { ContagensInscricoes } from '../../api/inscricoesTipos';
import type { AvisosDeNotaNoTreino } from '../../api/avisosDeNota';
import type { PainelTreinador, RecordesDaSemana, TrocasPendentes } from '../../api/tipos';
import { alternarAgendaOculta, type RetanguloNaJanela } from '../../dominio/agendaCalendario';
import type { RascunhoDaCriacao } from '../../dominio/agendaCriacao';
import { aniversariantesDosProximosDias } from '../../dominio/aniversariosDosAlunos';
import { caminhoListaAtualizacoes } from '../../dominio/atualizacao';
import { marcarDoGoogle } from '../../dominio/googleAgenda';
import { estadoDaFonte, resumoDoInicio, type DestinoDoInicio } from '../../dominio/inicioTreinador';
import { linhasNasListasDoInicio } from '../../dominio/listasDoInicio';
import { DIAS_DOS_AVISOS } from '../../dominio/avisosDeNota';
import { resumoDaAgenda } from '../../dominio/resumoDaAgendaDoInicio';
import { botaoDoWhatsApp } from '../../dominio/lembretesDeCobranca';
import { textoDaAtualizacao } from '../../dominio/copiaDoInicio';
import { copiaDoInicio } from '../../offline/copiaDoInicio';
import {
  fichaDaCobranca, pendenciaMaisAtrasada, TEXTO_COBRANCA_JA_RESOLVIDA, TEXTO_FALHA_LEMBRETES, TEXTO_FALHA_WHATSAPP,
} from '../../dominio/pendenciasDeCobranca';
import {
  blocosParaEditar,
  blocosPermitidos,
  blocosVisiveis,
  consultasDoBloco,
  contarAlteracoes,
  definirOpcaoDoBloco,
  enderecoDoBloco,
  diasDoBlocoAniversarios,
  fonteDaConsulta,
  folhaPastasARenovar,
  folhaRecordes,
  folhaTrocas,
  FONTE_CARREGANDO,
  FRASE_INICIO_SEM_ALUNOS,
  FRASE_NENHUM_BLOCO,
  inicioSemAlunos,
  listaDaFolha,
  listaDeAlunos,
  montarBloco,
  mostrarBloco,
  motivoDoEditar,
  moverBlocoPara,
  redimensionarBloco,
  restaurarPadrao,
  type BlocoDoPainelId,
  type ConsultaDoPainel,
  type ContextoDoPainel,
  type Fonte,
  type FolhaDoPainelId,
  type OpcoesDoBloco,
  type PainelDoInicioPreferido,
  type TamanhoDoBloco,
  CONSULTA_DA_VALIDACAO,
  ENDERECO_DA_VALIDACAO,
} from '../../dominio/painelDoInicio';
import { tamanhoDoBloco } from '../../dominio/painelBlocos';
import { AVISO_DISPENSADO, CONFIRMACAO_DE_DISPENSAR } from '../../dominio/primeirosPassos';
import { CartaoInstalarPwa } from '../../pwa/CartaoInstalarPwa';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { EditorDaAgenda } from '../../treinador/agenda/EditorDaAgenda';
import { ancoraDoToque, type ItemDaAgenda } from '../../treinador/agenda/itemDaAgenda';
import { ItemDaAgendaAberto } from '../../treinador/agenda/ItemDaAgendaAberto';
import { useItensDoGoogle } from '../../treinador/googleAgenda/useGoogle';
import { BlocoAniversarios } from '../../treinador/painel/BlocoAniversarios';
import { AcoesDasNotas, CartaoNotasNoTreino, FolhaFiltroDasNotas } from '../../treinador/painel/CartaoNotasNoTreino';
import { CartaoSemRegistro } from '../../treinador/painel/CartaoSemRegistro';
import { CuidadosParaRevisar } from '../../treinador/painel/CuidadosParaRevisar';
import { telaSemRegistro } from '../../api/semRegistro';
import { treinandoAgora } from '../../api/treinoAoVivo';
import { CartaoTreinandoAgora } from '../../treinador/painel/CartaoTreinandoAgora';
import { useCarregarAoVivo } from '../../treinador/treinoAoVivo/useCarregarAoVivo';
import { enderecoDoSemRegistro } from '../../dominio/semRegistro';
import { BlocoDoPainel, CorpoDoBloco } from '../../treinador/painel/BlocoDoPainel';
import { AcoesDaAgenda, CartaoAgendaDoInicio, FolhaFiltroDaAgenda } from '../../treinador/painel/CartaoAgendaDoInicio';
import { CartaoDoTeste, useCartaoDoTeste } from '../../treinador/conta/CartaoDoTeste';
import { useDiasDoTeste, useTesteDaConsultoria } from '../../treinador/conta/testeEmCurso';
import { BlocoPrimeirosPassos } from '../../treinador/painel/BlocoPrimeirosPassos';
import { BarraDaEdicao } from '../../treinador/painel/edicao/BarraDaEdicao';
import { EdicaoDoInicio } from '../../treinador/painel/edicao/EdicaoDoInicio';
import { focarDepois, ID_DO_EDITAR, idDaEdicao } from '../../treinador/painel/edicao/tipos';
import { FolhaDoPainel } from '../../treinador/painel/FolhaDoPainel';
import { colunasDaGrade, linhasDaGrade } from '../../treinador/painel/grade';
import { ProximoPasso, type ProximoPassoDaTela } from '../../treinador/painel/ProximoPasso';
import { useAgendaDoInicio } from '../../treinador/painel/useAgendaDoInicio';
import { useFontesDoPainel } from '../../treinador/painel/useFontesDoPainel';
import { usePrimeirosPassos } from '../../treinador/painel/usePrimeirosPassos';
import { CartaoContasAPagar } from '../../treinador/financeiro/CartaoContasAPagar';
import { Botao } from '../../ui/Botao';
import { useBuscaGlobal } from '../../ui/BuscaGlobal';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, Vazio } from '../../ui/Estados';
import { useAviso } from '../../ui/Aviso';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { IconeBotao } from '../../ui/IconeBotao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Permitido } from '../../ui/Permitido';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** Próximo passo da consultoria ainda sem alunos (o `inicioTreinador` não fala disso: só conta pendências). */
const PASSO_SEM_ALUNOS = { texto: 'Nenhum aluno ainda. Cadastre o primeiro para começar.', acao: 'Cadastrar aluno' };

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ehNumero = (v: unknown): v is number => numero(v) !== null;
const dadosDe = <T,>(f: Fonte<T>): T | null => (f.situacao === 'pronta' ? f.dados : null);

/**
 * Usuários cuja consultoria estava sem alunos na última resposta do painel. Na web o Início é desmontado ao abrir outra
 * tela, e a volta (do "Cadastrar aluno", por exemplo) não deve buscar de novo os blocos que não aparecem. Se a consultoria
 * ganhou alunos nesse meio-tempo, os blocos saem logo depois da resposta do painel.
 */
const SEM_ALUNOS_DA_ULTIMA_VEZ = new Set<string>();

/**
 * Início do treinador (passos 8 e 9 de `docs/planos/atualizacao-visual-app-full.md`, D7 a D9): os Primeiros passos no
 * topo enquanto abertos (fora do "Editar"), ou o Próximo passo; embaixo o painel em blocos, em grade de até 4 colunas
 * (1 no celular), cada bloco com o próprio Todos/Meus, atualizar e abrir. Os cartões só têm contagens; as listas com nomes
 * abrem numa `Folha` e, na tela alta e larga, os primeiros nomes aparecem dentro de quatro blocos (`dominio/listasDoInicio`). As regras moram em `dominio/painelDoInicio.ts` e `dominio/primeirosPassos.ts`.
 */
export default function InicioTreinador() {
  const hoje = useHojeEmBrasilia();
  const { usuario, perfilEquipe, pode, pagamentosHabilitados, retornoHabilitado, regrasAtencaoHabilitada, contratosHabilitados, offline } = useSessao();
  const { preferencias, preferenciasLidas, escolherPreferencia, fatorTexto } = useTema();
  const unidade = useUnidadeDeCarga();
  const ctx: ContextoDoPainel = useMemo(() => ({ pode, pagamentosHabilitados, retornoHabilitado, regrasAtencaoHabilitada: !!regrasAtencaoHabilitada }),
    [pode, pagamentosHabilitados, retornoHabilitado, regrasAtencaoHabilitada]);
  const administrador = !!perfilEquipe?.acessoTotal;
  // Padrão do Todos/Meus, como no Início antigo: quem tem acesso total vê todos; o membro, os seus. A escolha de cada
  // bloco fica nas preferências do aparelho (`painelDoInicio.meus`), junto da ordem do "Editar".
  const padraoMeus = !administrador;
  const pref = preferencias.painelDoInicio;
  // Modo de edição: o rascunho do painel (`null` = fora da edição). Em edição a grade, as consultas e as opções seguem o
  // rascunho: o bloco que volta busca o dado dele e o "Mostrar aniversários de" muda a lista na hora.
  const [rascunho, setRascunho] = useState<PainelDoInicioPreferido | null>(null);
  const editando = rascunho !== null;
  const [editor, setEditor] = useState<{ editar?: ItemDaAgenda; data?: string; copia?: RascunhoDaCriacao } | null>(null);
  // Volta ao app: os blocos buscam de novo, calados (`ui/useCarregar`), menos com algo aberto para editar.
  const aoVoltar = !editando && !editor;
  const painel = rascunho ?? pref;
  const meusDe = useCallback((id: BlocoDoPainelId) => painel.meus[id] ?? padraoMeus, [painel.meus, padraoMeus]);
  const dias = preferencias.diasSemRegistro;
  const diasDoAniversario = diasDoBlocoAniversarios(painel);
  const usuarioId = usuario?.id ?? null;
  // A grade mede a largura do painel (menu aberto ou recolhido). Tela alta e larga (D7 de 08/12): os blocos com lista ganham os
  // primeiros nomes, pela altura da janela (nunca pela altura medida dos blocos); nas outras, 0 e nada muda.
  const { largura, faixa, aoMedir } = useFaixaDeLargura();
  const colunas = colunasDaGrade(largura, fatorTexto, faixa);
  const { width: larguraDaJanela, height: alturaDaJanela } = useWindowDimensions();
  const linhas = useMemo(() => linhasNasListasDoInicio({ alturaVisivel: alturaDaJanela, colunas, fatorTexto }), [alturaDaJanela, colunas, fatorTexto]);
  // O "Período" das Notas para ver vale enquanto o Início está aberto.
  const [diasDasNotas, setDiasDasNotas] = useState(DIAS_DOS_AVISOS);
  const [filtroDasNotas, setFiltroDasNotas] = useState(false);
  const opcoes = useCallback((id: BlocoDoPainelId): OpcoesDoBloco => ({ meus: meusDe(id), dias, graficos: preferencias.graficos, hoje, usuarioId, diasDoAniversario, diasDasNotas, linhas }),
    [meusDe, dias, preferencias.graficos, hoje, usuarioId, diasDoAniversario, diasDasNotas, linhas]);
  const permitidos = blocosPermitidos(ctx, pref);
  const visiveis = blocosVisiveis(ctx, painel);
  const verPainel = pode('PAINEL_VER');

  // ---- Primeiros passos: a própria consulta e o que ficou guardado no aparelho ----
  // No teste grátis o cartão do teste é o único guia; o bloco dos Primeiros passos volta depois de assinar.
  const relogioDoTeste = useTesteDaConsultoria();
  const diasDoTeste = useDiasDoTeste(relogioDoTeste);
  const cartaoDoTeste = useCartaoDoTeste(diasDoTeste > 0);
  const primeirosPassos = usePrimeirosPassos(diasDoTeste === 0, aoVoltar);

  // ---- Consultas: as dos blocos visíveis, o painel de Todos (Início sem alunos) e as do Próximo passo ----
  const painelTodos: ConsultaDoPainel = useMemo(() => ({ fonte: 'painel', meus: false, dias }), [dias]);
  const painelPadrao: ConsultaDoPainel = useMemo(() => ({ fonte: 'painel', meus: padraoMeus, dias }), [padraoMeus, dias]);
  const interessadosPadrao: ConsultaDoPainel = useMemo(() => ({ fonte: 'interessados', meus: padraoMeus }), [padraoMeus]);
  const verInteressados = pode('INSCRICAO_LER');
  const trocasPadrao: ConsultaDoPainel = useMemo(() => ({ fonte: 'trocas', meus: padraoMeus }), [padraoMeus]);
  const verTrocas = verPainel && pode('REGISTRO_LER');
  const verValidacao = pode('COMUNIDADE_MODERAR');
  const porBloco = useMemo(() => new Map(visiveis.map((id) => [id, consultasDoBloco(id, ctx, opcoes(id))])), [visiveis, ctx, opcoes]);
  // Consultoria que já se sabe sem alunos (última resposta do painel de Todos): os blocos não aparecem, então as consultas
  // deles não saem. Sem essa resposta saem junto com o painel, para o Início comum não esperar uma volta a mais. Antes de ler
  // as preferências do aparelho a lista de visíveis é a de fábrica: esperar a leitura evita buscar o bloco que a pessoa ocultou.
  const [semAlunosSabido, setSemAlunosSabido] = useState(() => !!usuarioId && SEM_ALUNOS_DA_ULTIMA_VEZ.has(usuarioId));
  const consultas = useMemo(() => [
    ...(verPainel ? [painelTodos, painelPadrao] : []),
    ...(verInteressados ? [interessadosPadrao] : []),
    ...(verTrocas ? [trocasPadrao] : []),
    ...(verValidacao ? [CONSULTA_DA_VALIDACAO] : []),
    ...(semAlunosSabido || !preferenciasLidas ? [] : [...porBloco.values()].flat()),
  ], [verPainel, painelTodos, painelPadrao, verInteressados, interessadosPadrao, verTrocas, trocasPadrao, verValidacao, porBloco, semAlunosSabido, preferenciasLidas]);
  const { fonte, dadosDeOutraChave, fontesDe, recarregar, atualizadoEm: painelEm } = useFontesDoPainel(consultas, aoVoltar);

  // ---- Aniversários: consulta própria (fora das vagas), só com o bloco na grade (ALUNO_LER e não oculto) e depois de ler
  // o aparelho (a janela e o Todos/Meus são do bloco: sem esperar, sairia um pedido com os de fábrica). Só nome e dia/mês.
  const meusDoAniversario = meusDe('aniversarios');
  const chaveDoAniversario = visiveis.includes('aniversarios') && preferenciasLidas && !semAlunosSabido
    ? `inicio:aniversarios:${diasDoAniversario}:${meusDoAniversario}` : null;
  const carregarAniversarios = useCarregar(chaveDoAniversario, () => aniversariantesDosAlunos(diasDoAniversario, meusDoAniversario), { aoVoltar, copia: copiaDoInicio });
  const recarregarAniversarios = carregarAniversarios.recarregar;
  const fonteDoAniversario = chaveDoAniversario ? fonteDaConsulta(carregarAniversarios) : FONTE_CARREGANDO;
  const aniversariantes = useMemo(
    () => aniversariantesDosProximosDias(carregarAniversarios.dados ?? [], hoje, diasDoAniversario),
    [carregarAniversarios.dados, hoje, diasDoAniversario],
  );

  // ---- Sem registro: a lista inteira (`GET /painel/sem-registro`, a mesma regra do número do `/painel`), só com o bloco na grade.
  const meusDoSemRegistro = meusDe('semRegistro');
  const chaveDoSemRegistro = visiveis.includes('semRegistro') && preferenciasLidas && !semAlunosSabido
    ? `inicio:sem-registro:${meusDoSemRegistro}:${dias}` : null;
  const carregarSemRegistro = useCarregar(chaveDoSemRegistro, () => telaSemRegistro(meusDoSemRegistro, dias), { aoVoltar, copia: copiaDoInicio });
  const recarregarSemRegistro = carregarSemRegistro.recarregar;
  const fonteDoSemRegistro = chaveDoSemRegistro ? fonteDaConsulta(carregarSemRegistro) : FONTE_CARREGANDO;

  // ---- Treinando agora: consulta própria, renovada a cada 30 s só com o Início à vista e o bloco na grade.
  const meusDoTreinando = meusDe('treinando');
  const chaveDoTreinando = visiveis.includes('treinando') && preferenciasLidas && !semAlunosSabido
    ? `inicio:treinando:${meusDoTreinando}` : null;
  const treinando = useCarregarAoVivo(chaveDoTreinando, () => treinandoAgora(meusDoTreinando));
  const recarregarTreinando = treinando.recarregar;
  const fonteDoTreinando: Fonte<unknown> = treinando.dados ? { situacao: 'pronta', dados: null } : treinando.erro ? { situacao: 'falhou' } : FONTE_CARREGANDO;

  // ---- Agenda: consulta própria (compromissos, eventos e aniversariantes do mês e dos próximos 30 dias), só com o bloco na
  // grade e depois de ler o aparelho (o Todos/Meus e as agendas escondidas moram lá).
  const meusDaAgenda = meusDe('agenda');
  const agendaDoInicio = useAgendaDoInicio({
    ligada: visiveis.includes('agenda') && preferenciasLidas && !semAlunosSabido,
    hoje, meus: meusDaAgenda, usuarioId, verAniversarios: pode('ALUNO_LER'), ocultasGravadas: preferencias.agendasOcultas, aoVoltar,
  });
  const recarregarAgenda = agendaDoInicio.recarregar;
  const google = useItensDoGoogle();
  const comOGoogle = (item: ItemDaAgenda) => (item.origem === 'ANIVERSARIO' ? item : marcarDoGoogle([item], google.itens)[0]);
  const fonteDaAgenda: Fonte<unknown> = agendaDoInicio.situacao === 'carregando' ? FONTE_CARREGANDO : { situacao: 'pronta', dados: null };
  const [filtroDaAgenda, setFiltroDaAgenda] = useState(false);
  const [itemAberto, setItemAberto] = useState<{ item: ItemDaAgenda; ancora: RetanguloNaJanela | null } | null>(null);
  const podeCriarNaAgenda = pode('AGENDA_ALTERAR');
  const abrirItemDaAgenda = (item: ItemDaAgenda, origem: HTMLElement | null) => setItemAberto({ item, ancora: ancoraDoToque(origem, larguraDaJanela) });
  // ---- Pendências de cobrança (Próximo passo): consulta própria, só com o Financeiro ligado e as duas permissões da rota.
  // Falha ou 503 escondem só estas pendências; o resto do Início segue.
  const verCobrancas = pagamentosHabilitados && pode('FINANCEIRO_LER') && pode('ALUNO_LER') && !semAlunosSabido;
  const carregarCobrancas = useCarregar(verCobrancas ? `inicio:pendencias-cobranca:${padraoMeus}` : null, () => pendenciasDeCobranca(padraoMeus), { aoVoltar, copia: copiaDoInicio });
  const recarregarCobrancas = carregarCobrancas.recarregar;
  const fonteCobrancas = verCobrancas ? fonteDaConsulta(carregarCobrancas) : FONTE_CARREGANDO;
  const itensDeCobranca = fonteCobrancas.situacao === 'pronta' && Array.isArray(fonteCobrancas.dados.itens) ? fonteCobrancas.dados.itens : null;
  const { avisar } = useAviso();
  const [abrindoWhatsApp, setAbrindoWhatsApp] = useState(false);
  // A mensagem pronta só é buscada no toque. Abre fora do app, sem token; nada é registrado como enviado.
  const cobrarPeloWhatsApp = async (p: PendenciaDeCobranca) => {
    if (abrindoWhatsApp) return;
    setAbrindoWhatsApp(true);
    try {
      const botao = botaoDoWhatsApp(await lembretesDaCobranca(p.cobrancaId));
      if (!botao) {
        avisar(TEXTO_COBRANCA_JA_RESOLVIDA, 'atencao');
        recarregarCobrancas();
      } else if (!botao.link) {
        avisar(botao.motivo ?? TEXTO_FALHA_LEMBRETES, 'atencao');
      } else {
        await Linking.openURL(botao.link).catch(() => avisar(TEXTO_FALHA_WHATSAPP, 'perigo'));
      }
    } catch {
      avisar(TEXTO_FALHA_LEMBRETES, 'perigo');
    } finally {
      setAbrindoWhatsApp(false);
    }
  };

  // Ao voltar para a tela (não na primeira vez), recarrega tudo e relê o aparelho: cadastrou o aluno ou ligou o link e voltou.
  const consultasAtuais = useRef(consultas);
  useEffect(() => {
    consultasAtuais.current = consultas;
  });
  const primeiroFoco = useRef(true);
  const recarregarPassos = primeirosPassos.recarregar;
  const recarregarCartaoDoTeste = cartaoDoTeste.recarregar;
  const recarregarTudo = useCallback(() => {
    recarregar(consultasAtuais.current);
    recarregarAniversarios();
    recarregarAgenda();
    recarregarCobrancas();
    recarregarSemRegistro();
    recarregarTreinando();
    recarregarPassos();
    recarregarCartaoDoTeste();
  }, [recarregar, recarregarAniversarios, recarregarAgenda, recarregarCobrancas, recarregarSemRegistro, recarregarTreinando, recarregarPassos, recarregarCartaoDoTeste]);
  useFocusEffect(useCallback(() => {
    if (primeiroFoco.current) {
      primeiroFoco.current = false;
      return;
    }
    recarregarTudo();
  }, [recarregarTudo]));

  const fonteTodos = fonte<PainelTreinador>(painelTodos);
  const dadosTodos = dadosDe(fonteTodos);
  const semAlunos = inicioSemAlunos(dadosTodos);
  // Ajuste durante o render (padrão do React para estado derivado de outro): só com dado, então a recarga não pisca.
  if (dadosTodos && semAlunos !== semAlunosSabido) setSemAlunosSabido(semAlunos);
  // Painel de Todos falhou com a consultoria lembrada sem alunos: as consultas dos blocos voltam a sair, senão os blocos
  // ficariam em "carregando" para sempre (a vaga deles nunca ligaria) e o Atualizar não buscaria nada.
  if (!dadosTodos && fonteTodos.situacao === 'falhou' && semAlunosSabido) setSemAlunosSabido(false);
  useEffect(() => {
    if (!usuarioId || !dadosTodos) return;
    if (semAlunos) SEM_ALUNOS_DA_ULTIMA_VEZ.add(usuarioId);
    else SEM_ALUNOS_DA_ULTIMA_VEZ.delete(usuarioId);
  }, [usuarioId, dadosTodos, semAlunos]);
  const fontePadrao = fonte<PainelTreinador>(painelPadrao);
  const padrao = dadosDe(fontePadrao);
  const interessados = verInteressados ? dadosDe(fonte<ContagensInscricoes>(interessadosPadrao)) : null;
  const fonteTrocas = fonte<TrocasPendentes>(trocasPadrao);
  const trocas = verTrocas ? dadosDe(fonteTrocas) : null;
  const fonteValidacao = fonte<FilaDeValidacao>(CONSULTA_DA_VALIDACAO);
  const validacao = verValidacao ? dadosDe(fonteValidacao) : null;

  // ---- Folhas ----
  const [folhaAberta, setFolhaAberta] = useState<{ id: FolhaDoPainelId; meus: boolean } | null>(null);
  const [confirmarDispensa, setConfirmarDispensa] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  // ---- Próximo passo (as mesmas pendências e permissões do Início antigo, no escopo padrão) ----
  const irPara = (destino: DestinoDoInicio, cobranca?: PendenciaDeCobranca) => {
    if (destino === 'COBRAR_WHATSAPP' && cobranca) return void cobrarPeloWhatsApp(cobranca);
    if (destino === 'COBRANCA_ATRASADA' && cobranca) return router.push(fichaDaCobranca(cobranca) as Href);
    if (destino === 'TROCAS') return setFolhaAberta({ id: 'trocas', meus: padraoMeus });
    // Convite é por aluno (ficha › Acesso ao app): a lista já filtrada por "Sem acesso" é onde o treinador convida (sem convite em lote).
    if (destino === 'VALIDAR_VIDEOS') return router.push(ENDERECO_DA_VALIDACAO as Href);
    if (destino === 'SEM_ACESSO') return router.push(listaDeAlunos(padraoMeus, 'acesso=SEM') as Href);
    if (!padrao) return;
    if (destino === 'PARA_REVISAR' || destino === 'ATRASADAS') router.push(caminhoListaAtualizacoes(destino, padraoMeus));
    else if (destino === 'INTERESSADOS') router.push((padraoMeus ? '/treinador/interessados?situacao=NOVA&meus=true' : '/treinador/interessados?situacao=NOVA') as Href);
    else if (destino === 'RETORNOS') router.push((padraoMeus ? '/treinador/interessados?retornos=ATE_HOJE&meus=true' : '/treinador/interessados?retornos=ATE_HOJE') as Href);
    else if (destino === 'PLANOS_TERMINANDO' && padrao.planosTerminando[0]) router.push(`/treinador/alunos/${padrao.planosTerminando[0].aluno.id}`);
    else if (destino === 'SEM_REGISTRO') router.push(enderecoDoSemRegistro(padraoMeus) as Href);
  };
  const verAtualizacoes = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  let proximo: ProximoPassoDaTela | null = null;
  if (semAlunos && pode('ALUNO_ALTERAR')) {
    proximo = { texto: PASSO_SEM_ALUNOS.texto, acao: { rotulo: PASSO_SEM_ALUNOS.acao, aoTocar: () => router.push('/treinador/alunos/novo') } };
  } else {
    // D9: "em dia" só com todas as fontes consultadas com sucesso (cada uma diz se faltou acesso, falhou ou carrega).
    const sitPadrao = fontePadrao.situacao;
    const lido = !!padrao;
    const r = resumoDoInicio({
      semAcesso: lido && pode('ALUNO_CONVITE') ? numero(padrao.alunosSemAcesso) : null,
      paraRevisar: verAtualizacoes && lido ? padrao.atualizacoesParaRevisar : null,
      paraValidar: validacao?.total ?? null,
      atrasadas: verAtualizacoes && lido ? padrao.atualizacoesAtrasadas : null,
      interessadosNovos: interessados ? numero(interessados.porSituacao?.NOVA) : null,
      retornosAtrasados: interessados?.retornosAtrasados ?? null,
      retornosHoje: interessados?.retornosHoje ?? null,
      planosTerminando: lido && pode('TREINO_LER') ? padrao.planosTerminando?.length ?? null : null,
      // O total sem o teto de 20, o mesmo número do cartão e da Folha.
      semRegistro: lido && pode('REGISTRO_LER') ? padrao.alunosSemRegistroTotal ?? null : null,
      diasSemRegistro: dias,
      trocas: trocas?.total ?? null,
      cobranca: pendenciaMaisAtrasada(itensDeCobranca),
    }, {
      atualizacoes: estadoDaFonte(verPainel && verAtualizacoes, sitPadrao, lido && ehNumero(padrao.atualizacoesParaRevisar) && ehNumero(padrao.atualizacoesAtrasadas)),
      interessados: estadoDaFonte(verInteressados, fonte<ContagensInscricoes>(interessadosPadrao).situacao,
        !!interessados && ehNumero(interessados.retornosAtrasados) && ehNumero(interessados.retornosHoje) && ehNumero(interessados.porSituacao?.NOVA)),
      planosTerminando: estadoDaFonte(verPainel && pode('TREINO_LER'), sitPadrao, lido && Array.isArray(padrao.planosTerminando)),
      semRegistro: estadoDaFonte(verPainel && pode('REGISTRO_LER'), sitPadrao, lido && ehNumero(padrao.alunosSemRegistroTotal)),
      trocas: estadoDaFonte(verTrocas, fonteTrocas.situacao, !!trocas && ehNumero(trocas.total)),
      ...(verValidacao && fonteValidacao.situacao !== 'desligada'
        ? { paraValidar: estadoDaFonte(true, fonteValidacao.situacao, !!validacao && ehNumero(validacao.total)) } : {}),
      // Sem permissão ou com o Financeiro desligado (503) a fonte não entra: não tira o "Tudo em dia" de quem não cobra.
      ...(verCobrancas && fonteCobrancas.situacao !== 'desligada'
        ? { cobrancas: estadoDaFonte(true, fonteCobrancas.situacao, !!itensDeCobranca) } : {}),
    });
    if (r.tipo === 'pendencia') {
      const p = r.passo;
      // Atraso em `perigo`, como o indicador: os retornos só são atraso quando os atrasados vêm antes dos de hoje.
      const atraso = p.destino === 'ATRASADAS' || p.destino === 'COBRAR_WHATSAPP' || p.destino === 'COBRANCA_ATRASADA'
        || (p.destino === 'RETORNOS' && !!interessados?.retornosAtrasados);
      const carregando = p.destino === 'COBRAR_WHATSAPP' && abrindoWhatsApp;
      proximo = { texto: p.texto, acao: { rotulo: p.acao, aoTocar: () => irPara(p.destino, p.cobranca), carregando }, atraso, aviso: r.aviso };
    } else if (r.tipo !== 'carregando') {
      const tentarDeNovo = () => {
        recarregar(consultas);
        recarregarCobrancas();
      };
      proximo = { texto: r.texto, acao: r.tipo === 'parcial' && r.tentarDeNovo ? { rotulo: 'Tentar de novo', aoTocar: tentarDeNovo } : null };
    }
  }

  // Os Primeiros passos com um passo que já dá para fazer ocupam o lugar do Próximo passo (um botão principal só); enquanto
  // carregam, nenhum dos dois aparece.
  const { passos } = primeirosPassos;
  // No teste, só some quando repetiria o cartão ("Cadastre o primeiro aluno"): as pendências do dia continuam aparecendo.
  const semProximoPasso = primeirosPassos.situacao === 'carregando' || !!passos?.proximo
    || cartaoDoTeste.carregando || (semAlunos && !!cartaoDoTeste.passos?.some((p) => p.destino));

  // ---- Grade ----
  const blocos = visiveis
    .map((id) => montarBloco(id, ctx, {
      ...opcoes(id),
      agendasEscondidas: id === 'agenda' ? agendaDoInicio.escondidas : 0,
      fontes: id === 'treinando' ? { treinando: fonteDoTreinando } : id === 'aniversarios' ? { aniversarios: fonteDoAniversario } : id === 'agenda' ? { agenda: fonteDaAgenda } : fontesDe(porBloco.get(id) ?? []),
    }))
    .filter((b): b is NonNullable<typeof b> => b !== null);
  const porId = new Map(blocos.map((b) => [b.id, b]));
  // Linhas como na edição (08/12): o tamanho P/M/G vale e os blocos da linha têm a mesma altura.
  const linhasDoInicio = linhasDaGrade(blocos.map((b) => b.id), colunas, painel.tamanhos);
  const esperandoTodos = verPainel && fonteTodos.situacao === 'carregando';

  const aoAtualizarBloco = (id: BlocoDoPainelId) => {
    if (id === 'treinando') recarregarTreinando();
    if (id === 'semRegistro') recarregarSemRegistro();
    if (id === 'agenda') recarregarAgenda();
    return id === 'aniversarios' ? recarregarAniversarios() : recarregar(porBloco.get(id) ?? []);
  };
  /** Corpo próprio do bloco sem cartões (Aniversários, Agenda e Notas para ver), no tamanho que vale (na edição, o da prévia). */
  const corpoProprio = (id: BlocoDoPainelId, tamanho: TamanhoDoBloco) => {
    if (id === 'treinando') return treinando.dados ? <CartaoTreinandoAgora dados={treinando.dados} semAtualizacao={treinando.semAtualizacao} /> : null;
    if (id === 'aniversarios') {
      return (
        <BlocoAniversarios aniversariantes={aniversariantes} tamanho={tamanho} dias={diasDoAniversario} hoje={hoje}
          aoAbrirFicha={(alunoId) => router.push(`/treinador/alunos/${alunoId}`)} />
      );
    }
    if (id === 'agenda') {
      return (
        <CartaoAgendaDoInicio agenda={agendaDoInicio} podeCriar={podeCriarNaAgenda} hoje={hoje} meus={meusDaAgenda}
          resumo={resumoDaAgenda({ fontes: fontesDe(porBloco.get('agenda') ?? []), meus: meusDaAgenda, verContratos: contratosHabilitados && pode('CONTRATO_LER') })}
          aoCriar={(data) => setEditor({ data })} aoAbrirItem={abrirItemDaAgenda} aoTentarDeNovo={() => aoAtualizarBloco('agenda')} />
      );
    }
    if (id === 'semRegistro') {
      return (
        <CartaoSemRegistro fonte={fonteDoSemRegistro} tamanho={tamanho} dias={dias} hoje={hoje} linhas={linhas}
          aoVerTodos={() => router.push(enderecoDoSemRegistro(meusDoSemRegistro) as Href)} aoTentarDeNovo={recarregarSemRegistro} />
      );
    }
    if (id === 'notas') {
      const consulta = porBloco.get('notas') ?? [];
      return (
        <CartaoNotasNoTreino fonte={consulta[0] ? fonte<AvisosDeNotaNoTreino>(consulta[0]) : FONTE_CARREGANDO} dias={diasDasNotas} hoje={hoje}
          aoAtualizar={() => recarregar(consulta)} />
      );
    }
    return null;
  };
  /** Na edição, o conteúdo de verdade do bloco, sem a faixa (a barra de controles já traz o nome). */
  const conteudoNaEdicao = (id: BlocoDoPainelId, tamanho: TamanhoDoBloco) => {
    const bloco = porId.get(id);
    if (!bloco) return null;
    return (
      <CorpoDoBloco bloco={bloco} aoAtualizar={() => aoAtualizarBloco(id)} aoAbrirFolha={(folha) => setFolhaAberta({ id: folha, meus: bloco.meus })}>
        {corpoProprio(id, tamanho)}
      </CorpoDoBloco>
    );
  };

  const folha = (() => {
    if (!folhaAberta) return null;
    const { id, meus } = folhaAberta;
    const paraAFolha = <T,>(c: ConsultaDoPainel): Fonte<T> => (dadosDeOutraChave(c) ? FONTE_CARREGANDO : fonte<T>(c));
    if (id === 'recordes') {
      const consulta = { fonte: 'recordes', meus } as const;
      return {
        titulo: 'Recordes dos últimos 7 dias',
        ...listaDaFolha(paraAFolha<RecordesDaSemana>(consulta), (r) =>
          Array.isArray(r.series) ? folhaRecordes(r, { meus, hoje, unidade }) : null),
      };
    }
    if (id === 'trocas') {
      return {
        titulo: 'Trocas para ver',
        ...listaDaFolha(paraAFolha<TrocasPendentes>({ fonte: 'trocas', meus }), (r) =>
          Array.isArray(r.trocas) ? folhaTrocas(r, { meus, hoje }) : null),
      };
    }
    const consultaPainel = { fonte: 'painel', meus, dias } as const;
    const fontePainel = paraAFolha<PainelTreinador>(consultaPainel);
    return {
      titulo: 'A renovar em 7 dias',
      ...listaDaFolha(fontePainel, (p) => (Array.isArray(p.pastasParaRenovar) ? folhaPastasARenovar(p, { meus, hoje }) : null)),
    };
  })();

  const datas = [painelEm, carregarAniversarios.em, carregarSemRegistro.em, carregarCobrancas.em].filter(ehNumero);
  const atualizado = datas.length ? textoDaAtualizacao(Math.min(...datas), hoje) : null;

  const busca = useBuscaGlobal();
  const motivoEditar = motivoDoEditar(semAlunos);
  const acoes = (
    <>
      <Permitido codigo="ALUNO_ALTERAR"><Botao rotulo="Novo aluno" tipo="acao" Icone={Plus} aoTocar={() => router.push('/treinador/alunos/novo')} /></Permitido>
      {permitidos.length ? (
        <View nativeID={ID_DO_EDITAR}>
          <Botao rotulo="Editar" rotuloAcessivel="Editar os blocos do Início" tipo="secundario" Icone={Pencil}
            desabilitado={!!motivoEditar} motivo={motivoEditar}
            aoTocar={() => {
              setRascunho(pref);
              const primeiro = blocosVisiveis(ctx, pref)[0];
              focarDepois(primeiro ? [idDaEdicao(primeiro, 'bloco')] : permitidos.map((id) => idDaEdicao(id, 'adicionar')));
            }} />
        </View>
      ) : null}
      {/* No celular não há menu lateral: a lupa daqui abre a mesma busca (alunos, telas e ações) sem passar pelo Perfil (31/12). */}
      {busca && larguraDaJanela < LARGURA_MENU_LATERAL ? <IconeBotao Icone={Search} moldura rotulo={pode('ALUNO_LER') ? 'Buscar alunos e telas' : 'Buscar telas'} aoTocar={busca.abrir} /> : null}
    </>
  );

  // Salvar sem alteração só fecha a edição; a barra de baixo diz quantas há. Sair da tela com alteração pergunta.
  const alteracoes = rascunho ? contarAlteracoes(pref, rascunho) : 0;
  useGuardaDeSaida(alteracoes > 0, undefined, { nome: 'Início', alteracoes });
  const mudar = (f: (r: PainelDoInicioPreferido) => PainelDoInicioPreferido) => setRascunho((r) => (r ? f(r) : r));
  const fecharEdicao = () => {
    setRascunho(null);
    focarDepois([ID_DO_EDITAR]);
  };

  return (
    <View style={estilos.raiz}>
      <Tela bordas={['top']} largura={LARGURA_LISTA}>
        <Cabecalho titulo="Início" mostrarMarca="celular"
          subtitulo={editando ? undefined : `Olá, ${usuario?.nome ?? ''}.`}
          descricao={editando ? 'As alterações ficam salvas neste aparelho.'
            : 'O que pede atenção na consultoria hoje, em blocos com números e pendências. Toque num cartão para abrir a lista já filtrada; em Editar, escolha e ordene os blocos.'}
          acoes={editando ? undefined : acoes} />

        {offline ? (
          <Alerta tom="atencao" titulo="Sem internet." texto="Os números podem estar desatualizados.">
            <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={recarregarTudo} />
          </Alerta>
        ) : null}
        {aviso ? <Alerta tom="sucesso" texto={aviso} /> : null}
        {atualizado && !editando ? <Texto variante="pequeno" cor="suave">{atualizado}</Texto> : null}

        {!editando && relogioDoTeste && diasDoTeste > 0 ? (
          <CartaoDoTeste relogio={relogioDoTeste} dias={diasDoTeste} passos={cartaoDoTeste.passos} alunos={cartaoDoTeste.alunos} aoAbrir={primeirosPassos.aoAbrir} />
        ) : null}
        {!editando && passos ? (
          <BlocoPrimeirosPassos passos={passos} aoAbrir={primeirosPassos.aoAbrir} aoConferir={primeirosPassos.conferir} conferindo={primeirosPassos.conferindo}
            aoDispensar={passos.concluido ? primeirosPassos.dispensar : () => setConfirmarDispensa(true)} />
        ) : null}
        {!editando && proximo && !semProximoPasso ? <ProximoPasso passo={proximo} /> : null}
        {!editando && !semAlunosSabido ? <CartaoContasAPagar /> : null}
        {/* Só na web, enquanto houver como instalar e sem o "Agora não" dos últimos 30 dias. */}
        {!editando ? <CartaoInstalarPwa onde="inicio" /> : null}

        <View onLayout={aoMedir} style={estilos.painel}>
          {rascunho ? (
            <EdicaoDoInicio itens={blocosParaEditar(ctx, rascunho)} colunas={colunas}
              renderConteudo={conteudoNaEdicao}
              aoMover={(id, destino) => mudar((r) => moverBlocoPara(r, id, destino, blocosVisiveis(ctx, r)))}
              aoMudarTamanho={(id, t) => mudar((r) => redimensionarBloco(r, id, t))}
              aoOcultar={(id) => mudar((r) => mostrarBloco(r, id, false))}
              // `mostrarBloco` só o tira dos ocultos (voltaria ao lugar antigo): o bloco adicionado entra no fim da grade.
              aoAdicionar={(id) => mudar((r) => {
                const m = mostrarBloco(r, id, true);
                const v = blocosVisiveis(ctx, m);
                return moverBlocoPara(m, id, v.length - 1, v);
              })}
              aoMudarOpcao={(id, chave, valor) => mudar((r) => definirOpcaoDoBloco(r, id, chave, valor))} />
          ) : !verPainel && permitidos.length === 0 ? (
            <Vazio Icone={Lock} titulo="Sem números para o seu perfil" texto="O seu perfil não vê os blocos do Início. Peça a um administrador da consultoria." />
          ) : esperandoTodos ? (
            <Esqueleto texto="Carregando o Início" cartoes={2} />
          ) : semAlunos ? (
            <Texto variante="suave">{FRASE_INICIO_SEM_ALUNOS}</Texto>
          ) : blocos.length === 0 ? (
            <Texto variante="suave">{FRASE_NENHUM_BLOCO}</Texto>
          ) : (
            linhasDoInicio.map((linha, i) => (
              // Chave pela posição: mudar a arrumação não recria os blocos da linha.
              <View key={`linha:${i}`} style={estilos.linha}>
                {linha.map((c) => {
                  const bloco = porId.get(c.id);
                  if (!bloco) return null;
                  return (
                    <View key={c.id} testID={`bloco-do-inicio-${c.id}`} style={{ flex: c.colunas, flexBasis: 0, minWidth: 0 }}>
                      <BlocoDoPainel bloco={bloco} style={estilos.bloco}
                        aoAtualizar={() => aoAtualizarBloco(c.id)}
                        aoAlternarFiltro={() => escolherPreferencia({ painelDoInicio: { ...pref, meus: { ...pref.meus, [c.id]: !meusDe(c.id) } } })}
                        acoes={c.id === 'agenda' ? (
                          <AcoesDaAgenda podeCriar={podeCriarNaAgenda} abrir={enderecoDoBloco('agenda', meusDaAgenda)} rotuloDoFiltro={bloco.rotuloDoFiltro}
                            filtrosAtivos={bloco.filtrosAtivos ?? 0} aoCriar={() => setEditor({})} aoFiltrar={() => setFiltroDaAgenda(true)} />
                        ) : c.id === 'notas' ? (
                          <AcoesDasNotas rotuloDoFiltro={bloco.rotuloDoFiltro} filtrosAtivos={bloco.filtrosAtivos ?? 0}
                            aoAtualizar={() => aoAtualizarBloco(c.id)} aoFiltrar={() => setFiltroDasNotas(true)} />
                        ) : undefined}
                        aoAbrirFolha={(folhaId) => setFolhaAberta({ id: folhaId, meus: bloco.meus })}>
                        {corpoProprio(c.id, tamanhoDoBloco(c.id, painel.tamanhos))}
                      </BlocoDoPainel>
                    </View>
                  );
                })}
              </View>
            ))
          )}
          {rascunho ? null : <CuidadosParaRevisar />}
        </View>

        {folhaAberta && folha ? (
          <FolhaDoPainel titulo={folha.titulo} situacao={folha.situacao} folha={folha.dados} aoFechar={() => setFolhaAberta(null)}
 />
        ) : null}
        <FolhaFiltroDaAgenda visivel={filtroDaAgenda} meus={meusDaAgenda} agendas={agendaDoInicio.filtro} pessoais={agendaDoInicio.pessoais}
          carregando={agendaDoInicio.agendasCarregando} aoFechar={() => setFiltroDaAgenda(false)}
          aoMudarMeus={(m) => escolherPreferencia({ painelDoInicio: { ...pref, meus: { ...pref.meus, agenda: m } } })}
          aoAlternar={(chave) => escolherPreferencia({ agendasOcultas: alternarAgendaOculta(agendaDoInicio.ocultas, chave) })} />
        <FolhaFiltroDasNotas visivel={filtroDasNotas} meus={meusDe('notas')} dias={diasDasNotas} aoFechar={() => setFiltroDasNotas(false)}
          aoMudarMeus={(m) => escolherPreferencia({ painelDoInicio: { ...pref, meus: { ...pref.meus, notas: m } } })} aoMudarDias={setDiasDasNotas} />
        <ItemDaAgendaAberto item={itemAberto ? comOGoogle(itemAberto.item) : null} ancora={itemAberto?.ancora ?? null} hoje={hoje} agendas={agendaDoInicio.pessoais}
          aoFechar={() => setItemAberto(null)}
          aoEditar={(item) => { setItemAberto(null); setEditor({ editar: item }); }} aoDuplicar={(copia) => { setItemAberto(null); setEditor({ copia }); }} aoAlterado={recarregarAgenda} />
        {editor ? (
          <EditorDaAgenda visivel aoFechar={() => setEditor(null)} editar={editor.editar} inicial={editor.copia ? { rascunho: editor.copia } : { data: editor.data }}
            aoSalvar={() => { setEditor(null); recarregarAgenda(); }} />
        ) : null}
        <PainelConfirmacao visivel={confirmarDispensa} titulo={CONFIRMACAO_DE_DISPENSAR.titulo} mensagem={CONFIRMACAO_DE_DISPENSAR.texto}
          rotuloConfirmar={CONFIRMACAO_DE_DISPENSAR.confirmar} rotuloCancelar={CONFIRMACAO_DE_DISPENSAR.cancelar}
          aoCancelar={() => setConfirmarDispensa(false)}
          aoConfirmar={() => {
            setConfirmarDispensa(false);
            primeirosPassos.dispensar();
            setAviso(AVISO_DISPENSADO);
          }} />
      </Tela>
      {rascunho ? (
        <BarraDaEdicao alteracoes={alteracoes} aoCancelar={fecharEdicao}
          aoRestaurar={() => setRascunho(restaurarPadrao())}
          aoSalvar={() => {
            if (alteracoes > 0) escolherPreferencia({ painelDoInicio: rascunho });
            fecharEdicao();
          }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  painel: { gap: espaco(2) },
  // Como na edição: os blocos de uma linha com a mesma altura.
  linha: { flexDirection: 'row', gap: espaco(2), alignItems: 'stretch' },
  bloco: { flexGrow: 1 },
});
