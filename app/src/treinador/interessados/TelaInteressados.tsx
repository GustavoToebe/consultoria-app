import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { BriefcaseBusiness, Ellipsis, UserPlus, UserRound } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { EtapaAberta, InscricaoResumo, PerguntaDeDestaque } from '../../api/inscricoesTipos';
import { contagensInscricoes, destaquesDaInscricao, listarInscricoes, preencherProfissoes, profissoesDaFila, responsaveisEquipe, retornosPendentes } from '../../api/rotas';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { ROTULO_PASSO_PENDENTE, seloDosPrimeirosPassos, textoDeTentativas } from '../../dominio/atendimentoDoDia';
import { instanteRelativo } from '../../dominio/datasRelativas';
import { textoDoDestaque } from '../../dominio/destaquesDaInscricao';
import { paraSetParams } from '../../dominio/filtrosComuns';
import {
  chaveDosFiltros as chaveDaFila, CHAVES_DO_ENDERECO, chipsDosFiltros, comRespostasDaPergunta, ehSoMeus, filtrosDaFila, filtrosVisiveis, grupoDaSituacao, gruposDaFaixa, lerDoEndereco, limpos,
  OPCOES_FILTRO_ORIGEM, opcoesDeResponsavel, opcoesDoDestaque, ORDENS_DA_FILA, ordemDoEndereco, paraEndereco, paraEnderecoSemSituacao, ROTULO_ESFRIANDO,
  respostasDaPergunta, ROTULO_SEM_RETORNO, semOFiltro, soDestaquesEscolhidos, temOutrosFiltros,
  type ChaveDoFiltro, type FiltroDeOrigem, type FiltrosDeInteressados,
} from '../../dominio/filtrosDeInteressados';
import { dataParaTela } from '../../dominio/formatos';
import {
  estadoVazio,
  estaAberta,
  ETAPAS_ABERTAS,
  FILTROS_INSCRICOES,
  linkDoWhatsApp,
  paginaQueSobra,
  seloDaSituacao,
  seloDoRetorno,
  seloEsfriando,
  temDuplicidade,
} from '../../dominio/inscricoes';
import { PERMISSOES_PARA_PREENCHER, textoDoPreenchimento } from '../../dominio/profissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { podeChamarApi } from '../../dominio/permissoes';
import { ALVO_TOQUE, espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { atalhoRespostasProntas } from './AtalhoRespostasProntas';
import { CartaoLinkInscricao } from './CartaoLinkInscricao';
import { CartaoRetornos, retornosAteHoje } from './CartaoRetornos';
import { pedidoDeContato } from './ComoFoi';
import { FolhaDaInscricao, type PedidoDaFolha } from './FolhaDaInscricao';
import { FolhaNovoInteressado } from './FolhaNovoInteressado';
import { useLoteDeInteressados } from './useLoteDeInteressados';
import { Indicadores } from './Indicadores';
import { ParaFazerAgora } from './ParaFazerAgora';
import { QuadroKanban, type FiltrosDoQuadro } from './QuadroKanban';
import { useAbrirWhatsApp } from './useAbrirWhatsApp';
import { EscolhaResponsabilidade } from '../EscolhaResponsabilidade';
import { FiltroDoEndereco } from '../FiltroDoEndereco';
import { SeletorDeProfissao } from '../SeletorDeProfissao';
import { CamposDePeriodo, UmaOpcao } from '../SeletoresDeFiltro';
import { ChipsMultiplos } from '../../ui/ChipsDeFiltro';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { CaixaDaLinha } from '../../ui/LinhaDaLista';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Selo } from '../../ui/Selo';
import { Tabela } from '../../ui/Tabela';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';

const TAMANHO_PAGINA = 30;
/** Abaixo disto as inscrições da Lista viram cartões e o WhatsApp rápido da linha sai (no celular ele fica no detalhe). */
const LARGURA_DA_TABELA = 760;
/** "Abrir ficha" (botão pequeno) e o WhatsApp no fim da linha de Aceitos. */
const LARGURA_DO_FIM_EM_ACEITOS = espaco(13) + ALVO_TOQUE;

type Visao = 'lista' | 'kanban' | 'indicadores';
const VISOES: { valor: Visao; rotulo: string }[] = [
  { valor: 'lista', rotulo: 'Lista' },
  { valor: 'kanban', rotulo: 'Kanban' },
  { valor: 'indicadores', rotulo: 'Indicadores' },
];

/** `?retornos=ATE_HOJE`: só os retornos atrasados ou de hoje (o mini-cartão "Retornos" do Início). */
const RETORNOS_ATE_HOJE = 'ATE_HOJE';

