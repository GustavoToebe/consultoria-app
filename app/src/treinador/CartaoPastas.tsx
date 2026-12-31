import { useHojeIso } from '../aluno/useDiaDeHoje';
import { PERMISSOES_DO_PLANO } from '../dominio/permissoes';
import { podeAplicarModelo, podeSalvarPastaComoModelo, temAcaoNoMenuDaPasta } from '../dominio/modelos';
import { Permitido } from '../ui/Permitido';
import { useSessao } from '../sessao/SessaoProvider';
import { rotuloAgendado } from '../dominio/liberacaoDePlano';
import { BookmarkPlus, CalendarClock, CheckCircle2, ChevronRight, Copy, Ellipsis, Folder, FolderCheck, FolderPlus, Package, Pencil, Plus, RotateCcw, Trash2, TriangleAlert, Users } from 'lucide-react-native';
import { sobre } from '../ui/sobre';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ListaEmColunas, MINIMO_DA_COLUNA_COM_ACOES } from './ListaEmColunas';
import { ErroApi } from '../api/cliente';
import { atualizacaoDoAluno, atualizacoesDoAluno, excluirPasta, finalizarPasta, reabrirPasta, salvarPastaComoModelo, atualizarPasta, criarPasta, listarPastas, pastaVigenteDoAluno, pesosDoAluno, pesoSugeridoDaPasta, replicarPasta } from '../api/rotas';
import type { Atualizacao, PastaResumo, PlanoResumo, Receita, TipoPlano } from '../api/tipos';
import { atualizacaoDaPasta, caminhoAtualizacaoTreinador, envioAntesDeMudarAsDatas, statusAtualizacaoTreinador } from '../dominio/atualizacao';
import { NOTAS_DA_RENOVACAO, PASSOS_DA_RENOVACAO, TEXTO_DA_ORDEM_DA_RENOVACAO, TITULO_DO_FECHAR_O_PERIODO, TITULO_ORDEM_DA_RENOVACAO } from '../dominio/ordemDaRenovacao';
import { pesoDoDia } from '../dominio/blocosDeFotos';
import { corpoDaFinalizacao, dataDoPesoDaAtualizacao, dataInicialDoPeso, notaDoPesoJaRegistrado, pesoDaAtualizacao, pesoSugeridoSemEdicao, substituiPesoDaAtualizacao, sugestaoParaPreencher, textoDoPesoDaAtualizacao } from '../dominio/pesoNaFinalizacao';
import { mensagemPastaCopiada, motivoParaNaoCopiar, notaDoPesoSugerido, planosDaPasta, podeSugerirPeso } from '../dominio/publicarPasta';
import { pastaSoComRascunho } from '../dominio/pastaEmRascunho';
import { rotuloAbrirFicha } from '../dominio/planoDoAluno';
import { dataDaTelaNaFaixa } from '../dominio/datasValidas';
import { dataParaTela, hojeIso, numeroParaTela } from '../dominio/formatos';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { dataSemAnoCorrente, periodoCurto } from '../dominio/datasRelativas';
import { periodoDaFolhaDaPasta, rotuloDoNovoPlano, situacaoDaPasta, tituloDaFolhaDaPasta } from '../dominio/folhaDaPasta';
import { prazoDaPasta, precisaRenovar, type PrazoDaPasta } from '../dominio/resumoDoAluno';
import { dadosDaRenovacao, diasDoPeriodo, fimQueAcompanha, periodoInicial, proximoPeriodo } from '../dominio/periodo';
import { FILTROS_PASTAS, filtrarPastas, pastasParaCopiarNaNova, type FiltroPastas } from '../dominio/pastas';
import { chipsDasPastas, PASTAS_SEM_FILTRO, REGISTROS_SEM_FILTRO, type FiltrosDeRegistros } from '../dominio/filtrosDosCartoes';
import { useEtapaDeFiltros } from '../ui/EtapaDeFiltros';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_EDITOR, RAIO } from '../tema/tokens';
import { Abas } from '../ui/Abas';
import { useAviso } from '../ui/Aviso';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { BarraDeFiltros, GrupoDoPainel } from '../ui/BarraDeFiltros';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { CampoData, CampoNumerico } from '../ui/Campos';
import { ParDeDatas } from '../ui/CamposEmLinha';
import { CampoLeitura } from '../ui/CampoLeitura';
import { CartaoDasProximasSemanas } from './ciclo/CicloNaFicha';
import { Cartao } from '../ui/Cartao';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import type { ItemComIcone } from '../ui/ListaComIcones';
import { UmaOpcao } from './SeletoresDeFiltro';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { Esqueleto } from '../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Selo } from '../ui/Selo';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { CaixaSelecao } from '../ui/CaixaSelecao';
import { ajudaDoFinalizar, FINALIZAR_ORIGEM_INICIAL, podeOferecerFinalizar, ROTULO_FINALIZAR_ORIGEM } from '../dominio/finalizarAoCopiar';
import { rotuloDaCopia } from '../dominio/iniciarAoCopiar';
import { AplicarAoAluno } from './planejamento/AplicarAoAluno';
import { FolhaReceitas } from './FolhaReceitas';
import { FolhaSalvarReceita } from './FolhaSalvarReceita';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import type { useAcompanhamentoDoAluno } from './CartaoFrequencia';
import { AtualizacoesDaPasta } from './AtualizacoesDaPasta';
import { CartaoRegistros } from './CartaoRegistros';
import { CartaoPlanos, podeCriarPlano } from './CartaoPlanos';
import { FolhaDeAcoes } from './FolhaDeAcoes';
import { ICONE_DO_SELO } from './iconesDosSelos';
import { CopiarPastaParaAluno } from './CopiarPastaParaAluno';
import { useCopiaDaPasta } from './IniciarPastaNova';
import { usePublicarDaPasta } from './PublicarTudoDaPasta';
import { usePlanosDaPasta } from './usePlanosDaPasta';
import { MoverPlano } from './MoverPlano';
import { relerListas } from './plano/cacheDosPlanos';
import { useCarregarDaFicha, useRevalidarAoVoltar } from './cacheDaFicha';

/** O popover "Como fechar o período" do ⓘ da pasta (15/12): os passos numerados e as duas notas com o ícone de aviso. */
const ITENS_DA_ORDEM: readonly ItemComIcone[] = [
  ...PASSOS_DA_RENOVACAO.map((texto, i) => ({ numero: i + 1, texto })),
  ...NOTAS_DA_RENOVACAO.map((texto) => ({ icone: TriangleAlert, tom: 'aviso' as const, texto })),
];
const TIPOS_DOS_PLANOS: readonly TipoPlano[] = ['treino', 'dieta', 'mobilidade'];
const ROTULO_DO_TIPO: Record<TipoPlano, string> = { treino: 'Treino', dieta: 'Dieta', mobilidade: 'Mobilidade' };

type Modo = { tipo: 'nova' } | { tipo: 'editar'; pasta: PastaResumo } | { tipo: 'replicar'; pasta: PastaResumo };

interface PropsPastas {
  pastaInicialId?: string;
  alunoId: string;
  /** Nome do aluno (título do PDF de cargas da pasta). */
  alunoNome?: string;
  /** Dias do ciclo do aluno: sugere o fim do período numa pasta nova. */
  diasAtualizacao?: number | null;
  /** Chamado depois de gravar um peso (ao finalizar a pasta) para o cartão de peso recarregar. */
  aoGravarPeso?: () => void;
  /** Chamado depois de criar, alterar, renovar, finalizar ou excluir uma pasta (o resumo do topo da ficha recarrega). */
  aoMudar?: () => void;
  /** Muda quando outra parte da ficha alterou as pastas (renovar pelo resumo): os planos (e a lista própria) buscam de novo. */
  geracao?: number;
  /**
   * A busca do Resumo da ficha (`useAcompanhamentoDoAluno`), que já traz a lista de pastas e a vigente: o cartão as
   * reaproveita em vez de pedir as mesmas rotas de novo. Sem ela, ou com ela em erro, o cartão busca as duas sozinho.
   */
  acompanhamento?: ReturnType<typeof useAcompanhamentoDoAluno>;
}

