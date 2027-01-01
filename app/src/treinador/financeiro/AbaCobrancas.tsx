import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AlertCircle, Plus, UserRound } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { CobrancaResponse, TotaisDasCobrancas } from '../../api/financeiroTipos';
import { aluno, exportarCobrancasFiltradas, listarCobrancas, listarInadimplentes, listarPlanosComerciais, mesesDasCobrancas } from '../../api/rotas';
import {
  atalhoDasSituacoes, cartoesDosTotais, comOAtalho, listaCrescente, naOrdemDaLista, situacaoNoVazio, type AtalhoDeCobrancas,
} from '../../dominio/atalhosDeCobrancas';
import type { AcaoDaLinha, ChaveDaAcaoDaBarra } from '../../dominio/barraDeSelecaoDeCobrancas';
import { competenciaNaLista } from '../../dominio/competenciaNaLista';
import {
  alternarNoLote, ehPagamentoOnline, emissaoDaCobranca,
  idCurtoDaCobranca, marcarPaginaNoLote, opcoesDePlanoDoFiltro, podeEntrarNoLote,
  podeRegistrarPagamento, referenciaDaCobranca, resumoDaCobranca, ROTULO_ONLINE, rotuloDaForma, rotuloDoTipoDaCobranca, seloDaCobranca, seloDaCobrancaNaTabela, seloDoTipoDaCobranca,
  temBaixaRegistrada, temDescricaoPropria,
} from '../../dominio/financeiro';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { enderecoDasCobrancas, filtrosDaAbaDeCobrancas } from '../../dominio/filtroPadraoDasCobrancas';
import {
  CHAVES_DE_COBRANCAS, chaveDasCobrancas, chipsDasCobrancas, cobrancasParaApi, comOVencimento, descricaoDasCobrancas,
  FORMAS_DO_FILTRO, limpoDasCobrancas, semOFiltroDeCobrancas, SITUACOES_DO_PAINEL, temVencimento, textoDoVencimento,
  type ChaveDoFiltroDeCobrancas, type FiltrosDeCobrancas, type FormaDoFiltro, type SituacaoDoFiltro,
} from '../../dominio/filtrosDoFinanceiro';
import { centavosParaTela, dataParaTela, SEM_DADO } from '../../dominio/formatos';
import { rotuloDoMesNumerico } from '../../dominio/mesDaCompetencia';
import { selecaoDepoisDosFiltros } from '../../dominio/painelDeFiltros';
import { podeChamarApi } from '../../dominio/permissoes';
import { escalar } from '../../dominio/preferencias';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { OPCOES_RESPONSABILIDADE } from '../EscolhaResponsabilidade';
import { CamposDePeriodo, UmaOpcao } from '../SeletoresDeFiltro';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { esquecerDaSessao, useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador } from '../../ui/CartaoDeIndicador';
import { Esqueleto } from '../../ui/Esqueleto';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { CaixaDaLinha } from '../../ui/LinhaDaLista';
import { ChipsMultiplos, type TomDoChip } from '../../ui/ChipsDeFiltro';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { NUMERICO } from '../../ui/tipografia';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { FolhaDoResultadoDaAcao, useAcoesEmLote, type ResultadoDaAcao } from './AcoesDoLote';
import { baixarCsv } from './baixarCsv';
import { BarraDeSelecaoDeCobrancas, useForaDaVista } from './BarraDeSelecaoDeCobrancas';
import { CartaoDeConferencias } from './CartaoDeConferencias';
import { FilaDoWhatsApp } from './FilaDoWhatsApp';
import { FolhaDaCobrancaAvulsa } from './FolhaDaCobrancaAvulsa';
import { FolhaDoLote } from './FolhaDoLote';
import { FolhaMudarVencimento } from './FolhaMudarVencimento';
import { FolhaRenegociar } from './FolhaRenegociar';
import { InadimplentesPorAluno } from './InadimplentesPorAluno';
import { ListaOuTabela } from './ListaOuTabela';
import { MenuDaCobranca } from './MenuDaCobranca';
import { ModalDaCobranca } from './ModalDaCobranca';
import { ExportarCobrancas, MesDasCobrancas, SegmentoDeCobrancas } from './TopoDeCobrancas';

const TAMANHO_PAGINA = 50;

/**
 * Colunas da tabela em duas medidas (financeiro, 19/11), todas com `flex` e mínimo para o espaço se dividir entre elas em
 * vez de ir todo para o aluno. Folgada (PC largo): 24 px entre colunas, Aluno com 220 no mínimo e Situação com 280 (cabe o selo
 * "Vencida há 197 dias", o do tipo e o "Online" numa linha só, 25/11).
 * Justa (de `LARGURA_DA_TABELA` até a folgada; 1280 px com o menu aberto dá uns 955 px de tabela): os mínimos de antes,
 * o Aluno com 100, a Situação com 160 (cabe "Vencida há 197 dias", ou o selo e o do tipo juntos: `SituacaoDaCobranca compacta`), e a sobra vai primeiro para o vão entre colunas, de 6 até 24 px (`vaoDaJusta`). Data, competência e valor nunca cortam (o mínimo cabe "05/10/2026" e "R$ 99.999,00"
 * em Geist Mono; o cabeçalho "COMPETÊNCIA" pede 96). Abaixo da justa as cobranças viram cartões.
 */
const MINIMOS = { id: 72, competencia: 96, data: 92, valor: 112 };
const FOLGADA = { vao: espaco(3), aluno: 220, situacao: 280 };
// D18: o ⋯ no fim da linha (48 px e mais um vão) entrou na mesma largura; o Aluno da justa cedeu 20 px e o vão mínimo 1.
const JUSTA = { vao: 5, aluno: 80, situacao: 160 };
/** A caixa do lote (44 + 12 de recuo) e o ⋯ das ações (44 + 4 de recuo, `Tabela.fim`); com o ⋯ a linha não tem recuo à direita. */
const LADOS_DA_LINHA = ALVO_TOQUE + espaco(1.5) + ALVO_TOQUE + espaco(0.5);
const VAOS = 9;
/** O "Registrar pagamento" da linha na medida folgada (31/12), antes do ⋯; na justa, "Registrar" ocupa a coluna Pagamento. */
const LARGURA_DO_REGISTRAR = 156;
/** O rótulo "Registrar" e o recuo dos lados do botão: só o rótulo cresce com a letra ampliada. */
const ROTULO_CURTO = 58;
const RECUO_DO_BOTAO = 24;
const larguraDas = (m: typeof FOLGADA) =>
  MINIMOS.id + m.aluno + MINIMOS.competencia + 3 * MINIMOS.data + MINIMOS.valor + m.situacao + VAOS * m.vao + LADOS_DA_LINHA;
/** 1376 px: a partir daqui, a medida folgada. */
const LARGURA_FOLGADA = larguraDas(FOLGADA);
/** Na medida justa, a sobra da largura vira vão (9 vãos: 7 entre colunas, o da caixa do lote e o do ⋯), de 5 a 24 px. */
const vaoDaJusta = (largura: number) =>
  Math.min(FOLGADA.vao, Math.max(JUSTA.vao, Math.floor((largura - larguraDas({ ...JUSTA, vao: 0 })) / VAOS)));