/**
 * `?etapas=EM_CONTATO,EM_NEGOCIACAO` (o mini-cartão "Em contato ou negociação" do Início) no Kanban: só as etapas abertas
 * conhecidas, na ordem do quadro; valor desconhecido é ignorado e nenhuma conhecida = sem filtro.
 */
function etapasDoEndereco(valor: string | string[] | undefined): EtapaAberta[] | null {
  const pedidas = (Array.isArray(valor) ? valor : [valor ?? '']).flatMap((v) => v.split(',')).map((v) => v.trim());
  const etapas = ETAPAS_ABERTAS.filter((e) => pedidas.includes(e));
  return etapas.length ? etapas : null;
}

/** "Em contato ou em negociação", com os rótulos das situações. */
function rotuloDasEtapas(etapas: readonly EtapaAberta[]): string {
  return etapas.map((e, i) => {
    const r = FILTROS_INSCRICOES.find((f) => f.valor === e)?.rotulo ?? e;
    return i === 0 ? r : r.charAt(0).toLowerCase() + r.slice(1);
  }).join(' ou ');
}

/**
 * Interessados: o link de inscrição da consultoria e o atendimento de quem se inscreveu por ele (ou foi cadastrado à mão,
 * em "Novo interessado"), em lista, em Kanban por
 * etapa ou nos indicadores (a visão mora no endereço, `?visao=`). Na barra de filtros, busca, responsáveis, origens,
 * entrada e última atividade valem nas duas primeiras e a situação na Lista, com a faixa Em atendimento · Aceitos · Encerrados · Todos no alto (`docs/planos/filtros-nas-listas.md`, D6 e
 * lote 2); as contagens seguem os mesmos filtros. Tudo menos a busca mora no endereço
 * (`?situacao=&meus=&responsavel=&origem=&profissao=&destaque=&de=&ate=&atividadeDe=&atividadeAte=`). No alto, a fila "Para fazer
 * agora" (`ParaFazerAgora`). Tocar abre a folha com contato, proposta, retornos, histórico e as decisões.
 * Ninguém vira aluno sem um aceite explícito, e o app nunca envia mensagem sozinho.
 */