/**
 * "Renovar" da pasta (menu ⋯, linha da pasta e resumo da ficha): confirma e cria a pasta do próximo ciclo com cópia
 * dos planos (`dadosDaRenovacao`), em rascunho ou já iniciada. Devolve o pedido e o painel de confirmação, que a tela
 * coloca onde quiser.
 */
export function useRenovarPasta(diasAtualizacao: number | null, aoRenovar: () => void) {
  const hoje = useHojeIso();
  const { height } = useWindowDimensions();
  const [renovar, setRenovar] = useState<PastaResumo | null>(null);
  const [finalizarOrigem, setFinalizarOrigem] = useState(FINALIZAR_ORIGEM_INICIAL);
  const [erro, setErro] = useState<unknown>(null);
  const dados = renovar ? dadosDaRenovacao(renovar, hoje, diasAtualizacao) : null;
  const copia = useCopiaDaPasta({
    origem: dados?.erro ? null : renovar,
    dados: { titulo: dados?.titulo ?? '', inicio: dados?.inicio ?? null, fim: dados?.fim ?? null },
    finalizarOrigem,
    aoCopiar: () => { setRenovar(null); aoRenovar(); },
    aoFalhar: setErro,
  });
  // O hook vive entre as aberturas: cada pedido volta as opções para o padrão (finalizar marcada, iniciar desmarcada).
  const pedir = (pasta: PastaResumo | null) => { setFinalizarOrigem(FINALIZAR_ORIGEM_INICIAL); setErro(null); copia.reiniciar(); setRenovar(pasta); };
  const painel = (
    <PainelConfirmacao visivel={!!renovar} titulo={`Renovar “${renovar?.titulo ?? ''}” para o próximo ciclo?`}
      mensagem={dados?.erro ? `${dados.erro}. Para escolher as datas, use “Copiar para outro período” na pasta.` : dados ? `Cria a pasta “${dados.titulo}” para ${dados.texto}, com cópia ${copia.marcado ? '' : 'em rascunho '}dos treinos, dietas e mobilidades. Para escolher o título ou as datas, use “Copiar para outro período” na pasta.` : ''}
      rotuloConfirmar={rotuloDaCopia('renovar', copia.marcado, dados?.inicio ?? null)} carregando={copia.enviando} desabilitado={!!dados?.erro} motivo={dados?.erro ?? undefined} aoCancelar={() => setRenovar(null)} aoConfirmar={() => { setErro(null); copia.enviar(); }}>
      {renovar && !dados?.erro ? (
        // O painel não rola sozinho: a lista de erros ou avisos rola aqui, com os botões sempre à vista.
        <ScrollView style={{ maxHeight: Math.max(160, height - 420) }} contentContainerStyle={estilos.opcoesDaCopia}>
          {podeOferecerFinalizar(renovar) ? (
            <CaixaSelecao rotulo={ROTULO_FINALIZAR_ORIGEM} ajuda={ajudaDoFinalizar(copia.marcado, renovar.titulo)} marcado={finalizarOrigem} aoMudar={setFinalizarOrigem} />
          ) : null}
          {copia.opcao}
          {copia.resultado}
          {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
        </ScrollView>
      ) : null}
    </PainelConfirmacao>
  );
  return { pedir, painel };
}

/**
 * Pastas do aluno (ex.: "Plano 16"): cada uma agrupa treinos e dietas e tem o período que vale para todos. Mudar o
 * período da pasta acompanha os rascunhos dos planos dela; replicar a pasta copia todos para o próximo ciclo.
 */
export function CartaoPastas({ alunoId, alunoNome = '', diasAtualizacao = null, aoGravarPeso, aoMudar, geracao: geracaoExterna = 0, pastaInicialId, acompanhamento }: PropsPastas) {
  const hoje = useHojeIso();
  const { pode, temFuncionalidade } = useSessao();
  // A lista e a vigente vêm da busca do Resumo da ficha (`acompanhamento`), que já traz as duas: o cartão só busca sozinho
  // sem ela ou com ela em erro. Toda mudança de pasta daqui passa por `recarregar`, que chama `aoMudar` (a ficha refaz a
  // busca uma vez e a lista e o Resumo acompanham).
  const buscarAqui = !acompanhamento || !!acompanhamento.erro;
  const propria = useCarregarDaFicha(buscarAqui ? `pastas:${alunoId}:${geracaoExterna}` : null, () => listarPastas(alunoId));
  // Na troca entre as duas fontes (a busca da ficha refazendo depois de um erro), a última lista própria segura a tela:
  // a Folha aberta não fecha e a lista não vira esqueleto.
  const dados = (buscarAqui ? propria.dados : acompanhamento.dados?.pastas) ?? propria.dados;
  const erro = buscarAqui ? propria.erro : undefined;
  const carregando = buscarAqui ? propria.carregando : !acompanhamento.dados;
  const recarregar = () => {
    if (buscarAqui) propria.recarregar();
    if (aoMudar) aoMudar();
    else acompanhamento?.recarregar();
  };
  const [modo, setModo] = useState<Modo | null>(null);
  const [filtro, setFiltro] = useState<FiltroPastas>(PASTAS_SEM_FILTRO);
  const { avisar } = useAviso();
  // Saídas para outra tela passam pela guarda (os dados do aluno podem estar em edição na ficha, D7); fechar a Folha da
  // pasta vai junto, para o "Continuar editando" deixar a Folha aberta como estava.
  const { confirmar } = useSaidaGuardada();
  const [excluir, setExcluir] = useState<PastaResumo | null>(null);
  const [salvarModelo, setSalvarModelo] = useState<PastaResumo | null>(null);
  const [finalizar, setFinalizar] = useState<PastaResumo | null>(null);
  // Pasta aberta na folha com as ações e os planos; guarda só o id para refletir o que a lista recarrega.
  const [abertaId, setAbertaId] = useState<string | null>(pastaInicialId??null);
  // "Mais ações" da pasta (salvar como pacote, excluir): menu à parte, para a folha ter uma ação principal só.
  const [menuPasta, setMenuPasta] = useState<PastaResumo | null>(null);
  const visiveis = filtrarPastas(dados ?? [], filtro);
  const aberta = dados?.find((p) => p.id === abertaId) ?? null;
  // Filtros dos Registros e a etapa "Filtros de registros" desta folha (sem painel por cima): moram aqui porque a etapa
  // troca o título, o corpo e o rodapé da folha. Outra pasta (ou fechar) começa sem filtro e fora da etapa.
  const [filtrosDosRegistros, setFiltrosDosRegistros] = useState<FiltrosDeRegistros>(REGISTROS_SEM_FILTRO);
  const etapa = useEtapaDeFiltros({ valor: filtrosDosRegistros, limpo: REGISTROS_SEM_FILTRO, aoAplicar: setFiltrosDosRegistros });
  const [abertaAntes, setAbertaAntes] = useState(abertaId);
  // "Novo …" da aba aberta: o botão mora no cabeçalho de "Planos desta pasta" e a folha do plano novo, no `CartaoPlanos` do tipo.
  const [novoTipo, setNovoTipo] = useState<TipoPlano | null>(null);
  if (abertaId !== abertaAntes) {
    setAbertaAntes(abertaId);
    setFiltrosDosRegistros(REGISTROS_SEM_FILTRO);
    etapa.reiniciar();
    setNovoTipo(null);
  }
  const [escolher, setEscolher] = useState(false);
  const [modelo, setModelo] = useState<Receita | null>(null);
  const [geracao, setGeracao] = useState(0);
  // "Copiar pasta para outro aluno" (D7), aberto pelo ⋯ da pasta.
  const [copiar, setCopiar] = useState<PastaResumo | null>(null);
  // "Mover para outra pasta" do ⋯ do plano e, depois, a oferta de excluir a pasta que ficou sem plano (nunca sozinha).
  const [movendo, setMovendo] = useState<{ tipo: TipoPlano; plano: PlanoResumo } | null>(null);
  const [ficouVazia, setFicouVazia] = useState<PastaResumo | null>(null);
  // Planos da pasta em foco (Folha, ⋯ ou cópia), carregados uma vez: os cartões de plano, o "Publicar tudo" e a cópia
  // usam a mesma lista. As listas são do aluno inteiro (a chave não leva a pasta), então já buscam com a lista de
  // pastas na tela, sem nenhuma em foco: o selo "Rascunho" da lista usa as mesmas, sem um segundo pedido. A soma das
  // gerações (as duas só sobem) busca de novo quando esta lista ou outra parte da ficha mexe nas pastas.
  const emFoco = aberta ?? menuPasta ?? copiar;
  const planosEmFoco = usePlanosDaPasta(alunoId, emFoco?.id ?? dados?.[0]?.id ?? null, geracao + geracaoExterna);
  // Selo "Rascunho" na lista (guia de 11/11, pág. 33): lista de um tipo que falhou, ainda não chegou ou que a pessoa não
  // lê fica desconhecida e a pasta fica sem selo (`pastaSoComRascunho`), nunca "rascunho" por palpite.
  const conhecida = (c: { erro: unknown; dados: PlanoResumo[] | null | undefined }) => (c.erro ? null : c.dados ?? null);
  const { cargas } = planosEmFoco;
  const listasDePlanos = { treino: conhecida(cargas.treino), dieta: conhecida(cargas.dieta), mobilidade: conhecida(cargas.mobilidade) };
  const emRascunho = (id: string) => pastaSoComRascunho(planosDaPasta(id, listasDePlanos, temFuncionalidade('MOBILIDADE')));
  // "Vigente" no cabeçalho da Folha (guia premium, pág. 8) vem só da regra da API (`PastaVigente`), nunca da data; falhou
  // ou nenhuma = sem "Vigente". Também decide o prazo (lista e Folha): a vigente vencida fica vermelha mesmo renovada.
  const { dados: vigentePropria } = useCarregarDaFicha(buscarAqui ? `pasta-vigente:${alunoId}:${geracao}:${geracaoExterna}` : null, () => pastaVigenteDoAluno(alunoId));
  const idDaVigente = (buscarAqui ? vigentePropria?.pasta : acompanhamento.dados?.pasta)?.id ?? null;
  // A atualização fecha o período da pasta: vem junto na lista e na folha (dado sensível, só com ATUALIZACAO_LER).
  const verAtualizacoes = pode('ATUALIZACAO_LER');
  const { dados: atualizacoes, recarregar: recarregarAtualizacoes } = useCarregarDaFicha(verAtualizacoes ? `atualizacoes-pastas:${alunoId}` : null, async () => {
    const [atual, historico] = await Promise.all([atualizacaoDoAluno(alunoId), atualizacoesDoAluno(alunoId)]);
    return { atual, historico };
  });
  useRevalidarAoVoltar(recarregarAtualizacoes);
  const daPasta = (id: string) => atualizacoes ? atualizacaoDaPasta(id, atualizacoes.atual, atualizacoes.historico) : null;
  // Com a atualização da pasta aberta para revisar, a ação principal da folha passa a ser revisá-la.
  const revisarNaFolha = !!aberta && verAtualizacoes && daPasta(aberta.id)?.fase === 'ENVIADA' && pode('ATUALIZACAO_RESPONDER');

  const aoSalvar = () => {
    setModo(null);
    setGeracao((g) => g + 1);
    recarregar();
    recarregarAtualizacoes();
  };
  const renovacao = useRenovarPasta(diasAtualizacao, aoSalvar);
  // Publicar muda o plano em uso: os selos, a lista e o resumo da ficha buscam de novo (a Folha continua aberta).
  const aoPublicar = () => {
    setGeracao((g) => g + 1);
    recarregar();
  };
  const podePublicarAlgo = pode(PERMISSOES_DO_PLANO.treino.publicar) || pode(PERMISSOES_DO_PLANO.dieta.publicar);
  // Cabeçalho da Folha (27/11): o título é a pasta pelo período, nunca o nome técnico; um selo só na linha de situação.
  const tituloDaAberta = aberta ? tituloDaFolhaDaPasta(aberta, hoje) : '';
  const situacaoDaAberta = aberta ? situacaoDaPasta(aberta, dados ?? [], aberta.id === idDaVigente, hoje) : null;
  // Abas dos planos da Folha: só os tipos que a pessoa lê. A aba escolhida é estado local (visão dentro da folha, não passo
  // do histórico); tipo que sumiu cai no primeiro. A contagem só aparece com a lista do tipo carregada e sem erro
  // (desconhecida nunca vira 0).
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const tiposVisiveis = TIPOS_DOS_PLANOS.filter((t) => pode(PERMISSOES_DO_PLANO[t].ler));
  const [tipoDoPlano, setTipoDoPlano] = useState<TipoPlano>('treino');
  const tipoAberto = tiposVisiveis.includes(tipoDoPlano) ? tipoDoPlano : (tiposVisiveis[0] ?? 'treino');
  const contagemDoTipo = (t: TipoPlano) => {
    const c = planosEmFoco.cargas[t];
    return aberta && !c.erro && c.dados ? c.dados.filter((p) => p.pastaId === aberta.id).length : undefined;
  };
  const publicacao = usePublicarDaPasta({
    pasta: aberta, tituloDaPasta: tituloDaAberta, alunoNome, planos: planosEmFoco.planos, versoes: planosEmFoco.versoes,
    carregando: planosEmFoco.carregando, atualizando: planosEmFoco.atualizando, falhou: planosEmFoco.falhou,
    aoTentarDeNovo: planosEmFoco.recarregarFalhas, aoPublicar, aoRecarregar: aoPublicar, aoNavegar: () => setAbertaId(null),
    principal: !revisarNaFolha, podePublicarAlgo,
  });
  const comRodape = !etapa.aberta && publicacao.visivel;
  return (
    <>
      <Cartao
        titulo="Pastas de plano"
        descricao="Cada pasta junta o treino, a dieta e a mobilidade de um período."
        recolhivel
        recolhido={false} // único bloco da aba Planos: seção única nasce aberta (design 4.8)
        acoes={<>
          {podeAplicarModelo('PASTA_PLANO', pode) ? <Botao rotulo="Usar pacote" tipo="acao" Icone={Package} aoTocar={() => setEscolher(true)} /> : null}
          <Permitido codigo="PASTA_ALTERAR"><Botao rotulo="Nova pasta" Icone={FolderPlus} aoTocar={() => setModo({ tipo: 'nova' })} /></Permitido>
        </>}>
        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
        {!dados && carregando ? <Esqueleto /> : null}
        {dados && dados.length === 0 ? (
          <Vazio titulo="Sem pastas" texto="As pastas reúnem o treino, a dieta e a mobilidade do período." />
        ) : null}
        {/* Filtro do cartão (painel "Filtros de pastas"): o aluno é o contexto, não conta nem vira etiqueta. Estado local. */}
        {dados && dados.length > 0 ? (
          <BarraDeFiltros valor={filtro} limpo={PASTAS_SEM_FILTRO} aoAplicar={setFiltro} chips={chipsDasPastas(filtro)} aoTirar={() => setFiltro(PASTAS_SEM_FILTRO)}
            painelLateral={{ titulo: 'Filtros de pastas' }}
            resultado={{ itens: { um: 'pasta', varios: 'pastas' }, contar: (f) => filtrarPastas(dados, f).length }}
            seletores={(f, mudar) => <SeletoresDasPastas filtro={f} aoMudar={mudar} alunoNome={alunoNome} />} />
        ) : null}
        {dados && dados.length > 0 && visiveis.length === 0 ? (
          <Vazio titulo="Nenhuma pasta nesta situação" texto={filtro === 'abertas' ? 'Todas as pastas estão concluídas.' : 'Nenhuma pasta foi concluída ainda.'}
            acao={{ rotulo: 'Limpar filtros', aoTocar: () => setFiltro(PASTAS_SEM_FILTRO) }} />
        ) : null}
        {/* Tela larga (24/11): as pastas ganham colunas (de cima para baixo) em vez de linhas esticadas. Uma pasta só ocupa a
            largura do cartão (D1, 25/11): numa coluna de duas sobrava uma faixa vazia à direita em 1920 (`Infinity` = uma coluna). */}
        {visiveis.length > 0 ? <ListaEmColunas minimo={visiveis.length > 1 ? MINIMO_DA_COLUNA_COM_ACOES : Infinity}>
        {visiveis.map((p) => (
          <LinhaPasta key={p.id} pasta={p} vigente={situacaoDaPasta(p, dados ?? [], p.id === idDaVigente, hoje)?.texto === 'Vigente'} atualizacao={daPasta(p.id)} rascunho={!p.concluidaEm && emRascunho(p.id)} prazo={prazoDaPasta(p, dados ?? [], hoje, p.id === idDaVigente)} aoAbrir={() => setAbertaId(p.id)} hoje={hoje}
            aoRevisar={(a) => confirmar(() => router.push(caminhoAtualizacaoTreinador(a)))}
            aoRenovar={pode('PASTA_ALTERAR') && precisaRenovar(p, dados ?? [], hoje) ? () => renovacao.pedir(p) : undefined} />
        ))}
        </ListaEmColunas> : null}
      </Cartao>
      {aberta ? (
        // Com a etapa dos Registros aberta, a mesma folha (mesma largura e rolagem) mostra só ela; o resto fica escondido,
        // montado, para voltar como estava.
        <Folha visivel titulo={etapa.aberta ? 'Filtros de registros' : tituloDaAberta} largura={LARGURA_EDITOR}
          aoFechar={etapa.aberta ? etapa.fechar : () => setAbertaId(null)}
          rodape={etapa.aberta ? etapa.rodape : comRodape ? publicacao.rodape : undefined}>
          <View style={etapa.aberta ? estilos.escondido : estilos.corpoDaPasta}>
          {/* Linha de situação (27/11): um selo só (Vigente, Vencida há N dias, Período encerrado ou Concluída) e o período com a duração, em
              texto secundário, à esquerda; à direita "Finalizar" ou "Reabrir" (secundário: o primário da folha é o
              "Publicar alterações" do rodapé, ou o "Revisar" com a atualização para revisar), o ⓘ com a ordem sugerida para
              renovar e o ⋯ (editar, copiar, renovar, pacote, excluir). No celular o grupo da direita desce, ainda à direita.
              O balão sobe por cima do que vem embaixo enquanto está aberto. */}
          <View style={[estilos.topoDaPasta, ajudaAberta && estilos.porCima]}>
            <View style={estilos.selosDaFolha}>
              {situacaoDaAberta ? <Selo texto={situacaoDaAberta.texto} tipo={situacaoDaAberta.tipo} ponto /> : null}
              <Texto numerico variante="suave">{periodoDaFolhaDaPasta(aberta, hoje)}</Texto>
            </View>
            <View style={estilos.acoesDoTopo}>
              {aberta.concluidaEm ? (
                <Permitido codigo="PASTA_ALTERAR"><Botao rotulo="Reabrir pasta" Icone={RotateCcw} tipo="secundario" aoTocar={() => {
                  reabrirPasta(aberta.id).then(() => { avisar('Pasta reaberta.', 'sucesso'); recarregar(); }, (e: unknown) => avisar(textoDoErro(e), 'perigo'));
                }} /></Permitido>
              ) : (
                <Permitido codigo="PASTA_ALTERAR"><Botao rotulo="Finalizar pasta" Icone={CheckCircle2} tipo="secundario" aoTocar={() => { setAbertaId(null); setFinalizar(aberta); }} /></Permitido>
              )}
              <DicaDeTexto rotulo={TITULO_DO_FECHAR_O_PERIODO} titulo={TITULO_DO_FECHAR_O_PERIODO} texto={TEXTO_DA_ORDEM_DA_RENOVACAO}
                rotuloDosItens={TITULO_ORDEM_DA_RENOVACAO} itens={ITENS_DA_ORDEM}
                aoMudar={setAjudaAberta} />
              {temAcaoNoMenuDaPasta(pode) ? <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações da ${tituloDaAberta.replace(/^Pasta/, 'pasta')}`} aoTocar={() => { setAbertaId(null); setMenuPasta(aberta); }} /> : null}
            </View>
          </View>
          <CartaoDasProximasSemanas alunoId={alunoId} />
          {/* As atualizações da pasta (passo 3 de `docs/planos/atualizacoes-recorrentes-11-12.md`) são o motivo de abrir a pasta:
              logo abaixo do topo. Cada item tem o próprio questionário, trocado na linha dele. */}
          <AtualizacoesDaPasta pasta={aberta} destaque={revisarNaFolha} geracao={geracao + geracaoExterna}
            aoAbrir={(id) => confirmar(() => { setAbertaId(null); router.push(caminhoAtualizacaoTreinador({ id, alunoId })); })}
            aoMudar={() => { recarregar(); recarregarAtualizacoes(); }} />
          {/* Planos numa área só (bloco F): abas Treino | Dieta | Mobilidade com a contagem; o "+ Novo …" da aba ativa fica no
              cabeçalho do cartão, à direita do título, como as ações das outras folhas (08/12: na linha das abas ele encostava
              na divisória). Cor de ação: é o que cria (tabela de botões); a altura e o raio são os dos outros. A publicação mora no rodapé fixo da Folha, que só existe com alteração para publicar; aqui fica só o
              resultado de uma tentativa que não publicou (erros por plano, avisos, conflito). */}
          {tiposVisiveis.length ? (
            <Cartao titulo="Planos desta pasta" descricao="O aluno só vê o que está publicado."
              acoes={podeCriarPlano(tipoAberto, pode, temFuncionalidade)
                ? <Botao rotulo={rotuloDoNovoPlano(tipoAberto)} tipo="acao" Icone={Plus} aoTocar={() => setNovoTipo(tipoAberto)} /> : undefined}>
              <Abas key={aberta.id} abas={tiposVisiveis.map((t) => ({ valor: t, rotulo: ROTULO_DO_TIPO[t], contagem: contagemDoTipo(t) }))}
                ativa={tipoAberto} aoMudar={setTipoDoPlano}>
                <CartaoPlanos key={tipoAberto} tipo={tipoAberto} alunoId={alunoId} pasta={aberta} geracao={geracao} carga={planosEmFoco.cargas[tipoAberto]} aoNavegar={() => setAbertaId(null)} aoMudarLiberacao={recarregar}
                  aoMover={(plano) => setMovendo({ tipo: tipoAberto, plano })}
                  novo={{ aberto: novoTipo === tipoAberto, aoMudar: (v) => setNovoTipo(v ? tipoAberto : null) }} />
              </Abas>
              {publicacao.resultado}
            </Cartao>
          ) : null}
          {publicacao.lista}
          </View>
          {movendo ? (
            <MoverPlano tipo={movendo.tipo} origem={aberta} pastas={dados ?? []} vigenteId={idDaVigente} listas={listasDePlanos} hoje={hoje}
              // A versão vem da lista: depois de um conflito ela recarrega e a nova tentativa já vale.
              plano={listasDePlanos[movendo.tipo]?.find((p) => p.id === movendo.plano.id) ?? movendo.plano}
              aoFechar={() => setMovendo(null)}
              aoFalhar={() => { recarregar(); for (const c of Object.values(planosEmFoco.cargas)) c.recarregar(); }}
              aoMover={(destino, origemVazia) => {
                setMovendo(null);
                avisar(`Plano movido para a ${tituloDaFolhaDaPasta(destino, hoje).replace(/^Pasta/, 'pasta')}.`, 'sucesso');
                if (origemVazia) setFicouVazia(aberta);
                relerListas(alunoId);
                aoPublicar();
              }} />
          ) : null}
          <Permitido codigo="REGISTRO_LER"><CartaoRegistros aluno={{ id: alunoId, nome: alunoNome }} pasta={aberta} filtros={filtrosDosRegistros} aoMudarFiltros={setFiltrosDosRegistros} etapa={etapa} /></Permitido>
        </Folha>
      ) : null}
      {menuPasta ? <FolhaDeAcoes titulo={tituloDaFolhaDaPasta(menuPasta, hoje)} aoFechar={() => setMenuPasta(null)} acoes={[
        pode('PASTA_ALTERAR') ? { rotulo: 'Editar pasta', detalhe: 'Título e período.', Icone: Pencil, aoTocar: () => setModo({ tipo: 'editar', pasta: menuPasta }) } : null,
        pode('PASTA_ALTERAR') ? { rotulo: 'Copiar para outro período', detalhe: 'Você escolhe o título e as datas e, se quiser, já inicia a pasta nova.', Icone: Copy, aoTocar: () => setModo({ tipo: 'replicar', pasta: menuPasta }) } : null,
        pode('PASTA_ALTERAR') ? { rotulo: 'Renovar para o próximo ciclo', detalhe: 'Próximo período com as datas automáticas; dá para já iniciar a pasta nova.', Icone: Copy, aoTocar: () => renovacao.pedir(menuPasta) } : null,
        podeSalvarPastaComoModelo(pode) ? { rotulo: 'Salvar como pacote', detalhe: 'Para usar com outros alunos.', Icone: BookmarkPlus, aoTocar: () => setSalvarModelo(menuPasta) } : null,
        pode('PASTA_ALTERAR') && pode('ALUNO_LER') ? {
          rotulo: 'Copiar pasta para outro aluno',
          // Sem o *_ALTERAR de um tipo presente, a folha abre com o motivo e o "Copiar pasta" desabilitado.
          detalhe: (planosEmFoco.planos ? motivoParaNaoCopiar(planosEmFoco.planos, pode) : null) ?? 'Pasta nova no outro aluno, com os planos em rascunho.',
          Icone: Users,
          aoTocar: () => setCopiar(menuPasta),
        } : null,
        pode('PASTA_ALTERAR') ? { rotulo: 'Excluir pasta', Icone: Trash2, perigo: true, aoTocar: () => setExcluir(menuPasta) } : null,
      ]} /> : null}
      {escolher ? <FolhaReceitas tipo="PASTA_PLANO" titulo="Pacote (treino, dieta e mobilidade)" aoFechar={() => setEscolher(false)} aoUsar={(r) => { setEscolher(false); setModelo(r); }} /> : null}
      {modelo ? <AplicarAoAluno modelo={modelo} alunoInicial={alunoId} aoFechar={() => setModelo(null)} aoAplicar={() => { setModelo(null); aoSalvar(); avisar('Pasta copiada como rascunho.', 'sucesso'); }} /> : null}
      {salvarModelo ? <FolhaSalvarReceita tipo="PASTA_PLANO" titulo="Salvar pasta como pacote" explicacao="Copia os rascunhos de treino e dieta desta pasta para reutilizar em outros alunos." aoFechar={() => setSalvarModelo(null)} aoSalvar={(nome, descricao) => salvarPastaComoModelo(salvarModelo.id, nome, descricao)} /> : null}
      {copiar ? <CopiarPastaParaAluno pasta={copiar} planos={planosEmFoco.planos} carregandoPlanos={planosEmFoco.carregando} aoFechar={() => setCopiar(null)}
        aoCopiar={(destinoId, nome, pulados) => {
          setCopiar(null);
          avisar(mensagemPastaCopiada(nome, pulados), 'sucesso', { rotulo: rotuloAbrirFicha(nome), aoTocar: () => confirmar(() => router.push(`/treinador/alunos/${encodeURIComponent(destinoId)}`)) });
        }} /> : null}
      {renovacao.painel}
      <PainelConfirmacao visivel={!!ficouVazia} titulo="A pasta ficou sem plano" rotuloCancelar="Manter a pasta" rotuloConfirmar="Excluir pasta" perigo
        mensagem={ficouVazia ? `Quer excluir a ${tituloDaFolhaDaPasta(ficouVazia, hoje).replace(/^Pasta/, 'pasta')} (“${ficouVazia.titulo}”)? Ela sai da lista. Os registros do aluno são preservados.` : ''}
        aoCancelar={() => setFicouVazia(null)} aoConfirmar={() => {
          if (!ficouVazia) return; const id = ficouVazia.id; setFicouVazia(null);
          excluirPasta(id, true).then(() => { setAbertaId(null); aoSalvar(); }, (e: unknown) => {
            avisar(textoDoErro(e), 'perigo');
            // Entrou um plano nesse meio tempo: a tela busca de novo para mostrá-lo.
            if (e instanceof ErroApi && e.codigo === 'PASTA_COM_PLANOS') aoPublicar();
          });
        }} />
      <PainelConfirmacao visivel={!!excluir} titulo={`Excluir pasta “${excluir?.titulo ?? ''}”?`} mensagem="A pasta e seus planos saem da lista. Os planos deixam de estar ativos; versões publicadas e registros dos alunos são preservados." rotuloConfirmar="Excluir pasta e planos" perigo aoCancelar={() => setExcluir(null)} aoConfirmar={() => {
        if (!excluir) return; const id = excluir.id; setExcluir(null);
        excluirPasta(id).then(aoSalvar, (e: unknown) => avisar(textoDoErro(e), 'perigo'));
      }} />
      {/* A chave remonta a folha quando o aviso de "Editar pasta" abre a cópia: título e datas nascem de novo. */}
      {modo ? <FolhaPasta key={modo.tipo === 'nova' ? 'nova' : `${modo.tipo}:${modo.pasta.id}`} alunoId={alunoId} modo={modo} diasAtualizacao={diasAtualizacao} pastas={dados ?? []}
        historico={atualizacoes?.historico ?? []} aoCopiar={(pasta) => setModo({ tipo: 'replicar', pasta })} aoFechar={() => setModo(null)} aoSalvar={aoSalvar} /> : null}
      {finalizar ? <FolhaFinalizar pasta={finalizar} alunoId={alunoId} atualizacao={daPasta(finalizar.id)} aoFechar={() => setFinalizar(null)} aoFinalizar={(comPeso) => { setFinalizar(null); aoSalvar(); if (comPeso) aoGravarPeso?.(); }} /> : null}
    </>
  );
}

/** Painel "Filtros de pastas": o aluno do cartão só como leitura (contexto) e a situação. */
function SeletoresDasPastas({ filtro, aoMudar, alunoNome }: { filtro: FiltroPastas; aoMudar: (f: FiltroPastas) => void; alunoNome: string }) {
  return (
    <>
      {alunoNome ? <GrupoDoPainel titulo="Identificação" primeiro><CampoLeitura rotulo="Aluno" valor={alunoNome} /></GrupoDoPainel> : null}
      <GrupoDoPainel titulo="Situação" primeiro={!alunoNome}>
        <UmaOpcao rotulo="Situação da pasta" opcoes={FILTROS_PASTAS} valor={filtro} aoMudar={aoMudar} />
      </GrupoDoPainel>
    </>
  );
}

/**
 * Uma pasta na lista: nome, período, o prazo (`prazoDaPasta`: vencida em vermelho, perto do fim em âmbar, a mesma regra do
 * Resumo e da Folha) e a situação da atualização (o selo diz de quê). Tocar abre a folha com as ações e os planos. Na pasta que pede trabalho, as ações do dia ficam na própria linha: "Revisar atualização" e "Renovar".
 * Os botões ficam fora da área de toque da linha (botão dentro de botão não funciona no leitor de tela). Desde 09/12 eles ficam
 * à direita da linha quando cabem (descem para baixo dela no celular): a pasta com ação tinha uma faixa a mais e, com as pastas
 * em colunas (`ListaEmColunas`), a coluna dela passava ~56 px das outras (regra "sem faixa vazia embaixo das colunas").
 */
function LinhaPasta({ pasta, vigente, atualizacao, rascunho, prazo, hoje, aoAbrir, aoRevisar, aoRenovar }: {
  pasta: PastaResumo; vigente: boolean; atualizacao: Atualizacao | null; rascunho: boolean; prazo: PrazoDaPasta | null; hoje: string; aoAbrir: () => void;
  aoRevisar: (a: Atualizacao) => void; aoRenovar?: () => void;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const concluida = !!pasta.concluidaEm;
  const situacao = atualizacao?.dataAtualizacao ? statusAtualizacaoTreinador(atualizacao, hoje) : null;
  const revisar = atualizacao?.fase === 'ENVIADA' && pode('ATUALIZACAO_LER') ? atualizacao : null;
  const Icone = concluida ? FolderCheck : Folder;
  // Pasta sem datas: "Não definido" (guia de 11/11, pág. 33), não um "Sem período" que parece erro.
  const periodoTexto = !pasta.inicio && !pasta.fim ? 'Não definido' : periodoCurto(pasta.inicio, pasta.fim, hoje);
  // Plano agendado (bloco E): a menor data entre os planos da pasta.
  const agendado = pasta.liberarEm ? rotuloAgendado(pasta.liberarEm) : null;
  return (
    <View style={[estilos.linha, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Pasta ${pasta.titulo}, ${concluida ? 'concluída' : 'aberta'}${vigente ? ', vigente' : ''}${rascunho ? ', rascunho' : ''}${prazo ? `, ${prazo.texto.toLowerCase()}` : ''}${agendado ? `, ${agendado.toLowerCase()}` : ''}, período ${periodoTexto}${situacao ? `, ${situacao.texto}` : ''}. Abrir.`}
        onPress={aoAbrir}
        style={(estado) => [estilos.linhaToque, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
        {/* Ícone neutro: a marca não diz situação; quem diz é o selo. */}
        <View style={[estilos.icone, { backgroundColor: cores.superficie3 }]}>
          <Icone size={22} color={concluida ? cores.textoSuave : cores.texto} />
        </View>
        {/* Título, selos e período numa linha de leitura só (guia de 11/11, pág. 33); quebra no celular. */}
        <View style={estilos.linhaTextos}>
          <Texto numerico style={estilos.linhaTitulo}>{pasta.titulo}</Texto>
          {vigente ? <Selo texto="Vigente" tipo="sucesso" ponto /> : null}
          {rascunho ? <Selo texto="Rascunho" tipo="atencao" /> : null}
          {concluida ? <Selo texto="Concluída" tipo="neutro" /> : null}
          {prazo ? <Selo texto={prazo.texto} tipo={prazo.tipo} Icone={ICONE_DO_SELO[prazo.tipo]} /> : null}
          {situacao ? <Selo texto={situacao.texto} tipo={situacao.tipo} Icone={ICONE_DO_SELO[situacao.tipo]} /> : null}
          {agendado ? <Selo texto={agendado} tipo="neutro" Icone={CalendarClock} /> : null}
          <Texto numerico variante="suave">Período: {periodoTexto}</Texto>
        </View>
        <ChevronRight size={20} color={cores.textoSuave} />
      </Pressable>
      {revisar || aoRenovar ? (
        <LinhaDeAcoes style={estilos.acoesDaLinha}>
          {revisar ? <Botao rotulo="Revisar atualização" tipo="secundario" aoTocar={() => aoRevisar(revisar)} /> : null}
          {aoRenovar ? <Botao rotulo="Renovar" rotuloAcessivel={`Renovar a pasta ${pasta.titulo} para o próximo ciclo`} tipo="secundario" Icone={Copy} aoTocar={aoRenovar} /> : null}
        </LinhaDeAcoes>
      ) : null}
    </View>
  );
}

function FolhaPasta({ alunoId, modo, diasAtualizacao, pastas, historico, aoCopiar, aoFechar, aoSalvar }: {
  alunoId: string; modo: Modo; diasAtualizacao: number | null; pastas: readonly PastaResumo[]; historico: readonly Atualizacao[];
  aoCopiar: (pasta: PastaResumo) => void; aoFechar: () => void; aoSalvar: () => void;
}) {
  const hoje = useHojeIso();
  const { avisar } = useAviso();
  const origem = modo.tipo === 'nova' ? null : modo.pasta;
  const origens = modo.tipo === 'nova' ? pastasParaCopiarNaNova(pastas) : [];
  const sugestao = modo.tipo === 'replicar' && origem ? proximoPeriodo(origem) : modo.tipo === 'nova' ? periodoInicial(hoje, diasAtualizacao) : null;
  const [titulo, setTitulo] = useState(modo.tipo === 'editar' && origem ? origem.titulo : '');
  const [inicio, setInicio] = useState(sugestao ? sugestao.inicio : origem && modo.tipo === 'editar' ? dataParaTela(origem.inicio) : '');
  const [fim, setFim] = useState(sugestao ? sugestao.fim : origem && modo.tipo === 'editar' ? dataParaTela(origem.fim) : '');
  const [copiarDe, setCopiarDe] = useState<string | null>(null);
  const [finalizarOrigem, setFinalizarOrigem] = useState(FINALIZAR_ORIGEM_INICIAL);
  // Pasta nova ou réplica: o fim acompanha o início pela duração sugerida até o treinador mexer no fim (reunião de 29/10).
  // Pasta salva abre com as datas gravadas e nada é recalculado.
  const [duracao, setDuracao] = useState<number | null>(sugestao ? diasDoPeriodo(sugestao.inicio, sugestao.fim) : null);
  const [fimManual, setFimManual] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const ini = dataDaTelaNaFaixa(inicio, 'PLANEJAMENTO');
  const fi = dataDaTelaNaFaixa(fim, 'PLANEJAMENTO');
  const fimAntes = !!ini && !!fi && fi < ini;
  const valido = titulo.trim() !== '' && ini !== undefined && fi !== undefined && !fimAntes;
  const dias = diasDoPeriodo(inicio, fim);
  const enviadaEm = modo.tipo === 'editar' && ini !== undefined && fi !== undefined && !fimAntes
    ? envioAntesDeMudarAsDatas(modo.pasta, ini, fi, historico) : null;

  const mudarInicio = (texto: string) => {
    setInicio(texto);
    if (fimManual) return;
    const novoFim = fimQueAcompanha(texto, duracao);
    if (novoFim) setFim(novoFim);
  };
  const mudarFim = (texto: string) => {
    setFim(texto);
    if (duracao) setFimManual(true);
  };
  const usarDuracao = () => {
    const novoFim = fimQueAcompanha(inicio, duracao);
    if (novoFim) setFim(novoFim);
    setFimManual(false);
  };
  const escolherOrigem = (id: string | null) => {
    setCopiarDe(id);
    if (fimManual) return;
    if (!id) {
      const volta = periodoInicial(hojeIso(), diasAtualizacao);
      setInicio(volta.inicio);
      setFim(volta.fim);
      setDuracao(diasDoPeriodo(volta.inicio, volta.fim));
      return;
    }
    const pasta = origens.find((p) => p.id === id);
    if (!pasta?.fim) return;
    const proximo = proximoPeriodo(pasta);
    setInicio(proximo.inicio);
    setFim(proximo.fim);
    setDuracao(diasDoPeriodo(proximo.inicio, proximo.fim));
  };

  // Só o "Copiar para outro período" oferece finalizar a origem e iniciar a nova; o "Copiar de" da pasta nova, não.
  const copia = useCopiaDaPasta({
    origem: modo.tipo === 'replicar' ? modo.pasta : null,
    dados: { titulo: titulo.trim(), inicio: ini ?? null, fim: fi ?? null },
    finalizarOrigem, aoCopiar: aoSalvar, aoFalhar: setErro,
  });

  const salvar = () => {
    if (!valido) return;
    setErro(null);
    if (modo.tipo === 'replicar') { copia.enviar(); return; }
    const dados = { titulo: titulo.trim(), inicio: ini ?? null, fim: fi ?? null };
    setSalvando(true);
    const copiando = modo.tipo === 'nova' ? copiarDe : null;
    const chamada = copiando
      ? replicarPasta(copiando, dados)
      : modo.tipo === 'nova' ? criarPasta(alunoId, dados) : atualizarPasta(modo.pasta.id, dados);
    chamada.then(
      () => {
        avisar(copiando ? 'Pasta replicada com os treinos, dietas e mobilidades.' : 'Pasta salva.', 'sucesso');
        aoSalvar();
      },
      (e: unknown) => {
        setSalvando(false);
        setErro(e);
      },
    );
  };

  const titulos = { nova: 'Nova pasta', editar: 'Editar pasta', replicar: 'Copiar para outro período' };
  return (
    <Folha
      visivel
      titulo={titulos[modo.tipo]}
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={modo.tipo === 'replicar' ? rotuloDaCopia('copiar', copia.marcado, ini ?? null) : 'Salvar'} aoTocar={salvar} carregando={salvando || copia.enviando} desabilitado={!valido} motivo={titulo.trim() === '' ? 'Informe o título.' : 'Confira as datas de início e fim.'} />
        </>
      }>
      {modo.tipo === 'replicar' ? (
        <Texto variante="suave">
          {copia.marcado
            ? `Copia os treinos, as dietas e a mobilidade de “${modo.pasta.titulo}” como estão no editor.`
            : `Cria uma pasta nova com cópia dos treinos, das dietas e da mobilidade de “${modo.pasta.titulo}” como estão no editor (inclusive o que não foi publicado), como rascunhos.`}
        </Texto>
      ) : null}
      {modo.tipo === 'nova' && diasAtualizacao ? (
        <Texto variante="suave">
          Início e fim já vêm preenchidos pelo ciclo de atualização ({diasAtualizacao} dias). Ao mudar o início, o fim acompanha.
        </Texto>
      ) : null}
      {modo.tipo === 'editar' ? (
        <Texto variante="suave">
          O novo período vale para o treino e a dieta da pasta. Planos já publicados só mudam ao publicar de novo.
        </Texto>
      ) : null}
      {origens.length > 0 ? (
        <>
          {/* Em lista (folha com busca acima de 8): um aluno antigo tem muitas pastas concluídas, e em chips elas viravam várias linhas. */}
          <EscolhaEmFolha
            rotulo="Copiar de"
            valor={copiarDe}
            aoMudar={escolherOrigem}
            opcoes={[
              { valor: null, rotulo: 'Não copiar' },
              ...origens.map((p) => ({ valor: p.id, rotulo: `${p.titulo} · ${periodoCurto(p.inicio, p.fim)}` })),
            ]}
          />
          {copiarDe ? (
            <Texto variante="suave">Copia os treinos, as dietas e a mobilidade dessa pasta como estão no editor, como rascunhos.</Texto>
          ) : null}
        </>
      ) : null}
      <Campo rotulo="Título" valor={titulo} aoMudar={setTitulo} maxLength={120} placeholder="Ex.: Plano 17" />
      <ParDeDatas>
        <CampoData rotulo="Início" nome="Início da pasta" regra="PLANEJAMENTO" valor={inicio} aoMudar={mudarInicio} />
        <CampoData rotulo="Fim" nome="Fim da pasta" regra="PLANEJAMENTO" valor={fim} aoMudar={mudarFim} erro={fimAntes ? 'O fim vem antes do início.' : null} />
      </ParDeDatas>
      {dias ? <Texto variante="suave" numerico>Período: {inicio} a {fim} · {dias === 1 ? '1 dia' : `${dias} dias`}</Texto> : null}
      {fimManual && duracao ? (
        <View style={estilos.fimManual}>
          <Texto variante="suave">Fim ajustado à mão.</Texto>
          <Botao rotulo={`${copiarDe ? 'Usar a duração do período' : 'Usar a duração do ciclo'} (${duracao} ${duracao === 1 ? 'dia' : 'dias'})`} tipo="fantasma" aoTocar={usarDuracao} />
        </View>
      ) : null}
      {modo.tipo === 'editar' && enviadaEm ? (
        <Alerta tom="atencao" texto={`Esta pasta já tem uma atualização enviada em ${dataSemAnoCorrente(enviadaEm, hoje)}. Para um novo ciclo, prefira Copiar para outro período.`}>
          <View style={estilos.fimManual}>
            <Botao rotulo="Copiar para outro período" tipo="secundario" Icone={Copy} aoTocar={() => aoCopiar(modo.pasta)} />
          </View>
        </Alerta>
      ) : null}
      {modo.tipo === 'replicar' && podeOferecerFinalizar(modo.pasta) ? (
        <CaixaSelecao rotulo={ROTULO_FINALIZAR_ORIGEM} ajuda={ajudaDoFinalizar(copia.marcado, modo.pasta.titulo)} marcado={finalizarOrigem} aoMudar={setFinalizarOrigem} />
      ) : null}
      {copia.opcao}
      {copia.resultado}
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

function FolhaFinalizar({ pasta, alunoId, atualizacao, aoFechar, aoFinalizar }: {
  pasta: PastaResumo; alunoId: string; atualizacao: Atualizacao | null; aoFechar: () => void; aoFinalizar: (comPeso: boolean) => void;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const [hoje] = useState(hojeIso);
  // D8 (02/11): o peso e a data nascem com os da atualização desta pasta (`GET /pastas/{id}/peso-sugerido`), editáveis.
  // Só com as permissões do dado sensível, da atualização e de gravar o peso. A resposta chega depois de a folha abrir:
  // ela só PREENCHE se a pessoa ainda não mexeu em peso, data ou observação antes de ela chegar (`sugestaoParaPreencher`);
  // se mexeu, nenhum campo recebe a sugestão (a data não pula para a da atualização). A decisão vale na chegada e não
  // muda depois: mexer depois de preenchido é edição normal. Falha ou sem peso = peso vazio e data de hoje, sem erro na
  // tela. Sem edição (valor, data e observação como vieram) finalizar não grava o peso de novo: `corpoDaFinalizacao`. O
  // peso nunca vai a log.
  const sugestao = useCarregar(podeSugerirPeso(pode) ? `peso-sugerido:${pasta.id}` : null, () => pesoSugeridoDaPasta(pasta.id));
  const sugestaoChegou = !!sugestao.dados || !!sugestao.erro;
  const [mexeuAntesDaSugestao, setMexeuAntesDaSugestao] = useState(false);
  const marcarMexida = () => { if (!sugestaoChegou) setMexeuAntesDaSugestao(true); };
  const sugestaoDaPasta = sugestaoParaPreencher(sugestao.erro ? null : sugestao.dados, mexeuAntesDaSugestao);
  const sugerido = sugestaoDaPasta?.pesoKg ?? null;
  const dataInicial = dataInicialDoPeso(sugestaoDaPasta, hoje);
  const [dataDigitada, setDataDigitada] = useState<string | null>(null);
  const setData = (texto: string) => { marcarMexida(); setDataDigitada(texto); };
  const data = dataDigitada ?? dataParaTela(dataInicial);
  const [digitado, setDigitado] = useState<{ valor: number | null } | null>(null);
  const peso = digitado ? digitado.valor : sugerido;
  const setPeso = (valor: number | null) => { marcarMexida(); setDigitado({ valor }); };
  const comSugestao = sugerido !== null && peso === sugerido;
  const [observacao, setObservacaoDigitada] = useState('');
  const setObservacao = (texto: string) => { marcarMexida(); setObservacaoDigitada(texto); };
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const dataIso = dataDaTelaNaFaixa(data, 'REGISTRO');
  // Peso que a atualização enviada já gravou na data dela: só com as duas permissões (peso e atualização são sensíveis).
  const dataDoPeso = pode('ALUNO_SENSIVEL_LER') && pode('ATUALIZACAO_LER') ? dataDoPesoDaAtualizacao(atualizacao) : null;
  const pesos = useCarregar(pode('ALUNO_SENSIVEL_LER') ? `pesos-finalizar:${alunoId}:${dataDoPeso ?? ''}` : null, () => pesosDoAluno(alunoId));
  // O que o aluno informou na data escolhida fica como está (22/12): o campo vira leitura e só a observação é gravada.
  const doDia = pesoDoDia(pesos.dados ?? [], dataIso ?? null);
  const doAluno = doDia.soLeitura ? doDia.registro : null;
  const valido = dataIso !== undefined && (doAluno !== null || peso !== null || observacao.trim() === '');
  const registrado = pesoDaAtualizacao(pesos.dados, dataDoPeso);
  const formulario = { podeGravarPeso: pode('ALUNO_SENSIVEL_ALTERAR'), sugerido, peso, dataIso, dataInicial, observacao, doAluno };
  // Sugerido e intacto: já está no registro, nada a substituir nem a conferir.
  const jaRegistrado = !doAluno && pesoSugeridoSemEdicao(formulario);
  const substitui = !jaRegistrado && !doAluno && substituiPesoDaAtualizacao(dataIso, registrado, peso);

  const salvar = () => {
    if (!valido) return;
    setSalvando(true);
    setErro(null);
    const corpo = corpoDaFinalizacao(formulario);
    const comPeso = corpo.pesoKg !== null;
    finalizarPasta(pasta.id, corpo).then(
      () => {
        avisar(doAluno && comPeso ? 'Pasta finalizada e observação registrada.' : comPeso ? 'Pasta finalizada e peso registrado.' : 'Pasta finalizada.', 'sucesso');
        aoFinalizar(comPeso);
      },
      (e: unknown) => {
        setSalvando(false);
        setErro(e);
      },
    );
  };

  return (
    <Folha
      visivel
      titulo={`Finalizar “${pasta.titulo}”`}
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Permitido codigo="PASTA_ALTERAR"><Botao rotulo="Finalizar pasta" aoTocar={salvar} carregando={salvando} desabilitado={!valido} motivo={dataIso === undefined ? 'Confira a data do peso.' : 'A observação só é gravada junto com o peso.'} /></Permitido>
        </>
      }>
      <Texto variante="suave">
        Dá a pasta como concluída. Você pode reabrir a pasta depois.
      </Texto>
      <Texto variante="suave">
        Finalizar não troca o que o aluno vê: ele passa a usar a pasta nova quando você publica o treino, a dieta ou a
        mobilidade dela.
      </Texto>
      {/* Intacto, a nota junto do campo já diz o mesmo: a linha sairia repetida. */}
      {registrado && !jaRegistrado && !doAluno ? <Texto numerico>{textoDoPesoDaAtualizacao(registrado)}</Texto> : null}
      {dataDoPeso && pesos.erro ? <Texto variante="suave">Não foi possível conferir o peso da atualização.</Texto> : null}
      <Permitido codigo="ALUNO_SENSIVEL_ALTERAR">
      <Texto variante="suave">
        {doAluno ? 'O aluno informou o peso deste dia, e ele continua como está. A observação abaixo é gravada nesse registro.'
          : jaRegistrado
          ? 'Este peso já está no registro do aluno: finalizar assim não grava de novo. Mude o valor ou a data só se houver uma pesagem nova.'
          : comSugestao
            ? 'O peso entra no registro do aluno com a data e a observação abaixo. Para finalizar sem registrar peso, apague o campo.'
            : registrado
              ? 'Só preencha o peso se houver uma pesagem nova. Ele entra no registro do aluno com a data e a observação abaixo.'
              : 'O peso opcional entra no registro do aluno com a data e a observação abaixo.'}
      </Texto>
      <CampoData rotulo="Data do peso" regra="REGISTRO" valor={data} aoMudar={setData} />
      {doAluno ? <CampoLeitura rotulo="Peso informado pelo aluno (kg)" valor={pesoComCasas(doAluno.pesoKg)} numerico />
        : <CampoNumerico rotulo="Peso (opcional)" sufixo="kg" valor={peso} aoMudar={setPeso} aoDigitar={marcarMexida} />}
      {doAluno ? null : jaRegistrado && sugerido !== null ? (
        <Texto variante="suave" numerico>{notaDoPesoJaRegistrado(sugerido, sugestaoDaPasta?.data ?? null, hoje)}</Texto>
      ) : comSugestao ? <Alerta tom="atencao" texto={notaDoPesoSugerido(sugestaoDaPasta?.data ?? null)} /> : null}
      {substitui && registrado ? (
        <Alerta tom="atencao" titulo="Vai substituir o peso da atualização"
          texto={`Já há ${numeroParaTela(registrado.pesoKg, 1)} kg registrado em ${dataParaTela(registrado.data)}. Um peso por dia: finalizar com esta data troca esse peso pelo novo. Para manter os dois, use outra data.`} />
      ) : null}
      <Campo rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} maxLength={300} ajuda={doAluno ? 'Só a equipe vê esta observação.' : 'Só é gravada junto com o peso. Só a equipe vê esta observação.'} />
      </Permitido>
      {erro ? <MensagemErro texto={textoDoErro(erro)} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  fimManual: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  // Linha que quebra: os selos e o período crescem; o par Finalizar + ⓘ fica à direita (desce no celular, ainda à direita).
  topoDaPasta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(1) },
  acoesDoTopo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginLeft: 'auto' },
  porCima: { zIndex: 10 },
  // O mesmo espaço do conteúdo da `Folha` (`gap` de 1,5): embrulhar o corpo não muda a pasta.
  corpoDaPasta: { gap: espaco(1.5) },
  escondido: { display: 'none' },
  opcoesDaCopia: { gap: espaco(1) },
  selosDaFolha: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  linha: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  linhaToque: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 360,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(1.5),
    minHeight: ALVO_TOQUE + espaco(1),
    padding: espaco(1.5),
  },
  // Ao lado (centradas na altura da linha, na borda direita) ou embaixo quando não cabem.
  acoesDaLinha: { paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  icone: { width: 44, height: 44, borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
  linhaTextos: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(0.5) },
  linhaTitulo: { fontFamily: fontes.negrito, fontSize: 17, lineHeight: 23, flexShrink: 1 },
});