/** A medida justa pede 945 px (1280 px com o menu aberto dá uns 955 de tabela; 1225 px já são cartões). */
const LARGURA_DA_TABELA = larguraDas(JUSTA);

/** Tudo do topo numa linha (busca, mês, situação, Filtros, exportar e nova) a partir desta largura útil. */
const LARGURA_DO_TOPO_NUMA_LINHA = 1560;

const dataOuNada = (iso: string | null | undefined) => (iso ? dataParaTela(iso) : SEM_DADO);

/**
 * Cobranças dos alunos, por vencimento. "A vencer" e "Vencidas" são só filtros, sem sobreposição (a API decide pela data
 * de Brasília: de hoje em diante e antes de hoje). Tocar na linha abre a cobrança no `ModalDaCobranca` (D18), com o id no
 * endereço (`&cobranca=<id>`): o link direto abre a aba com o detalhe aberto, ← e → andam pela lista à vista (sem mexer no
 * endereço, que fica com a cobrança com que o modal abriu) e fechar tira só o `cobranca` do endereço (os filtros ficam).
 * No topo, com o recebimento online ligado, "Pagamentos para conferir" (só aparece quando há algum). Cobrança paga pelo
 * provedor leva o selo "Online".
 *
 * Topo numa linha só (21/12, `docs/planos/cobrancas-topo-21-12.md`; peças em `TopoDeCobrancas`): a busca pelo nome do aluno
 * (na API, 300 ms depois de digitar), o mês de vencimento, o segmentado (que é o filtro de situação, com a contagem do
 * servidor em cada um), o "Filtros", "Exportar CSV" (só o filtrado) e "Nova cobrança avulsa". Em telas médias o segmentado e
 * as ações descem para a segunda linha; no celular cada parte tem a sua. O painel "Filtros de cobranças"
 * (`docs/planos/filtros-laterais.md`) fica com o resto: Identificação (responsável, plano), Situação (só as que o segmentado
 * não cobre, e a forma da baixa) e Datas (emissão, pagamento), com rascunho até aplicar.
 * Tudo no endereço junto do `?aba=cobrancas` (`?meus=true&situacao=A_VENCER,PAGA&vencimento=PROXIMOS_7_DIAS` ou `&de=&ate=`,
 * `&mesVencimento=AAAA-MM&emissaoDe=&emissaoAte=&pagoDe=&pagoAte=&planoId=&forma=`), como os mini-cartões do Início abrem.
 * O segmento é lido das situações e grava só elas (`dominio/atalhosDeCobrancas.ts`): A receber (A vencer + Vencidas),
 * Inadimplentes (só Vencidas), Pagas e Todas; não vira chip. Inadimplentes em todos os meses, sem outro critério (só o
 * responsável), sem a busca e sem o aluno da ficha mostra a lista por aluno (`InadimplentesPorAluno`,
 * `GET /financeiro/inadimplentes/por-aluno`) no lugar da tabela; com um mês ou algum desses, a tabela das vencidas (da mais
 * atrasada para a menos, com o cartão extra nos Totais).
 *
 * Trocar mês ou situação não pisca: a lista anterior fica (as ações esperam) até a nova chegar, e o que já foi visto vem do
 * cache da sessão, só em memória, e é revalidado por trás.
 * Filtro padrão (19/11, `dominio/filtroPadraoDasCobrancas.ts`): sem nenhuma chave das
 * cobranças no endereço, a aba abre em A receber e Mês de vencimento: o mês atual de Brasília. O mês é só do app (a API não o filtra): vai como
 * vencimento do dia 1 ao último do mês, então avulsa e parcela de acordo entram pelo mês em que vencem. Tirar todos os
 * filtros grava `filtro=nenhum`, para recarregar e voltar não trazerem o padrão de novo; quem chega com filtro próprio
 * (Início, ficha) fica com o dele. Um aluno só chega pelo
 * endereço (`&alunoId=`, o "Ver no Financeiro" da ficha): é o contexto da lista (`FaixaDoAluno`), fica com "Limpar filtros"
 * e só sai por "Ver cobranças de todos os alunos". Valor desconhecido no endereço é ignorado.
 *
 * Com `FINANCEIRO_ALTERAR`, cada cobrança em aberto (vencida incluída) tem a caixa de marcar ao lado da linha (fora do
 * toque que a abre), e a marcada ganha o fundo suave e a borda esquerda na cor de ação (D18). A barra de seleção no topo
 * (`BarraDeSelecaoDeCobrancas`) conta as marcadas e soma os valores, limpa, seleciona as da página e traz as ações à vista:
 * "Registrar pagamento (N)" (abre a revisão obrigatória, `FolhaDoLote`), gerar links, lembrar no WhatsApp, renegociar,
 * exportar e cancelar (`useAcoesEmLote`); o que não cabe vai para "Mais". Quando ela sai da tela ao rolar, uma barra compacta
 * flutua no rodapé (só na web), com um espaço do mesmo tamanho no fim da lista para nunca cobrir a última linha. No fim de
 * cada linha, o "Registrar pagamento" à vista (31/12: abre a mesma revisão, com a mesma confirmação) e o ⋯ (`MenuDaCobranca`) fazem o mesmo com uma cobrança só, mais "Mudar vencimento". Trocar de página mantém a
 * seleção. Seleção × filtros (D9, `selecaoDepoisDosFiltros`): aplicar filtros diferentes (painel, ✕ do chip, "Limpar
 * filtros") ou mudar a busca limpa a seleção, com aviso; aplicar os mesmos filtros e Cancelar/X/Esc/fundo do painel não
 * mexem nela. Assim o lote nunca leva cobrança que a lista não mostra.
 *
 * "Nova cobrança avulsa" (`FINANCEIRO_ALTERAR`) abre o passo a passo (`FolhaDaCobrancaAvulsa`); acima da lista, os
 * totais do filtro inteiro (todas as páginas), calculados pelo servidor (`PaginaCobrancas.totais`); a avulsa aparece com
 * o selo "Avulsa" e a descrição no lugar do plano.
 *
 * Tela larga (financeiro em tela larga, 23/11): a tabela ocupa a largura toda, em todas as faixas (o painel fixo à direita
 * saiu com o modal único do D18).
 */