export function TelaInteressados({ inscricaoInicial }: {
  /** Link direto `/treinador/interessados/:id`: a lista abre com o detalhe desta inscrição; fechar volta a `/treinador/interessados`. */
  inscricaoInicial?: string;
} = {}) {
  const hoje = useHojeEmBrasilia();
  const { pode, usuario, soAlunosProprios } = useSessao();
  const { width } = useWindowDimensions();
  const abrirWhatsApp = useAbrirWhatsApp();
  // `?situacao=NOVA` vem do contador "Interessados novos" do Início; `?meus=true`, do filtro "Meus" de lá. Os mini-cartões
  // do painel trazem `?retornos=ATE_HOJE` (na Lista) e `?visao=kanban&etapas=EM_CONTATO,EM_NEGOCIACAO`; trocar de visão
  // pelas abas leva só a `visao`, então o filtro do endereço sai junto.
  const parametros = useLocalSearchParams<{ situacao?: string; visao?: string; meus?: string; responsavel?: string; origem?: string; profissao?: string; de?: string; ate?: string; atividadeDe?: string; atividadeAte?: string; semRetorno?: string; esfriando?: string; destaque?: string; passoPendente?: string; ordem?: string; retornos?: string; etapas?: string | string[]; abrir?: string }>();
  const { visao: visaoPedida, retornos: retornosPedidos, etapas: etapasPedidas } = parametros;
  // Os Indicadores somam o funil da consultoria inteira: com a trava, a visão some e o `?visao=` cai na Lista.
  const visoes = VISOES.filter((v) => v.valor !== 'indicadores' || podeChamarApi('/inscricoes/indicadores', soAlunosProprios));
  const visao: Visao = visoes.find((v) => v.valor === visaoPedida)?.valor ?? 'lista';
  const soRetornos = visao === 'lista' && retornosPedidos === RETORNOS_ATE_HOJE;
  const etapas = visao === 'kanban' ? etapasDoEndereco(etapasPedidas) : null;
  const lidos = lerDoEndereco(parametros);
  const destaques = useCarregar('destaques-da-inscricao', () => destaquesDaInscricao());
  // Link antigo com pergunta que não é mais destaque: a API recusaria a lista inteira, então espera saber quais valem.
  const esperandoDestaques = lidos.destaques.length > 0 && !destaques.dados && !destaques.erro;
  const perguntas = destaques.dados?.escolhidas ?? [];
  const filtrosDaTela = esperandoDestaques ? lidos : soDestaquesEscolhidos(lidos, perguntas);
  const filtro = filtrosDaTela.situacao;
  const ordem = ordemDoEndereco(parametros.ordem);
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const busca = useAtrasado(buscaDigitada.trim(), 300);
  const [pagina, setPagina] = useState(0);
  // Trocar de visão leva o responsável e a origem; a situação, os retornos e as etapas são de uma visão só. `setParams`,
  // nunca `push`/`replace`: esses montavam a tela de novo e o link de inscrição e os responsáveis voltavam a carregar a
  // cada aba (F14 de 12/11). Como na Agenda, a troca não empilha histórico: o voltar sai da tela.
  const trocarEndereco = (params: Record<string, string>) =>
    router.setParams({ ...paraSetParams(CHAVES_DO_ENDERECO, params), visao: undefined, retornos: undefined, etapas: undefined, ...params });
  const setVisao = (valor: Visao) => {
    if (valor === visao) return;
    setPagina(0);
    trocarEndereco({ visao: valor, ...paraEnderecoSemSituacao(filtrosDaTela) });
  };
  const [aberta, setAberta] = useState<{ id: string; pedido?: PedidoDaFolha } | null>(() => (inscricaoInicial ? { id: inscricaoInicial } : null));
  // `?abrir=<id>` (o retorno tocado na Agenda) abre a inscrição e sai do endereço, sem passo no histórico.
  const { abrir: pedidaNoEndereco } = parametros;
  useEffect(() => {
    if (!pedidaNoEndereco) return;
    let vivo = true;
    void Promise.resolve().then(() => {
      if (!vivo) return;
      setAberta({ id: pedidaNoEndereco });
      router.setParams({ abrir: undefined });
    });
    return () => { vivo = false; };
  }, [pedidaNoEndereco]);
  const [cadastrando, setCadastrando] = useState(false);
  // Toda alteração (folha, Kanban) muda a rodada: lista, contagens, retornos e colunas recarregam juntos.
  const [rodada, setRodada] = useState(0);
  const meus = ehSoMeus(filtrosDaTela);
  const filtros: FiltrosDoQuadro = filtrosDaFila(filtrosDaTela, busca, usuario?.id);
  const chaveDosFiltros = chaveDaFila(filtrosDaTela, busca);
  const lista = useCarregar(visao === 'lista' && !soRetornos && !esperandoDestaques ? `${filtro}|${ordem}|${chaveDosFiltros}|${pagina}|${rodada}` : null, () =>
    listarInscricoes({ ...filtros, situacao: filtro, ordem, pagina }));
  const contagens = useCarregar(visao !== 'indicadores' && !soRetornos && !esperandoDestaques ? `contagens|${chaveDosFiltros}|${rodada}` : null, () => contagensInscricoes(filtros));
  const retornos = useCarregar(soRetornos ? `retornos|${meus}|${rodada}` : null, () => retornosPendentes(meus));
  // Nomes para o responsável (padrão do link e de cada inscrição); falha deixa só "Sem responsável".
  const responsaveis = useCarregar('responsaveis-inscricao', () => responsaveisEquipe());
  const recarregar = useCallback(() => setRodada((r) => r + 1), []);
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  // Trocar um filtro troca o endereço sem empilhar histórico (o voltar sai da tela) e volta à página 1.
  const aplicar = (novos: FiltrosDeInteressados) => {
    if (novos.situacao === filtrosDaTela.situacao && chaveDaFila(novos, '') === chaveDaFila(filtrosDaTela, '')) return;
    setPagina(0);
    router.setParams(paraSetParams(CHAVES_DO_ENDERECO, paraEndereco(novos)));
  };
  const dados = lista.dados;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  // A última página esvaziou (aceitar ou encerrar tira a inscrição do filtro): volta para a última que ainda tem itens,
  // em vez de mostrar a lista vazia sem a paginação (achado F1).
  const paginaValida = paginaQueSobra(pagina, dados, TAMANHO_PAGINA);
  if (paginaValida !== pagina && !lista.carregando) setPagina(paginaValida);
  const rotuloDoFiltro = FILTROS_INSCRICOES.find((f) => f.valor === filtro)?.rotulo ?? 'Em atendimento';
  const c = contagens.dados;
  const opcoesDeSituacao = FILTROS_INSCRICOES.map((f) => {
    const n = !c ? undefined : f.valor === 'ABERTAS' ? c.abertas : f.valor === 'ENCERRADAS' ? c.encerradas : f.valor === 'TODAS' ? c.todas : c.porSituacao[f.valor];
    return { valor: f.valor, rotulo: n === undefined ? f.rotulo : `${f.rotulo} · ${n}` };
  });
  const vazio = estadoVazio({ filtro, meus, busca, temFiltros: temOutrosFiltros(filtrosDaTela), // Contagem de outra busca (a troca ainda carrega) não vale: melhor sem a dica do que com ela errada.
    contagens: contagens.dadosDeOutraChave ? null : c });
  const visaoDosFiltros = visao === 'kanban' ? 'kanban' : 'lista';
  const nomeDe = (id: string) => (responsaveis.dados ?? []).find((r) => r.id === id)?.nome ?? null;
  const chips = chipsDosFiltros(filtrosDaTela, visaoDosFiltros, nomeDe, perguntas);
  const visiveis = filtrosVisiveis(visaoDosFiltros);
  const abrir = (id: string, pedido?: PedidoDaFolha) => {
    setAberta({ id, pedido });
    // O WhatsApp acabou de ser registrado: isso já conta como contato na fila e na última atividade.
    if (pedido?.tipo === 'como_foi') recarregar();
  };
  const retornosDoFiltro = soRetornos && retornos.dados ? retornosAteHoje(retornos.dados, hoje) : undefined;
  // Limpar o filtro do endereço fica na mesma visão e mantém o responsável e a origem de agora.
  const manterEscopo = paraEnderecoSemSituacao(filtrosDaTela);
  const limparRetornos = () => trocarEndereco(manterEscopo);
  const limparEtapas = () => trocarEndereco({ visao: 'kanban', ...manterEscopo });
  // Aceitos já saíram da fila: a data do aceite toma o lugar do próximo retorno e a linha ganha "Abrir ficha".
  const emAceitos = filtro === 'ACEITA';
  const naTabela = width >= LARGURA_DA_TABELA;
  const verAceitos = () => { setPagina(0); trocarEndereco({ situacao: 'ACEITA', ...manterEscopo }); };
  const respostasProntas = atalhoRespostasProntas(pode);
  const podeCadastrar = pode('INSCRICAO_ALTERAR');
  // Rotina de uma vez (quem respondeu antes de a ficha ter profissão): fica no menu, não entre os botões do dia.
  const podePreencher = PERMISSOES_PARA_PREENCHER.every(pode);
  const { avisar } = useAviso();
  const [menu, setMenu] = useState(false);
  const preenchendo = useRef(false);
  const preencher = () => {
    if (preenchendo.current) return;
    preenchendo.current = true;
    preencherProfissoes()
      .then((r) => { avisar(textoDoPreenchimento(r), 'sucesso'); recarregar(); })
      .catch((e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(() => { preenchendo.current = false; });
  };
  const lote = useLoteDeInteressados({
    // Só na Lista; a marcação vale entre páginas e cai quando a lista muda (busca, filtro ou visão).
    chave: visao === 'lista' && !soRetornos ? `${filtro}|${chaveDosFiltros}` : null,
    daPagina: lista.dadosDeOutraChave ? [] : dados?.itens ?? [],
    responsaveis: responsaveis.dados ?? [],
    aoMudar: recarregar,
  });
  const dosRetornos = { podeAlterar: podeCadastrar, responsaveis: responsaveis.dados ?? [], aoAbrir: (id: string) => abrir(id), aoMudou: recarregar };

  // No celular o ⋯ fica ao lado do título: entre os botões ele sobrava sozinho numa segunda linha.
  const celular = width < LARGURA_MENU_LATERAL;
  const maisAcoes = podePreencher ? <IconeBotao Icone={Ellipsis} moldura rotulo="Mais ações dos interessados" aoTocar={() => setMenu(true)} /> : null;

  return (
    <View style={estilos.raiz}>
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo="Interessados" mostrarMarca="celular"
        descricao="Quem se inscreveu pelo link ou você cadastrou. Converse pelo WhatsApp; só o aceite cadastra o aluno."
        aoLadoDoTitulo={celular ? maisAcoes : undefined}
        acoes={respostasProntas || podeCadastrar || (!celular && maisAcoes) ? (
          <>
            {podeCadastrar && visao === 'lista' && !soRetornos ? (
              <Botao rotulo={lote.selecionando ? 'Sair da seleção' : 'Selecionar'} tipo="secundario" aoTocar={lote.alternarModo} />
            ) : null}
            {respostasProntas}
            {podeCadastrar ? <Botao rotulo="Novo interessado" Icone={UserPlus} aoTocar={() => setCadastrando(true)} /> : null}
            {celular ? null : maisAcoes}
          </>
        ) : undefined} />
      {/* O link é uma faixa curta (situação, copiar e "Configurar", que abre a folha), para a busca e a primeira pessoa
          aparecerem cedo no celular. */}
      <CartaoLinkInscricao podeAlterar={pode('INSCRICAO_ALTERAR')} responsaveis={responsaveis.dados ?? []}
        destaques={destaques.dados} aoMudarDestaques={(d) => { destaques.definir(d); recarregar(); }} />
      <Abas abas={visoes} ativa={visao} aoMudar={setVisao} />
      {visao === 'indicadores' ? <Indicadores /> : soRetornos ? (
        <>
          {/* Retornos do dia (mini-cartão do Início): a fila de retornos só tem o filtro Todos/Meus; busca, responsável,
              origem e situação valem para as inscrições, então ficam de fora até limpar o filtro. */}
          <FiltroDoEndereco rotulo="Retornos atrasados ou de hoje" aoLimpar={limparRetornos} />
          <View style={estilos.filtros}>
            <EscolhaResponsabilidade valor={meus ? 'meus' : 'todos'}
              aoMudar={(v) => router.setParams({ meus: v === 'meus' ? 'true' : undefined, responsavel: undefined })} />
          </View>
          {retornos.erro ? <MensagemErro texto={textoDoErro(retornos.erro)} erro={retornos.erro} tentarDeNovo={retornos.recarregar} /> : null}
          {!retornos.dados && retornos.carregando ? <Esqueleto /> : null}
          {retornosDoFiltro && retornosDoFiltro.length === 0 ? (
            <Vazio titulo="Nenhum retorno para hoje"
              texto={meus ? 'Nenhum retorno seu está atrasado ou marcado para hoje.' : 'Nenhum retorno está atrasado ou marcado para hoje.'} />
          ) : null}
          <CartaoRetornos retornos={retornosDoFiltro} {...dosRetornos} />
        </>
      ) : (
        <>
          {etapas ? <FiltroDoEndereco rotulo={rotuloDasEtapas(etapas)} aoLimpar={limparEtapas} /> : null}
          <ParaFazerAgora meus={meus} rodada={rodada} aoAbrir={abrir} />
          {visao === 'lista' ? <Abas abas={gruposDaFaixa(c, filtrosDaTela.passoPendente)} ativa={grupoDaSituacao(filtro)} aoMudar={(situacao) => aplicar({ ...filtrosDaTela, situacao })} /> : null}
          {/* Ordem das listas: busca → filtros (botão "Filtros" com o painel e o "Filtrando:"). */}
          <BarraDeFiltros
            busca={{ valor: buscaDigitada, aoMudar: (t) => { setBuscaDigitada(t); setPagina(0); }, placeholder: 'Nome, e-mail ou WhatsApp' }}
            valor={filtrosDaTela} aoAplicar={aplicar} limpo={limpos(filtrosDaTela, visaoDosFiltros)} chips={chips}
            aoTirar={(chave) => aplicar(semOFiltro(filtrosDaTela, chave as ChaveDoFiltro))}
            depois={visao === 'lista' ? <EscolhaSuspensa rotulo="Ordenar por" semBusca opcoes={ORDENS_DA_FILA} valor={ordem} style={estilos.ordem}
              // No celular a lista abre numa folha: o endereço só grava depois de o histórico dela assentar.
              aoMudar={(nova) => { setPagina(0); depoisDeFecharAsFolhas(() => router.setParams({ ordem: nova === 'FILA' ? undefined : nova })); }} /> : undefined}
            painelLateral={{ titulo: 'Filtros de inscrições' }}
            resultado={{ itens: { um: 'inscrição', varios: 'inscrições' }, total: visao === 'lista' && !lista.dadosDeOutraChave ? lista.dados?.total : undefined, buscar: (r) => listarInscricoes({ ...filtrosDaFila(r, busca, usuario?.id), situacao: r.situacao, pagina: 0 }).then((p) => p.total) }}
            seletores={(atuais, mudar) => <SeletoresDeInteressados visiveis={visiveis} filtros={atuais} aoMudar={mudar} perguntas={perguntas} vePassos={pode('ALUNO_LER')}
              profissao={(
                // O quadro mostra todas as etapas: lá a contagem é de todas as situações.
                <SeletorDeProfissao chave={`inscricoes|${visao === 'lista' ? atuais.situacao : 'TODAS'}|${chaveDaFila({ ...atuais, profissoes: [] }, busca)}`}
                  buscar={() => profissoesDaFila({ ...filtrosDaFila({ ...atuais, profissoes: [] }, busca, usuario?.id), situacao: visao === 'lista' ? atuais.situacao : 'TODAS' })}
                  marcadas={atuais.profissoes} aoMudar={(profissoes) => mudar({ ...atuais, profissoes })} />
              )}
              opcoesDeSituacao={opcoesDeSituacao} opcoesDeResponsavel={opcoesDeResponsavel(responsaveis.dados ?? [], usuario?.id)} />} />
          {visao === 'lista' ? (
            <>
              {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} /> : null}
              {!dados && (lista.carregando || esperandoDestaques) ? <Esqueleto /> : null}
              {dados && dados.itens.length === 0 ? <Vazio titulo={vazio.titulo} texto={vazio.texto}
                acao={vazio.verTodas ? { rotulo: 'Ver todas', aoTocar: () => aplicar({ ...filtrosDaTela, situacao: 'TODAS' }) } : undefined} /> : null}
              {dados && dados.itens.length > 0 ? (
                <Cartao descricao={`${rotuloDoFiltro}: ${dados.total} ${dados.total === 1 ? 'inscrição' : 'inscrições'}. Toque na linha para abrir.`}>
                  <View style={lista.carregando ? estilos.esmaecido : null}>
                    <Tabela rotulo="Inscrições" larguraMinima={LARGURA_DA_TABELA} linhas={dados.itens} chave={(i) => i.id}
                      aoTocarLinha={(i) => (lote.selecionando ? lote.alternar(i.id) : abrir(i.id))}
                      rotuloDaLinha={(i) => (lote.selecionando ? `Marcar ${i.nome}` : `Abrir inscrição de ${i.nome}`)}
                      inicio={lote.selecionando ? (i) => <CaixaDaLinha rotulo={`Selecionar inscrição de ${i.nome}`} marcado={lote.marcados.has(i.id)} aoMudar={() => lote.alternar(i.id)} /> : undefined}
                      selecionada={lote.selecionando ? (i) => lote.marcados.has(i.id) : undefined}
                      larguraDoFim={emAceitos && naTabela ? LARGURA_DO_FIM_EM_ACEITOS : undefined}
                      fim={(naTabela || (emAceitos && pode('ALUNO_LER'))) && !lote.selecionando ? (i) => (
                        <View style={estilos.fim}>
                          {emAceitos && i.alunoId ? <AbrirFicha nome={i.nome} alunoId={i.alunoId} soIcone={!naTabela} /> : null}
                          {naTabela ? <WhatsAppDaLinha inscricao={i} aoAbrir={() => abrirWhatsApp(i, () => abrir(i.id, pedidoDeContato('como_foi')))} /> : null}
                        </View>
                      ) : undefined} colunas={[
                      // Nome → etapa → próximo retorno → responsável: a etapa logo ao lado do nome (no celular, o primeiro par).
                      { chave: 'nome', titulo: 'Nome', flex: 1.4, principal: true, render: (i) => <NomeComProfissao inscricao={i} /> },
                      { chave: 'situacao', titulo: 'Situação', flex: 1.5, render: (i) => <Situacao inscricao={i} /> },
                      emAceitos
                        ? { chave: 'aceite', titulo: 'Aceito em', flex: 1.1, render: (i) => <Texto numerico>{i.aceitaEm ? dataParaTela(dataEmBrasilia(i.aceitaEm)) : '—'}</Texto> }
                        : { chave: 'retorno', titulo: 'Próximo retorno', flex: 1.1, render: (i) => <ProximoRetorno inscricao={i} hoje={hoje} /> },
                      { chave: 'responsavel', titulo: 'Responsável', flex: 1.1, render: (i) => <Texto>{nomeDoResponsavel(i)}</Texto> },
                      { chave: 'atividade', titulo: 'Última atividade', flex: 1, render: (i) => <Texto variante="suave" numerico>{instanteRelativo(i.ultimaAtividadeEm)}</Texto> },
                    ]} />
                  </View>
                  {paginas > 1 ? (
                    <View style={estilos.paginacao}>
                      <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina === 0} aoTocar={() => setPagina(pagina - 1)} />
                      <Texto variante="suave">Página {pagina + 1} de {paginas}</Texto>
                      <Botao rotulo="Próxima" tipo="secundario" desabilitado={pagina + 1 >= paginas} aoTocar={() => setPagina(pagina + 1)} />
                    </View>
                  ) : null}
                </Cartao>
              ) : null}
            </>
          ) : esperandoDestaques ? <Esqueleto /> : (
            <QuadroKanban filtros={filtros} contagens={c} rodada={rodada} etapas={etapas ?? undefined} aoAbrir={abrir} aoMudou={recarregar} aoVerAceitos={verAceitos} />
          )}
        </>
      )}
      {menu ? (
        <FolhaDeAcoes titulo="Interessados" aoFechar={() => setMenu(false)} acoes={[
          { rotulo: 'Preencher profissão de quem já respondeu', detalhe: 'Usa a anamnese e a inscrição. Não troca o que já está preenchido.', Icone: BriefcaseBusiness, aoTocar: preencher },
        ]} />
      ) : null}
      {cadastrando ? (
        <FolhaNovoInteressado responsaveis={responsaveis.dados ?? []} euId={usuario?.id ?? ''} aoFechar={() => setCadastrando(false)}
          aoCriar={(id) => { setCadastrando(false); recarregar(); setAberta({ id }); }} />
      ) : null}
      <FolhaDaInscricao id={aberta?.id ?? null} pedidoInicial={aberta?.pedido ?? null} responsaveis={responsaveis.dados ?? []}
        aoFechar={() => {
          setAberta(null);
          // Veio do link direto: o endereço volta para a lista quando a folha já devolveu a entrada dela no histórico.
          if (inscricaoInicial) depoisDeFecharAsFolhas(() => router.replace('/treinador/interessados'));
        }} aoMudar={recarregar} aoAbrirOutra={(id) => setAberta({ id })} />
    </Tela>
    {lote.rodape}
    </View>
  );
}

/**
 * Seletores do painel lateral de filtros (`docs/planos/filtros-laterais.md`, D2), numa coluna: Identificação
 * (responsáveis, origens e profissões, várias de cada, nada marcado = todos), Situação (só na Lista, com a contagem de cada uma) e
 * Datas (entrada e última atividade, De/Até lado a lado, cada campo com o nome inteiro para o leitor de tela).
 */
function SeletoresDeInteressados({ visiveis, filtros, aoMudar, perguntas, vePassos, profissao, opcoesDeSituacao, opcoesDeResponsavel }: {
  visiveis: readonly ChaveDoFiltro[];
  filtros: FiltrosDeInteressados;
  aoMudar: (f: FiltrosDeInteressados) => void;
  /** As perguntas em destaque: um filtro cada. */
  perguntas: readonly PerguntaDeDestaque[];
  vePassos: boolean;
  profissao: ReactNode;
  opcoesDeSituacao: { valor: FiltrosDeInteressados['situacao']; rotulo: string }[];
  opcoesDeResponsavel: { valor: string; rotulo: string }[];
}) {
  return (
    <>
      <GrupoDoPainel titulo="Identificação" primeiro>
        <SelecaoMultiplaSuspensa rotulo="Responsável" opcoes={opcoesDeResponsavel} marcados={new Set(filtros.responsaveis)} rotuloDeTodos="Toda a equipe"
          aoMudar={(m) => aoMudar({ ...filtros, responsaveis: [...m] })} style={estilos.cheio} />
        <ChipsMultiplos<FiltroDeOrigem> rotulo="Origem" opcoes={OPCOES_FILTRO_ORIGEM} marcados={filtros.origens} aoMudar={(origens) => aoMudar({ ...filtros, origens })} />
        {profissao}
      </GrupoDoPainel>
      <GrupoDoPainel titulo="Acompanhamento">
        <CaixaSelecao rotulo={ROTULO_SEM_RETORNO} marcado={filtros.semRetorno} aoMudar={(semRetorno) => aoMudar({ ...filtros, semRetorno })} />
        <CaixaSelecao rotulo={ROTULO_ESFRIANDO} marcado={filtros.esfriando} aoMudar={(esfriando) => aoMudar({ ...filtros, esfriando })} />
        {/* Só quem foi aceito tem primeiros passos: a caixa aparece no grupo Aceitos. */}
        {vePassos && visiveis.includes('situacao') && filtros.situacao === 'ACEITA'
          ? <CaixaSelecao rotulo={ROTULO_PASSO_PENDENTE} marcado={filtros.passoPendente} aoMudar={(passoPendente) => aoMudar({ ...filtros, passoPendente })} /> : null}
      </GrupoDoPainel>
      {perguntas.length ? (
        <GrupoDoPainel titulo="Respostas em destaque">
          {perguntas.map((p) => (
            <SelecaoMultiplaSuspensa key={p.perguntaId} rotulo={p.rotulo ?? 'Pergunta que saiu do formulário'} rotuloDeTodos="Qualquer resposta" rotuloDaBusca="Buscar resposta"
              opcoes={opcoesDoDestaque(p)} marcados={new Set(respostasDaPergunta(filtros.destaques, p.perguntaId))} style={estilos.cheio}
              aoMudar={(m) => aoMudar({ ...filtros, destaques: comRespostasDaPergunta(filtros.destaques, p.perguntaId, [...m]) })} />
          ))}
        </GrupoDoPainel>
      ) : null}
      {visiveis.includes('situacao') ? (
        <GrupoDoPainel titulo="Situação">
          {/* As situações em chips de uma escolha (quebram linha dentro do painel); nada escolhido = todas, por isso "Todas" não vai (com nove opções viraria lista). */}
          <View style={estilos.caber}><UmaOpcao rotulo="Situação" opcoes={opcoesDeSituacao.filter((o) => o.valor !== 'TODAS')} todos="TODAS" valor={filtros.situacao} aoMudar={(situacao) => aoMudar({ ...filtros, situacao })} /></View>
        </GrupoDoPainel>
      ) : null}
      <GrupoDoPainel titulo="Datas">
        <CamposDePeriodo nomeUnico rotulo="Entrada" regra="PLANEJAMENTO" valor={filtros.entrada} aoMudar={(entrada) => aoMudar({ ...filtros, entrada })} />
        <CamposDePeriodo nomeUnico rotulo="Última atividade" regra="PLANEJAMENTO" valor={filtros.atividade} aoMudar={(atividade) => aoMudar({ ...filtros, atividade })} />
      </GrupoDoPainel>
    </>
  );
}