export function AbaCobrancas({ podeAlterar }: { podeAlterar: boolean }) {
  const hoje = useHojeEmBrasilia();
  const { pode, recebimentoOnlineHabilitado, kiwifyHabilitada, soAlunosProprios } = useSessao();
  const { avisar } = useAviso();
  const parametros = useLocalSearchParams<{
    situacao?: string; meus?: string; vencimento?: string; de?: string; ate?: string; alunoId?: string; planoId?: string; forma?: string;
    emissaoDe?: string; emissaoAte?: string; pagoDe?: string; pagoAte?: string; mesVencimento?: string; filtro?: string;
    /** A cobrança aberta no modal (link direto): só o id, nunca dado do aluno. */
    cobranca?: string;
  }>();
  // Filtro padrão das cobranças (19/11, A receber desde 30/11): sem chave das cobranças no endereço, A receber e o mês atual.
  const filtros = filtrosDaAbaDeCobrancas(parametros, hoje);
  // O atalho é lido das situações (sem chave própria no endereço); combinação do painel = nenhum escolhido.
  const atalho = atalhoDasSituacoes(filtros.situacoes);
  const [pagina, setPagina] = useState(0);
  const doEndereco = typeof parametros.cobranca === 'string' && parametros.cobranca ? parametros.cobranca : null;
  // Trocada pelo ← → com o modal aberto: fica só aqui. O endereço mantém a cobrança com que o modal abriu, então a entrada
  // da Folha e a de baixo têm o mesmo endereço e o voltar do navegador só fecha, sem reabrir noutra cobrança. A troca vale
  // só para o `cobranca` de onde saiu: se o endereço mudar por fora, ela é ignorada.
  const [trocada, setTrocada] = useState<{ de: string; id: string } | null>(null);
  const aberta = doEndereco && trocada?.de === doEndereco ? trocada.id : doEndereco;
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const [selecao, setSelecao] = useState<CobrancaResponse[]>([]);
  // A revisão tem estado próprio: com sucesso total a seleção esvazia, e o resultado precisa continuar na tela.
  const [revisando, setRevisando] = useState(false);
  // A revisão de uma cobrança só, pelo ⋯ da linha: a lista é dela (tirar daqui não mexe na seleção).
  const [revisaoDaLinha, setRevisaoDaLinha] = useState<CobrancaResponse[] | null>(null);
  const [mudandoVencimento, setMudandoVencimento] = useState<CobrancaResponse | null>(null);
  const [novaAvulsa, setNovaAvulsa] = useState(false);
  // Fora da barra do lote: cancelar tudo esvazia a seleção e a barra some, mas o resultado continua na tela.
  const [resultadoDoLote, setResultadoDoLote] = useState<ResultadoDaAcao | null>(null);
  // Também fora da barra: renegociar tira as cobranças do aberto, a seleção esvazia e a barra some com a folha aberta.
  const [renegociando, setRenegociando] = useState<CobrancaResponse[] | null>(null);
  // A fila do WhatsApp também mora fora da barra do lote: ela continua aberta mesmo se a seleção mudar.
  const [filaDoWhatsApp, setFilaDoWhatsApp] = useState<CobrancaResponse[] | null>(null);
  const busca = useAtrasado(buscaDigitada.trim(), 300);
  // Inadimplentes vira a lista por aluno (`InadimplentesPorAluno`, que só filtra o responsável) quando nada mais filtra a
  // lista; com um mês, o aluno da ficha, outro critério do painel ou a busca, continua a tabela das vencidas, que os respeita.
  const inadimplentes = atalho === 'INADIMPLENTES' && !filtros.alunoId && !busca && !filtros.mesVencimento && !temVencimento(filtros)
    && chipsDasCobrancas(filtros).every((c) => c.chave === 'responsavel');
  const { cores, fatorTexto } = useTema();
  // A largura da própria lista decide a medida das colunas (folgada ou justa).
  const { largura: larguraDaLista, aoMedir: aoMedirLista } = useFaixaDeLargura();
  // Os filtros vão junto da resposta: enquanto a nova não chega, a lista, a legenda e o vazio à vista são os destes. A lista é
  // buscada também com a de alunos à vista: as contagens dos segmentos vêm nela.
  const lista = useCarregarDaSessao(`cobrancas:${chaveDasCobrancas(filtros, busca)}|${hoje}|${pagina}`, async () => {
    const [cobrancas, porAluno] = await Promise.all([
      listarCobrancas({ ...cobrancasParaApi(filtros, hoje), busca: busca || undefined, pagina }),
      inadimplentes ? listarInadimplentes({ meus: filtros.meus, pagina: 0, ordem: 'DIAS' }) : undefined,
    ]);
    return { ...cobrancas, porAluno, filtros, busca };
  }, { validade: 0 });
  // Quantas cobranças cada mês tem, para a grade do seletor: uma chamada só, que não muda ao trocar de mês (o vencimento fica de
  // fora da chave e do pedido). Falhou: a grade funciona sem os números.
  const meses = useCarregarDaSessao(`cobrancas:meses|${chaveDasCobrancas(comOVencimento(filtros, null), busca)}|${hoje}`,
    () => mesesDasCobrancas({ ...cobrancasParaApi(filtros, hoje), busca: busca || undefined }).catch(() => null), { validade: 0 });
  // Planos ativos e arquivados (uma cobrança antiga pode ser de um plano já arquivado); falha deixa o filtro sem opções.
  const planos = useCarregar('planos-do-filtro-de-cobrancas', () =>
    Promise.all([listarPlanosComerciais(false), listarPlanosComerciais(true)]).then(([a, b]) => [...a, ...b]).catch(() => []));
  const nomeDoPlano = (id: string) => (planos.dados ?? []).find((p) => p.id === id)?.nome ?? null;
  const limparSelecao = () => {
    if (selecao.length > 0) avisar('A seleção de cobranças foi limpa porque a lista mudou.', 'neutro');
    setSelecao([]);
  };
  // Trocar um filtro troca o endereço sem empilhar histórico (a aba fica), volta à página 1 e limpa a seleção. Os mesmos
  // filtros de antes (Aplicar sem mudar nada) não fazem nada.
  const aplicar = (novos: FiltrosDeCobrancas) => {
    const antes = chaveDasCobrancas(filtros, busca);
    const depois = chaveDasCobrancas(novos, busca);
    if (antes === depois) return;
    const { aviso } = selecaoDepoisDosFiltros(lote, antes, depois);
    if (aviso) avisar(aviso, 'neutro');
    setSelecao([]);
    setPagina(0);
    // Sem nenhum filtro, `filtro=nenhum`: o padrão não volta ao recarregar.
    router.setParams(paraSetParams(CHAVES_DE_COBRANCAS, enderecoDasCobrancas(novos)));
  };
  // Uma baixa ou um cancelamento muda qualquer combinação guardada: some o cache todo das cobranças, não só esta chave.
  const daLista = useRef(() => {});
  useEffect(() => { daLista.current = () => { lista.recarregar(); meses.recarregar(); }; });
  const recarregar = useCallback(() => { esquecerDaSessao('cobrancas:'); daLista.current(); }, []);
  // Ao voltar para a tela, recarrega; na chegada, a busca acima já basta.
  const chegou = useRef(false);
  useFocusEffect(useCallback(() => { if (chegou.current) recarregar(); chegou.current = true; }, [recarregar]));
  const dados = lista.dados;
  // Filtro novo ainda carregando: as linhas à vista são as do filtro anterior, então a lista fica parada (sem toque nem lote).
  const desatualizada = !!lista.dadosDeOutraChave;
  // Esmaece só se demorar: resposta rápida troca direto, sem piscar.
  const esmaecida = useAtrasado(desatualizada, 150) && desatualizada;
  const vista = dados?.filtros ?? filtros;
  const buscaDaVista = dados?.busca ?? busca;
  const atalhoDaVista = atalhoDasSituacoes(vista.situacoes);
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  // O aluno de quem chegou pela ficha: o nome vem da ficha (`GET /alunos/{id}`, a mesma `ALUNO_LER` que o Financeiro exige),
  // com o da lista de reserva; nunca vai ao endereço.
  const alunoDaFicha = useCarregar(filtros.alunoId ? `aluno-das-cobrancas|${filtros.alunoId}` : null, () => aluno(filtros.alunoId!));
  const nomeDoAluno = filtros.alunoId
    ? (alunoDaFicha.dadosDeOutraChave ? null : alunoDaFicha.dados?.nome) ?? dados?.itens.find((c) => c.alunoId === filtros.alunoId)?.alunoNome ?? null
    : null;
  const textoDoAluno = nomeDoAluno ?? (alunoDaFicha.carregando ? 'Carregando o aluno…' : 'Aluno escolhido');
  const barra = useRef<View>(null);
  const verTodos = () => {
    aplicar(semOFiltroDeCobrancas(filtros, 'aluno'));
    // O botão some com a faixa: no teclado o foco vai à busca, logo abaixo, em vez de cair no início da página.
    if (Platform.OS === 'web') requestAnimationFrame(() => (barra.current as unknown as HTMLElement | null)?.querySelector('input')?.focus());
  };
  const chips = chipsDasCobrancas(filtros, { plano: nomeDoPlano });
  const opcoesDePlano = [{ valor: TODOS, rotulo: 'Todos' }, ...opcoesDePlanoDoFiltro(planos.dados ?? [])];

  // A seleção usa a versão mais nova que a página mostra; a que deixou de estar em aberto (paga em outra aba) sai sozinha.
  const naPagina = new Map((dados?.itens ?? []).map((c) => [c.id, c]));
  const lote = selecao.map((s) => naPagina.get(s.id) ?? s).filter(podeEntrarNoLote);
  const marcadas = new Set(lote.map((c) => c.id));
  const comLote = podeAlterar && !!dados && dados.itens.length > 0;
  // A cobrança mexida (no modal, no ⋯ ou no lote) sai da seleção: a versão mudou ou não está mais em aberto. A lista e os totais recarregam.
  const tirarERecarregar = (ids: readonly string[]) => {
    const feitos = new Set(ids);
    setSelecao((s) => s.filter((x) => !feitos.has(x.id)));
    recarregar();
  };
  // Abrir e fechar o modal mexem só no `cobranca` do endereço, sem empilhar histórico (os filtros ficam); trocar não mexe nele.
  // Fechar esconde o modal na hora e só tira o `cobranca` depois de a Folha devolver a entrada dela no histórico: tirado antes,
  // o voltar dessa entrada cairia no endereço ainda com o `cobranca` e o modal reabriria.
  // A vez de abrir: o fechar só tira o `cobranca` se nada abriu (nem a tela saiu) enquanto a Folha devolvia a entrada.
  const [fechando, setFechando] = useState(false);
  if (fechando && !aberta) setFechando(false);
  const vezDoModal = useRef(0);
  useEffect(() => () => { vezDoModal.current += 1; }, []);
  const abrir = (id: string) => { if (desatualizada) return; vezDoModal.current += 1; setFechando(false); setTrocada(null); router.setParams({ cobranca: id }); };
  const trocar = (id: string) => { if (doEndereco) setTrocada({ de: doEndereco, id }); };
  const mostrando = !!aberta && !fechando && !inadimplentes;
  const fechar = () => {
    const vez = vezDoModal.current;
    setTrocada(null);
    setFechando(true);
    depoisDeFecharAsFolhas(() => { if (vezDoModal.current === vez) router.setParams({ cobranca: undefined }); });
  };
  const acoes = useAcoesEmLote({ aoResultado: setResultadoDoLote, aoCancelar: tirarERecarregar });
  const agirNoLote = (acao: ChaveDaAcaoDaBarra) => {
    if (desatualizada) return;
    const lista = [...lote];
    if (acao === 'REGISTRAR') setRevisando(true);
    else if (acao === 'LINKS') acoes.gerarLinks(lista);
    else if (acao === 'WHATSAPP') setFilaDoWhatsApp(naOrdemDaLista(lista, listaCrescente(filtros.situacoes)));
    else if (acao === 'RENEGOCIAR') setRenegociando(lista);
    else if (acao === 'EXPORTAR') acoes.exportar(lista);
    else acoes.pedirCancelamento(lista);
  };
  // O "Registrar pagamento" da linha ocupa lugar só quando alguma cobrança da página pode recebê-lo. Na justa não sobra largura para mais uma
  // coluna: ele fica na do Pagamento, que na cobrança em aberto não tem o que mostrar, e a coluna vai para junto do ⋯. Empilhada em cartões, o
  // Pagamento continua dentro do cartão, com o rótulo.
  const comRegistrar = comLote && dados.itens.some(podeRegistrarPagamento);
  const medida = larguraDaLista >= escalar(LARGURA_FOLGADA + (comRegistrar ? LARGURA_DO_REGISTRAR : 0), fatorTexto) ? FOLGADA : JUSTA;
  // Com a letra ampliada o "Registrar" passa da largura da data: a coluna cresce com ele, e sem lugar para isso a lista vira cartões.
  const larguraNoPagamento = Math.max(MINIMOS.data, escalar(ROTULO_CURTO, fatorTexto) + RECUO_DO_BOTAO);
  const larguraMinima = LARGURA_DA_TABELA + (comRegistrar ? larguraNoPagamento - MINIMOS.data : 0);
  const noPagamento = comRegistrar && medida === JUSTA && larguraDaLista >= larguraMinima;
  const agirNaLinha = (acao: AcaoDaLinha, c: CobrancaResponse) => {
    if (desatualizada) return;
    if (acao === 'REGISTRAR') setRevisaoDaLinha([c]);
    else if (acao === 'WHATSAPP') setFilaDoWhatsApp([c]);
    else if (acao === 'LINK') acoes.gerarLinks([c]);
    else if (acao === 'VENCIMENTO') setMudandoVencimento(c);
    else if (acao === 'RENEGOCIAR') setRenegociando([c]);
    else acoes.pedirCancelamento([c]);
  };
  const comExportar = podeChamarApi('/financeiro/exportacao', soAlunosProprios);
  const [exportando, setExportando] = useState(false);
  const exportar = () => {
    setExportando(true);
    exportarCobrancasFiltradas({ ...cobrancasParaApi(filtros, hoje), busca: busca || undefined })
      .then((texto) => baixarCsv(`cobrancas-${hoje}.csv`, texto))
      .then(() => avisar('Arquivo CSV exportado com as cobranças filtradas.', 'sucesso'), (e: unknown) => avisar(textoDoErro(e), 'perigo'))
      .finally(() => setExportando(false));
  };
  // O arranjo do topo: tudo numa linha, duas linhas (o segmentado e as ações na segunda) ou uma linha por parte (celular).
  const { width } = useWindowDimensions();
  const { largura: larguraUtil } = useAreaDaTela();
  const celular = width < LARGURA_MENU_LATERAL;
  const numaLinha = (larguraUtil || width - 320) >= escalar(LARGURA_DO_TOPO_NUMA_LINHA, fatorTexto);
  const segmento = (
    <SegmentoDeCobrancas valor={atalho} contagens={dados?.contagens} carregando={!dados && !lista.erro} aoMudar={(a) => aplicar(comOAtalho(filtros, a))} />
  );
  const exportacao = comExportar ? <ExportarCobrancas soIcone={celular} total={desatualizada ? null : dados?.total ?? null} exportando={exportando} aoTocar={exportar} /> : null;
  const mes = <MesDasCobrancas filtros={filtros} hoje={hoje} meses={meses.dadosDeOutraChave ? null : meses.dados} aoMudar={aplicar} cheio={celular} />;
  const nova = podeAlterar ? <Botao rotulo="Nova cobrança avulsa" Icone={Plus} cheio={celular} aoTocar={() => setNovaAvulsa(true)} /> : null;
  const acoesDoTopo = exportacao || nova ? <View style={estilos.acoesDoTopo}>{exportacao}{nova}</View> : null;
  // A barra do topo fora da tela (rolou para baixo) com algo marcado: a compacta flutua no rodapé.
  const barraDoTopo = useRef<View>(null);
  const flutuante = useForaDaVista(barraDoTopo, comLote && lote.length > 0);

  return (
    <View style={estilos.coluna}>
      {(recebimentoOnlineHabilitado || kiwifyHabilitada) && pode('ALUNO_LER') && podeChamarApi('/financeiro/conferencias', soAlunosProprios) ? <CartaoDeConferencias podeAlterar={podeAlterar} /> : null}
      {filtros.alunoId ? <FaixaDoAluno nome={textoDoAluno} aoVerTodos={verTodos} /> : null}
      <View ref={barra}>
        <BarraDeFiltros busca={{ valor: buscaDigitada, aoMudar: (t) => { setBuscaDigitada(t); setPagina(0); limparSelecao(); }, rotulo: 'Buscar nome do aluno',
          placeholder: 'Buscar nome do aluno', campo: { rotuloOculto: true } }}
          valor={filtros} aoAplicar={aplicar} limpo={limpoDasCobrancas(filtros)} chips={chips}
          aoTirar={(chave) => aplicar(semOFiltroDeCobrancas(filtros, chave as ChaveDoFiltroDeCobrancas))}
          painelLateral={{ titulo: 'Filtros de cobranças' }}
          resultado={{ itens: { um: 'cobrança', varios: 'cobranças' }, total: desatualizada ? undefined : dados?.total, buscar: (r) => listarCobrancas({ ...cobrancasParaApi(r, hoje), busca: busca || undefined, pagina: 0 }).then((p) => p.total) }}
          // No celular o `entre` vazio só estreita a busca, para o "Filtros" com contador caber ao lado dela.
          entre={celular ? <></> : numaLinha ? <>{mes}{segmento}</> : mes}
          depois={numaLinha ? acoesDoTopo : celular ? (
            <>
              <View style={estilos.linhaDoTopo}>{mes}{exportacao}</View>
              <View style={estilos.linhaDoTopo}>{segmento}</View>
              {nova ? <View style={estilos.linhaCheia}>{nova}</View> : null}
            </>
          ) : <View style={estilos.linhaDoTopo}>{segmento}{acoesDoTopo}</View>}
          seletores={(atuais, mudar) => (
            <SeletoresDeCobrancas filtros={atuais} aoMudar={mudar} opcoesDePlano={opcoesDePlano} aluno={atuais.alunoId ? textoDoAluno : null} />
          )} />
      </View>
      {dados?.porAluno ? (
        <View pointerEvents={desatualizada ? 'none' : 'auto'} aria-busy={desatualizada} style={esmaecida ? estilos.esmaecido : null}>
          <InadimplentesPorAluno meus={vista.meus} inicial={dados.porAluno} aoMudar={recarregar} />
        </View>
      ) : (<>
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && lista.carregando ? <Esqueleto /> : null}
      {/* Sem resposta (primeira carga ou erro) não há totais: nunca um zero inventado. Lista vazia: o vazio já diz tudo. */}
      {dados?.totais && dados.itens.length > 0 && !lista.erro ? <TotaisDaLista totais={dados.totais} atalho={atalhoDaVista} atualizando={esmaecida} /> : null}
      {dados && dados.itens.length === 0 && vista.mesVencimento ? (
        // Filtro padrão das cobranças (19/11): o mês sem cobrança diz qual mês e oferece os outros, sem tirar a situação.
        <Vazio titulo={`Nenhuma cobrança${situacaoNoVazio(atalhoDaVista)} em ${rotuloDoMesNumerico(vista.mesVencimento)}`}
          texto={buscaDaVista ? 'Nenhum aluno com este nome tem cobrança neste mês. Tente outra busca ou veja todos os meses.'
            : 'Nenhuma cobrança deste filtro vence neste mês. As de outros meses aparecem em “Todos os meses”.'}
          acao={{ rotulo: 'Ver todos os meses', aoTocar: () => aplicar(comOVencimento(filtros, null)) }} />
      ) : null}
      {dados && dados.itens.length === 0 && !vista.mesVencimento ? (
        // Inadimplentes vazio é boa notícia: diz isso, sem "tente outro filtro" (30/11).
        <Vazio titulo={atalhoDaVista === 'INADIMPLENTES' && !buscaDaVista ? 'Nenhuma cobrança vencida' : 'Nenhuma cobrança nesta lista'}
          texto={atalhoDaVista === 'INADIMPLENTES' && !buscaDaVista ? 'Nenhum aluno está com pagamento atrasado neste filtro.'
            : temVencimento(vista) ? `Nenhuma cobrança${vista.situacoes.length ? ' nesta situação' : ''} vence ${textoDoVencimento(vista, hoje)}.`
            : chips.length === 0 && !buscaDaVista && atalhoDaVista === 'TODAS'
              ? vista.alunoId ? 'Este aluno ainda não tem cobranças. Elas aparecem quando ele tem um plano comercial contratado na ficha.'
                : 'As cobranças aparecem quando um aluno tem um plano comercial contratado na ficha.'
              : 'Tente outra situação, outro filtro ou limpe a busca.'}
          // Só com o aluno, a saída é o "Ver cobranças de todos os alunos" da faixa, logo acima.
          acao={temVencimento(vista) ? { rotulo: 'Ver todos os meses', aoTocar: () => aplicar(comOVencimento(filtros, null)) }
            : chips.length ? { rotulo: 'Limpar filtros', aoTocar: () => aplicar(limpoDasCobrancas(filtros)) } : undefined} />
      ) : null}
      {dados && dados.itens.length > 0 ? (
        <Cartao>
          {comLote ? (
            <BarraDeSelecaoDeCobrancas ref={barraDoTopo} lote={lote} pagina={dados.itens} comLink={recebimentoOnlineHabilitado} comExportar={comExportar}
              ocupado={acoes.ocupado} aoMarcarPagina={(marcar) => setSelecao((s) => marcarPaginaNoLote(s, dados.itens, marcar))}
              aoLimpar={() => setSelecao([])} aoAcao={agirNoLote} />
          ) : null}
          {/* O `descricao` do Cartao só aparece com título; a contagem e a ordem ("da mais atrasada…") ficam logo acima da lista. */}
          <Texto variante="suave">{descricaoDasCobrancas(vista, hoje, dados.total)}</Texto>
          <View style={esmaecida ? estilos.esmaecido : null} pointerEvents={desatualizada ? 'none' : 'auto'} aria-busy={desatualizada}
            onLayout={aoMedirLista}>
            <ListaOuTabela rotulo="Cobranças" linhas={dados.itens} chave={(c) => c.id} aoTocar={(c) => abrir(c.id)} larguraMinima={larguraMinima}
              vao={medida === FOLGADA ? FOLGADA.vao : vaoDaJusta(larguraDaLista)} alinharLinhas="topo"
              // Como o selo do tipo: a entrada e a parcela do contrato fechado são cobranças do contrato, não avulsa nem acordo.
              rotuloDaLinha={(c) => `Abrir ${seloDoTipoDaCobranca(c.tipo, c.contratacaoId) ? rotuloDoTipoDaCobranca(c.tipo).toLowerCase() : 'cobrança'} de ${c.alunoNome ?? 'aluno'}`}
              // `null` (nunca `undefined`) na que não entra no lote: a coluna fica, vazia, e a tabela não desalinha.
              // Coluna das caixas só quando a página tem alguma cobrança que pode entrar no lote.
              inicio={comLote && dados.itens.some(podeEntrarNoLote) ? (c) => (podeEntrarNoLote(c) ? (
                <CaixaDaLinha rotulo={`Selecionar cobrança de ${c.alunoNome ?? 'aluno'}, ${referenciaDaCobranca(c)}`} marcado={marcadas.has(c.id)}
                  aoMudar={() => setSelecao((s) => alternarNoLote(s, c))} />
              ) : null) : undefined}
              selecionada={comLote ? (c) => marcadas.has(c.id) : undefined}
              // O ⋯ só para quem altera; a cobrança sem ação nenhuma (paga, cancelada) fica com a coluna vazia.
              fim={comLote ? (c) => <MenuDaCobranca cobranca={c} comLink={recebimentoOnlineHabilitado} aoAgir={agirNaLinha} /> : undefined}
              larguraDaAcao={noPagamento ? larguraNoPagamento : escalar(LARGURA_DO_REGISTRAR, fatorTexto)} tituloDaAcao={noPagamento ? 'Pagamento' : undefined}
              acao={comRegistrar ? (c) => (podeRegistrarPagamento(c) ? (
                <Botao tamanho="pequeno" tipo="secundario" rotulo={celular || !noPagamento ? 'Registrar pagamento' : 'Registrar'}
                  rotuloAcessivel={`Registrar pagamento de ${c.alunoNome ?? 'aluno'}, ${referenciaDaCobranca(c)}`} aoTocar={() => agirNaLinha('REGISTRAR', c)} />
              ) : noPagamento && !celular ? <PagamentoDaCobranca cobranca={c} comForma={false} /> : null) : undefined}
              item={(c) => {
                const selo = seloDaCobranca(c);
                const doTipo = seloDoTipoDaCobranca(c.tipo, c.contratacaoId);
                return {
                  titulo: c.alunoNome ?? '—',
                  // A avulsa diz o que é (a descrição) antes do valor; a mensalidade segue só com o valor e a data. O "R$" vai colado
                  // ao número: no cartão de 390 px ele ficava sozinho no fim da linha.
                  detalhe: `${temDescricaoPropria(c.tipo) ? `${referenciaDaCobranca(c)} · ` : ''}${resumoDaCobranca(c)}${c.situacao === 'PAGA' && ehPagamentoOnline(c) ? ` · ${ROTULO_ONLINE}` : ''}`,
                  selo: { texto: selo.rotulo, tipo: selo.tom },
                  extra: doTipo ? <View style={estilos.seloDoTipo}><Selo texto={doTipo.rotulo} tipo={doTipo.tom} /></View> : undefined,
                };
              }}
              colunas={[
                { chave: 'id', titulo: 'ID', largura: MINIMOS.id, render: (c) => (
                  <Texto variante="pequeno" style={NUMERICO} numberOfLines={1} accessibilityLabel={`ID terminado em ${idCurtoDaCobranca(c.id)}`}>{idCurtoDaCobranca(c.id)}</Texto>
                ) },
                { chave: 'aluno', titulo: 'Aluno', flex: 2, minimo: medida.aluno, principal: true, render: (c) => <AlunoDaCobranca cobranca={c} /> },
                // Só o mês (MM/AAAA); a avulsa, a parcela do acordo e a do contrato fechado não têm e dizem o tipo (30/11).
                { chave: 'competencia', titulo: 'Competência', flex: 1, minimo: MINIMOS.competencia, render: (c) => {
                  const competencia = competenciaNaLista(c);
                  return <Texto numerico={competencia.numerico} numberOfLines={1}>{competencia.texto}</Texto>;
                } },
                { chave: 'vencimento', titulo: 'Vencimento', flex: 1, minimo: MINIMOS.data, render: (c) => <Texto numerico numberOfLines={1}>{dataParaTela(c.vencimento)}</Texto> },
                { chave: 'emissao', titulo: 'Emissão', flex: 1, minimo: MINIMOS.data, render: (c) => <Texto numerico numberOfLines={1}>{dataOuNada(emissaoDaCobranca(c))}</Texto> },
                // Folgada: mais largura, para a forma da baixa caber ao lado da data (linha de uma altura só).
                ...(noPagamento ? [] : [{ chave: 'pagamento', titulo: 'Pagamento', flex: medida === FOLGADA ? 1.8 : 1, minimo: MINIMOS.data, render: (c: CobrancaResponse) => <PagamentoDaCobranca cobranca={c} comForma={medida === FOLGADA} /> }]),
                // Valor nunca corta com reticências: um valor maior que a coluna quebra a linha.
                { chave: 'valor', titulo: 'Valor', flex: 1, minimo: MINIMOS.valor, alinhar: 'direita', render: (c) => <Texto numerico>{centavosParaTela(c.valorCentavos)}</Texto> },
                { chave: 'situacao', titulo: 'Situação', largura: medida.situacao, render: (c) => <SituacaoDaCobranca cobranca={c} compacta={medida === JUSTA} /> },
              ]} />
          </View>
          {paginas > 1 ? (
            <View style={estilos.paginacao}>
              <Botao rotulo="Anterior" tipo="secundario" desabilitado={pagina === 0} aoTocar={() => setPagina(pagina - 1)} />
              <Texto variante="suave">Página {pagina + 1} de {paginas}</Texto>
              <Botao rotulo="Próxima" tipo="secundario" desabilitado={pagina + 1 >= paginas} aoTocar={() => setPagina(pagina + 1)} />
            </View>
          ) : null}
          {flutuante ? (
            // Presa ao rodapé da área que rola, no fim da lista: rolando até o fim, ela fica abaixo da última linha e da paginação.
            <View style={[estilos.flutuante, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
              <BarraDeSelecaoDeCobrancas compacta lote={lote} pagina={dados.itens} comLink={recebimentoOnlineHabilitado} comExportar={comExportar}
                ocupado={acoes.ocupado} aoMarcarPagina={(marcar) => setSelecao((s) => marcarPaginaNoLote(s, dados.itens, marcar))}
                aoLimpar={() => setSelecao([])} aoAcao={agirNoLote} />
            </View>
          ) : null}
        </Cartao>
      ) : null}
      </>)}
      {/* A lista por aluno dos Inadimplentes tem o próprio detalhe; o modal sai da página carregada (a API não lê uma cobrança pelo id). */}
      {mostrando ? (
        <ModalDaCobranca cobrancaId={aberta} idsDaLista={dados?.itens.map((c) => c.id) ?? []} cobrancas={dados?.itens}
          erro={dados ? undefined : lista.erro} aoTentarDeNovo={recarregar} aoTrocar={trocar} aoFechar={fechar}
          aoMudou={() => tirarERecarregar([aberta])} />
      ) : null}
      {resultadoDoLote ? <FolhaDoResultadoDaAcao {...resultadoDoLote} aoFechar={() => setResultadoDoLote(null)} /> : null}
      {acoes.painel}
      {novaAvulsa ? <FolhaDaCobrancaAvulsa aoFechar={() => setNovaAvulsa(false)} aoGerar={recarregar} /> : null}
      {filaDoWhatsApp ? <FilaDoWhatsApp cobrancas={filaDoWhatsApp} aoFechar={() => setFilaDoWhatsApp(null)} /> : null}
      {renegociando ? <FolhaRenegociar cobrancas={renegociando} aoFechar={() => setRenegociando(null)} aoMudar={tirarERecarregar} /> : null}
      {mudandoVencimento ? (
        <FolhaMudarVencimento cobranca={mudandoVencimento} aoCancelar={() => setMudandoVencimento(null)} aoFechar={() => setMudandoVencimento(null)}
          aoMudar={() => tirarERecarregar([mudandoVencimento.id])} />
      ) : null}
      {revisando ? (
        <FolhaDoLote itens={lote} aoFechar={() => setRevisando(false)}
          aoTirar={(id) => setSelecao((s) => s.filter((x) => x.id !== id))}
          aoTrocar={setSelecao}
          aoRegistrar={tirarERecarregar} />
      ) : null}
      {revisaoDaLinha ? (
        <FolhaDoLote itens={revisaoDaLinha} aoFechar={() => setRevisaoDaLinha(null)}
          aoTirar={(id) => setRevisaoDaLinha((r) => r?.filter((x) => x.id !== id) ?? null)}
          aoTrocar={setRevisaoDaLinha}
          aoRegistrar={tirarERecarregar} />
      ) : null}
    </View>
  );
}

const TODOS = 'TODOS';
/** A bolinha da situação no chip do filtro: a mesma cor do selo da lista (só a contestada tem). */
const SITUACOES_COM_TOM = SITUACOES_DO_PAINEL.map((o) => ({ ...o, tom: (o.valor === 'CONTESTADA' ? 'atencao' : undefined) as TomDoChip | undefined }));
const FORMAS: { valor: FormaDoFiltro | typeof TODOS; rotulo: string }[] = [{ valor: TODOS, rotulo: 'Qualquer' }, ...FORMAS_DO_FILTRO];

/**
 * Seletores das cobranças no painel lateral, numa coluna e em grupos (D2): Identificação (responsável, plano), Situação (só
 * as que o segmentado do topo não cobre, e a forma da baixa) e Datas (emissão e pagamento; o vencimento mora no topo desde
 * 21/12). Marcar uma situação troca a do segmentado; desmarcar todas volta à que estava em vigor.
 */
function SeletoresDeCobrancas({ filtros, aoMudar, opcoesDePlano, aluno: nomeDoAluno }: {
  filtros: FiltrosDeCobrancas; aoMudar: (f: FiltrosDeCobrancas) => void; opcoesDePlano: { valor: string; rotulo: string }[];
  /** O aluno de quem chegou pela ficha: só leitura aqui (o painel não o muda nem o "Limpar filtros" o tira). */
  aluno: string | null;
}) {
  const [doSegmento] = useState(atalhoDasSituacoes(filtros.situacoes) ? filtros.situacoes : []);
  return (
    <>
      <GrupoDoPainel titulo="Identificação" primeiro>
        {nomeDoAluno ? (
          <View style={estilos.alunoNoPainel}>
            <CampoLeitura rotulo="Aluno" valor={nomeDoAluno} />
            <Texto variante="pequeno">Vem da ficha e continua com “Limpar filtros”. Para ver todos, use “Ver cobranças de todos os alunos” na página.</Texto>
          </View>
        ) : null}
        <UmaOpcao rotulo="Responsável" opcoes={OPCOES_RESPONSABILIDADE} valor={filtros.meus ? 'meus' : 'todos'} aoMudar={(v) => aoMudar({ ...filtros, meus: v === 'meus' })} />
        <UmaOpcao rotulo="Plano" valor={filtros.planoId ?? TODOS} opcoes={opcoesDePlano}
          aoMudar={(v) => aoMudar({ ...filtros, planoId: v === TODOS ? null : v })} />
      </GrupoDoPainel>
      <GrupoDoPainel titulo="Situação">
        <View style={estilos.alunoNoPainel}>
          <ChipsMultiplos<SituacaoDoFiltro> rotulo="Situação" opcoes={SITUACOES_COM_TOM} marcados={filtros.situacoes.filter((s) => SITUACOES_DO_PAINEL.some((o) => o.valor === s))}
            aoMudar={(situacoes) => aoMudar({ ...filtros, situacoes: situacoes.length ? situacoes : doSegmento })} />
          <Texto variante="pequeno">Marque para ver só estas, no lugar de A receber, Inadimplentes, Pagas ou Todas.</Texto>
        </View>
        <UmaOpcao rotulo="Forma da baixa" opcoes={FORMAS} valor={filtros.forma ?? TODOS}
          aoMudar={(v) => aoMudar({ ...filtros, forma: v === TODOS ? null : (v as FormaDoFiltro) })} />
      </GrupoDoPainel>
      <GrupoDoPainel titulo="Datas">
        <CamposDePeriodo nomeUnico rotulo="Emissão" valor={filtros.emissao} aoMudar={(emissao) => aoMudar({ ...filtros, emissao })} />
        <CamposDePeriodo nomeUnico rotulo="Pagamento" valor={filtros.pagamento} aoMudar={(pagamento) => aoMudar({ ...filtros, pagamento })} />
      </GrupoDoPainel>
    </>
  );
}

/**
 * O aluno de quem chegou por "Ver no Financeiro" da ficha (`?alunoId=`), acima da barra: é o contexto da lista, não um
 * critério do painel (não conta no botão "Filtros" nem vira chip, e "Limpar filtros" não o tira; D5 e D6 de
 * `docs/planos/filtros-laterais.md`). Neutro, no contorno dos contêineres; a única saída é "Ver cobranças de todos os
 * alunos", que tira só o aluno.
 */
function FaixaDoAluno({ nome, aoVerTodos }: { nome: string; aoVerTodos: () => void }) {
  const { cores, bordas } = useTema();
  return (
    <View role="group" aria-label="Aluno" style={[estilos.faixaDoAluno, { backgroundColor: cores.superficie, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
      <View style={estilos.quemE}>
        <UserRound size={20} color={cores.textoSuave} strokeWidth={2} aria-hidden />
        <View style={estilos.celula}>
          <Texto variante="pequeno">Cobranças de</Texto>
          <Texto variante="bloco" numberOfLines={2}>{nome}</Texto>
        </View>
      </View>
      <Botao tipo="secundario" rotulo="Ver cobranças de todos os alunos" aoTocar={aoVerTodos} />
    </View>
  );
}

/**
 * Só o nome do aluno, para a linha ter uma altura só (24/11): o CPF mascarado e o plano (ou a descrição da avulsa) não
 * repetem aqui e continuam na folha da cobrança. Uma linha com reticências: o nome inteiro está no nome da linha
 * (leitor de tela) e na folha.
 */
function AlunoDaCobranca({ cobranca }: { cobranca: CobrancaResponse }) {
  return <Texto variante="bloco" numberOfLines={1}>{cobranca.alunoNome ?? '—'}</Texto>;
}

/**
 * Data da baixa e, na medida folgada, a forma ao lado; na justa (1280 px) a coluna só cabe a data (a forma embaixo dava
 * duas linhas), e a forma fica no detalhe da cobrança. Sem baixa registrada, "—".
 */
function PagamentoDaCobranca({ cobranca, comForma }: { cobranca: CobrancaResponse; comForma: boolean }) {
  if (!temBaixaRegistrada(cobranca)) return <Texto>{SEM_DADO}</Texto>;
  if (!comForma) return <Texto numerico numberOfLines={1}>{dataOuNada(cobranca.pagoEm)}</Texto>;
  return (
    <View style={estilos.pagamento}>
      <Texto numerico numberOfLines={1}>{dataOuNada(cobranca.pagoEm)}</Texto>
      <Texto variante="pequeno" numberOfLines={1}>{rotuloDaForma(cobranca.forma)}</Texto>
    </View>
  );
}

/**
 * Selo da situação, sempre numa linha só (25/11): o atraso mora dentro do selo ("Vencida há 16 dias"), que é o nome
 * acessível, sem texto repetido ao lado. Ao lado vêm o selo do tipo (Avulsa, Acordo, Saída) e o "Online". Na coluna
 * apertada (`compacta`, 1280 px) só cabem dois selos curtos: a vencida com os dias fica sozinha (o tipo continua no nome
 * da linha e no detalhe) e, com o selo do tipo, o "Online" cede o lugar a ele.
 */
export function SituacaoDaCobranca({ cobranca, compacta = false }: { cobranca: CobrancaResponse; compacta?: boolean }) {
  const selo = seloDaCobrancaNaTabela(cobranca);
  const comDias = selo.rotulo !== seloDaCobranca(cobranca).rotulo;
  const doTipo = compacta && comDias ? null : seloDoTipoDaCobranca(cobranca.tipo, cobranca.contratacaoId);
  const online = cobranca.situacao === 'PAGA' && ehPagamentoOnline(cobranca) && !(compacta && doTipo);
  return (
    <View style={estilos.selos}>
      <Selo texto={selo.rotulo} tipo={selo.tom} />
      {doTipo ? <Selo texto={doTipo.rotulo} tipo={doTipo.tom} /> : null}
      {online ? <Selo texto={ROTULO_ONLINE} tipo="neutro" /> : null}
    </View>
  );
}

/**
 * Os quatro totais do filtro inteiro (todas as páginas), como o servidor calcula: cancelada, estornada e renegociada ficam
 * fora; "Em aberto" já inclui as vencidas (por isso diz isso, para ninguém somar duas vezes); a contestada entra no total e
 * não em pago nem em aberto, então o total pode passar de pago + em aberto (nenhuma tela soma os dois). Financeiro (19/11):
 * o mesmo `CartaoDeIndicador` da Visão geral, com a cor da pílula da linha: Pago no `sucesso` de "Paga" (e de "Recebido no
 * período"), Em aberto no `atencao` de "Em aberto", Vencido no `perigo` de "Vencida" (e de "Em atraso"), com o ícone de
 * alerta, e Total neutro como "Resultado". Zero fica sem tom (`estado="zero"`), para R$ 0,00 não alarmar nem comemorar.
 * Com o filtro novo a caminho, os números do anterior ficam esmaecidos e marcados como ocupados. Grade de 4, 2 + 2 ou 1. No
 * atalho Inadimplentes (30/11) entra o quinto, "Inadimplentes": alunos distintos com cobrança vencida no filtro inteiro e o
 * valor vencido somado, os dois do servidor (`cartoesDosTotais`).
 */
function TotaisDaLista({ totais, atalho, atualizando }: { totais: TotaisDasCobrancas; atalho: AtalhoDeCobrancas | null; atualizando: boolean }) {
  return (
    <Cartao titulo="Totais" descricao="De todas as páginas deste filtro. Em aberto inclui as vencidas; canceladas, estornadas e renegociadas não entram. Contestadas entram no total, mas não em pago nem em aberto.">
      <View style={atualizando ? estilos.esmaecido : null} aria-busy={atualizando}>
        <GradeDeIndicadores minimo={211}>
          {cartoesDosTotais(totais, atalho).map((t) => (
            // O "R$" vem colado ao número: o valor nunca parte em duas linhas.
            <CartaoDeIndicador key={t.rotulo} rotulo={t.rotulo} valor={t.valor} tom={t.tom} estado={t.zero ? 'zero' : 'valor'}
              detalhe={t.detalhe} Icone={t.alerta ? AlertCircle : undefined} tamanho="medio" lugar="cartao" />
          ))}
        </GradeDeIndicadores>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  esmaecido: { opacity: 0.6 },
  // As ações encostam à direita; a linha de baixo do topo (telas médias e celular) ocupa a largura toda.
  acoesDoTopo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), marginLeft: 'auto' },
  linhaCheia: { flexBasis: '100%' },
  linhaDoTopo: { flexBasis: '100%', maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(1) },
  selos: { flexDirection: 'row', columnGap: espaco(1), alignItems: 'center' },
  seloDoTipo: { flexDirection: 'row' },
  celula: { gap: 2, minWidth: 0 },
  pagamento: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1), rowGap: 2, alignItems: 'baseline', minWidth: 0 },
  // A barra compacta do rodapé: `sticky` só existe na web (o tipo do RN não o conhece). Não `fixed`: a `ScrollView` do RN Web
  // tem `transform`, e o `fixed` lá dentro rolaria junto com a lista. Só aparece na web (`useForaDaVista`).
  flutuante: {
    position: 'sticky', bottom: espaco(2), zIndex: 10, borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1),
  } as unknown as ViewStyle,
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
  faixaDoAluno: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5),
    borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2),
  },
  quemE: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 },
  alunoNoPainel: { gap: espaco(0.5) },
});