/** O nome e, em texto suave, a profissão (quando a pessoa informou), as respostas em destaque e as tentativas sem resposta. */
function NomeComProfissao({ inscricao }: { inscricao: InscricaoResumo }) {
  const tentativas = estaAberta(inscricao.situacao) ? textoDeTentativas(inscricao.tentativasSemResposta) : null;
  return (
    <View>
      <Texto variante="bloco" numberOfLines={2}>{inscricao.nome}</Texto>
      {inscricao.profissao ? <Texto variante="pequeno" numberOfLines={1}>{inscricao.profissao}</Texto> : null}
      {inscricao.destaques.map((r) => <Texto key={r.perguntaId} variante="pequeno" numberOfLines={1}>{textoDoDestaque(r)}</Texto>)}
      {tentativas ? <Texto variante="pequeno">{tentativas}</Texto> : null}
    </View>
  );
}

function nomeDoResponsavel(i: InscricaoResumo): string {
  if (i.responsavelNome) return i.responsavelNome;
  return i.responsavelId ? 'Membro inativo' : 'Sem responsável';
}

function AbrirFicha({ nome, alunoId, soIcone }: { nome: string; alunoId: string; soIcone: boolean }) {
  const aoTocar = () => router.push(`/treinador/alunos/${alunoId}`);
  return soIcone ? <IconeBotao Icone={UserRound} rotulo={`Abrir ficha de ${nome}`} dica="Abrir ficha" aoTocar={aoTocar} />
    : <Botao rotulo="Abrir ficha" rotuloAcessivel={`Abrir ficha de ${nome}`} tipo="secundario" tamanho="pequeno" aoTocar={aoTocar} />;
}

function WhatsAppDaLinha({ inscricao, aoAbrir }: { inscricao: InscricaoResumo; aoAbrir: () => void }) {
  const temNumero = !!linkDoWhatsApp(inscricao.whatsapp);
  return <IconeBotao Icone={iconeWhatsApp(temNumero)} rotulo={`Abrir WhatsApp de ${inscricao.nome}`} dica="Abrir WhatsApp" aoTocar={aoAbrir}
    desabilitado={!temNumero} motivo="O número não tem DDD válido." />;
}

function ProximoRetorno({ inscricao, hoje }: { inscricao: InscricaoResumo; hoje: string }) {
  const r = inscricao.proximoRetorno;
  if (!r && inscricao.chamarDeNovoEm) return <Texto variante="suave" numerico>Chamar em {dataParaTela(inscricao.chamarDeNovoEm)}</Texto>;
  if (!r) return <Texto variante="suave">—</Texto>;
  const selo = seloDoRetorno(r.data, hoje);
  return (
    <View style={estilos.selos}>
      <Texto numerico>{dataParaTela(r.data)}</Texto>
      {selo ? <Selo texto={selo.texto} tipo={selo.tipo} /> : null}
    </View>
  );
}

function Situacao({ inscricao }: { inscricao: InscricaoResumo }) {
  const selo = seloDaSituacao(inscricao.situacao);
  const esfriando = seloEsfriando(inscricao);
  const passo = seloDosPrimeirosPassos(inscricao.primeirosPassos);
  return (
    <View style={estilos.selos}>
      <Selo texto={selo.texto} tipo={selo.tipo} />
      {passo ? <Selo texto={passo.texto} tipo={passo.tipo} /> : null}
      {esfriando ? <Selo texto={esfriando} tipo="atencao" /> : null}
      {inscricao.ciclo > 1 ? <Selo texto={`${inscricao.ciclo}º atendimento`} tipo="neutro" /> : null}
      {temDuplicidade(inscricao.duplicidade) ? <Selo texto="Possível duplicidade" tipo="atencao" /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1.5), alignItems: 'flex-end' },
  selos: { flexDirection: 'row', gap: espaco(0.75), flexWrap: 'wrap', alignItems: 'center' },
  fim: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  caber: { flexShrink: 1, maxWidth: '100%' },
  cheio: { alignSelf: 'stretch' },
  ordem: { minWidth: espaco(30) },
  esmaecido: { opacity: 0.6 },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
