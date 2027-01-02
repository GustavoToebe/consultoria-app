import { router, type Href } from 'expo-router';
import {
  CalendarClock, ChevronDown, CircleDollarSign, Copy, Ellipsis, FileText, Handshake, Link2, Lock, Mail, MessageCircle, Receipt, RefreshCw,
  StickyNote, Tag, UserRound, Wallet,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { desfazerAcordo } from '../../api/financeiroRenegociar';
import type { CobrancaResponse, FormaDePagamento, LembretesDaCobranca, RecebimentoOnline } from '../../api/financeiroTipos';
import {
  cancelarCobranca, contestarCobranca, desfazerBaixaDaCobranca, estornarCobranca, lembretesDaCobranca, linkDaCobranca,
  manterCobrancaPaga, pausarAcessoDoAluno, reativarAcessoPausadoDoAluno, registrarPagamentoManual,
} from '../../api/rotas';
import type { AlunoDetalhe } from '../../api/tipos';
import { colunasDaAlvenaria } from '../../dominio/alvenaria';
import { ajusteNaFolha } from '../../dominio/ajusteDeCobranca';
import { acoesDoParcial, textoDoRecebido } from '../../dominio/descontoEParcial';
import {
  cpfMascarado, ehPagamentoOnline, FORMAS_MANUAIS, hojeEmBrasilia, LIMITES, podeCancelarCobranca, podeCopiarLink, podeDesfazerBaixa,
  podeManterPaga, podeMarcarContestacao, podeMarcarEstorno, podeRegistrarPagamento, ROTULO_ONLINE, rotuloDaForma, seloDaCobranca,
  temBaixaRegistrada, validarBaixa,
} from '../../dominio/financeiro';
import {
  idEncurtado, mostraAvisoDoAcordo, origemDaCobranca, prazoDaCobranca, TEXTO_CONFIGURE_PARA_O_LINK, type TomDoPrazo,
} from '../../dominio/folhaDaCobranca';
import { centavosParaTela, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { DETALHE_COBRADA_PELA_KIWIFY, ehCobradaPelaKiwify, TEXTO_COBRADA_PELA_KIWIFY } from '../../dominio/kiwify';
import { botaoDoWhatsApp, MOTIVO_SEM_TELEFONE, rotuloDoTipo, situacaoDoLembrete } from '../../dominio/lembretesDeCobranca';
import { linkParaAbrir } from '../../dominio/links';
import { motivoDeRenegociarDesabilitado, podeDesfazerAcordo, podeRenegociar } from '../../dominio/renegociar';
import { LINHA_DOS_LEMBRETES } from '../../dominio/responsavelFinanceiro';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoData } from '../../ui/Campos';
import { Divisor } from '../../ui/Divisor';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { NUMERICO } from '../../ui/tipografia';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes, type AcaoDoMenu } from '../FolhaDeAcoes';
import { useContaDaBaixa } from './CampoDaConta';
import { avisoDeConflito, copiarTexto, ehConflito } from './comum';
import { LinkNaFrase } from './LinkNaFrase';
import { FolhaDarDesconto } from './FolhaDarDesconto';
import { FolhaMudarVencimento } from './FolhaMudarVencimento';
import { FolhaPagamentoParcial } from './FolhaPagamentoParcial';
import { FolhaRenegociar } from './FolhaRenegociar';
import { LinhaDoTempoDaCobranca } from './LinhaDoTempoDaCobranca';
import { depoisDoMenu } from './MenuDaCobranca';

type Pergunta = 'desfazer' | 'cancelar' | 'contestar' | 'estornar' | 'manterPaga' | 'desfazerAcordo' | null;
type PorCima = 'baixa' | 'parcial' | 'renegociar' | 'vencimento' | 'desconto' | 'cobrar' | 'mais' | null;

/**
 * O painel de cada ação que pede motivo. Estorno e contestação só registram o que aconteceu fora do app: nenhum move
 * dinheiro, e o estorno não tem volta.
 */
const PERGUNTAS: Record<Exclude<Pergunta, null>, { titulo: string; mensagem: string; confirmar: string; sucesso: string; perigo: boolean }> = {
  desfazer: {
    titulo: 'Desfazer a baixa?', mensagem: 'A cobrança volta a ficar em aberto. O motivo fica registrado.',
    confirmar: 'Desfazer baixa', sucesso: 'Baixa desfeita.', perigo: false,
  },
  cancelar: {
    titulo: 'Cancelar esta cobrança?', mensagem: 'A cobrança deixa de valer e sai das contas de recebimento. O motivo é obrigatório.',
    confirmar: 'Cancelar cobrança', sucesso: 'Cobrança cancelada.', perigo: true,
  },
  contestar: {
    titulo: 'Marcar como contestada?',
    mensagem: 'Use quando o aluno contestou o pagamento no banco ou no cartão. A cobrança continua contando o período até a contestação terminar. O motivo é obrigatório.',
    confirmar: 'Marcar contestação', sucesso: 'Cobrança marcada como contestada.', perigo: false,
  },
  estornar: {
    titulo: 'Marcar como estornada?',
    mensagem: 'Use quando o dinheiro voltou ao aluno (estorno feito na InfinitePay ou no banco, ou contestação perdida). O app não devolve dinheiro: só registra. A cobrança deixa de contar o período e não volta a ficar paga. O motivo é obrigatório.',
    confirmar: 'Marcar estorno', sucesso: 'Cobrança marcada como estornada.', perigo: true,
  },
  manterPaga: {
    titulo: 'Manter como paga?',
    mensagem: 'Use quando a contestação terminou a seu favor. A cobrança volta a ficar paga, com a mesma data e forma. O motivo é obrigatório.',
    confirmar: 'Manter como paga', sucesso: 'Cobrança mantida como paga.', perigo: false,
  },
  desfazerAcordo: {
    titulo: 'Desfazer o acordo?',
    mensagem: 'As cobranças originais voltam a ficar em aberto e as parcelas do acordo são canceladas. Só dá para desfazer se nenhuma parcela foi paga, contestada ou estornada. O motivo é obrigatório.',
    confirmar: 'Desfazer acordo', sucesso: 'Acordo desfeito.', perigo: false,
  },
};

/** Com pagamento parcial no meio, desfazer e cancelar mexem com duas linhas: o texto diz para onde vai cada valor. */
function textosDaPergunta(p: Exclude<Pergunta, null>, c: CobrancaResponse) {
  const textos = PERGUNTAS[p];
  if (p === 'desfazer' && c.parcialDeId) {
    return {
      ...textos, titulo: 'Desfazer este pagamento parcial?', sucesso: 'Pagamento parcial desfeito.',
      mensagem: `Os ${centavosParaTela(c.valorCentavos)} voltam para a cobrança em aberto, e esta linha é cancelada. O motivo fica registrado.`,
    };
  }
  if (p === 'cancelar' && c.recebidoEmParteCentavos) {
    return {
      ...textos, titulo: 'Cancelar o que falta?',
      mensagem: `Os ${centavosParaTela(c.valorCentavos)} que faltam deixam de ser cobrados; os ${centavosParaTela(c.recebidoEmParteCentavos)} já recebidos continuam pagos. O motivo é obrigatório.`,
    };
  }
  return textos;
}

/**
 * Enviar uma alteração da cobrança: o aviso de sucesso, quem abriu recarrega e o modal fecha; o 409 de versão também recarrega
 * e fecha (a cobrança mudou em outro lugar); os outros erros ficam na tela.
 */
function useConcluir(aoMudar: () => void, aoFechar: () => void) {
  const { avisar } = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const concluir = (acao: () => Promise<unknown>, sucesso: string, depois?: () => void) => {
    setEnviando(true);
    setErro(null);
    acao().then(
      () => {
        setEnviando(false);
        depois?.();
        avisar(sucesso, 'sucesso');
        aoMudar();
        aoFechar();
      },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) {
          depois?.();
          avisar(avisoDeConflito('A cobrança foi alterada'), 'neutro');
          aoMudar();
          aoFechar();
          return;
        }
        setErro(e);
      },
    );
  };
  return { enviando, erro, setErro, concluir };
}

export interface PropsDoDetalhe {
  cobranca: CobrancaResponse;
  /** Na linha paga de um pagamento parcial: a cobrança dele, se está na lista carregada. */
  original?: CobrancaResponse;
  podeAlterar: boolean;
  /** Abre direto no "Registrar pagamento" (atalho da lista de inadimplentes). */
  abrirEmBaixa: boolean;
  /** "Abrir ficha" no topo: em toda lista fora da ficha (na própria ficha seria voltar ao mesmo lugar). */
  mostrarFicha: boolean;
  /** Motivo do acesso desativado do aluno, quando já conhecido (a ficha): `ATRASO` mostra "Reativar acesso" e `MANUAL` esconde a ação (só a equipe o reativa, em Acesso ao app). */
  alunoAcessoMotivo?: AlunoDetalhe['acessoDesativadoMotivo'];
  /** Chamado quando pausar/reativar acesso devolve o `AlunoDetalhe` atualizado. */
  aoAlterarAluno?: (aluno: AlunoDetalhe) => void;
  /** Mostra o "Gerar link de pagamento" (ou o motivo de não poder). */
  querLink: boolean;
  /** Estado do recebimento online; `undefined` enquanto carrega ou se a busca falhou (então nada é oferecido). */
  recebimento: RecebimentoOnline | undefined;
  /** Largura do corpo do modal (pela janela, sem medir): decide 1 ou 2 colunas e a linha do tempo deitada ou em pé. */
  larguraDoCorpo: number;
  aoFechar: () => void;
  /** Depois de qualquer mudança (ou conflito): quem abriu recarrega a lista e os totais. */
  aoMudar: () => void;
}

/** Os itens de um bloco, sem os que não valem nesta cobrança. */
const soOsItens = (...itens: (ItemComIcone | false)[]): ItemComIcone[] => itens.filter((i): i is ItemComIcone => !!i);

/** Abaixo disto o corpo fica numa coluna (os blocos de `ListaComIcones` precisam de ~260 px cada para não quebrar palavra a palavra). */
const DUAS_COLUNAS = 560;

/**
 * O corpo do `ModalDaCobranca` (D18, 14/12; antes `docs/planos/folha-da-cobranca.md`): o topo com "Abrir ficha" e o selo, a
 * origem e o ID com cópia, o valor e o prazo, a barra de ações ("Registrar pagamento", "Cobrar", "Mudar vencimento" e o ⋯
 * com o resto), a linha do tempo e os blocos ("Como cobrar", "Contrato e acordo", "Acesso ao app", "Pagamento",
 * "Lembretes por e-mail" e "Observações", só os que têm o que dizer). Cada ação só aparece na situação em que vale e com
 * `FINANCEIRO_ALTERAR` (a API confere de novo). O app nunca envia valor de cobrança: só data, forma, observação, motivo e a
 * versão que viu. Quem o usa remonta pela chave `id:versao` (o estado das perguntas recomeça a cada cobrança).
 */
export function DetalheDaCobranca({
  cobranca, original, podeAlterar, abrirEmBaixa, mostrarFicha, alunoAcessoMotivo, aoAlterarAluno, querLink, recebimento, larguraDoCorpo, aoFechar, aoMudar,
}: PropsDoDetalhe) {
  const hoje = useHojeEmBrasilia();
  const { avisar } = useAviso();
  const { pode } = useSessao();
  const { cores } = useTema();
  // Os lembretes por e-mail desta cobrança e a mensagem pronta do WhatsApp; falha na busca só esconde o que depende deles.
  const lembretes = useCarregar(`lembretes-da-cobranca|${cobranca.id}|${cobranca.versao}`, () => lembretesDaCobranca(cobranca.id)).dados;
  const [porCima, setPorCima] = useState<PorCima>(abrirEmBaixa && podeAlterar && podeRegistrarPagamento(cobranca) ? 'baixa' : null);
  const [pergunta, setPergunta] = useState<Pergunta>(null);
  // O painel continua com o texto da última pergunta enquanto fecha.
  const [ultimaPergunta, setUltimaPergunta] = useState<Exclude<Pergunta, null>>('desfazer');
  const [motivo, setMotivo] = useState('');
  const { enviando, erro, setErro, concluir } = useConcluir(aoMudar, aoFechar);
  const [copiando, setCopiando] = useState(false);
  /** Só quando o navegador recusa a cópia: o link fica na tela para a pessoa copiar à mão. */
  const [linkParaCopiarAMao, setLinkParaCopiarAMao] = useState<string | null>(null);
  /** O mesmo para o id da cobrança. */
  const [idParaCopiarAMao, setIdParaCopiarAMao] = useState(false);
  const [confirmarAcesso, setConfirmarAcesso] = useState<'pausar' | 'reativar' | null>(null);
  const [alterandoAcesso, setAlterandoAcesso] = useState(false);
  const acessoPausado = alunoAcessoMotivo === 'ATRASO';

  const executarAcesso = (acao: 'pausar' | 'reativar') => {
    setAlterandoAcesso(true);
    setErro(null);
    const chamada = acao === 'pausar' ? pausarAcessoDoAluno(cobranca.alunoId) : reativarAcessoPausadoDoAluno(cobranca.alunoId);
    chamada.then(
      (atualizado) => {
        setAlterandoAcesso(false);
        setConfirmarAcesso(null);
        aoAlterarAluno?.(atualizado);
        avisar(acao === 'pausar' ? 'Acesso do aluno pausado até a quitação.' : 'Acesso do aluno reativado.', 'sucesso');
        aoMudar();
        // Como as outras ações: fecha, para a lista recarregada não virar "Cobrança não encontrada" no modal.
        aoFechar();
      },
      (e: unknown) => {
        setAlterandoAcesso(false);
        setConfirmarAcesso(null);
        setErro(e);
      },
    );
  };

  const confirmarPergunta = () => {
    const texto = motivo.trim();
    if (!texto || !pergunta) return;
    const corpo = { motivo: texto, versao: cobranca.versao };
    const acoes = {
      desfazer: desfazerBaixaDaCobranca, cancelar: cancelarCobranca, contestar: contestarCobranca, estornar: estornarCobranca,
      manterPaga: manterCobrancaPaga,
      // O acordo é desfeito inteiro (originais e parcelas); a API recusa se alguma parcela já foi paga, contestada ou estornada.
      desfazerAcordo: (_id: string, c: { motivo: string }) => desfazerAcordo(cobranca.acordoId ?? '', { motivo: c.motivo }),
    };
    const acao = acoes[pergunta];
    concluir(() => acao(cobranca.id, corpo), textosDaPergunta(pergunta, cobranca).sucesso, () => setPergunta(null));
  };

  const gerarLink = () => {
    setCopiando(true);
    setErro(null);
    setLinkParaCopiarAMao(null);
    linkDaCobranca(cobranca.id).then(
      ({ url }) => {
        const seguro = linkParaAbrir(url);
        if (!seguro) {
          setCopiando(false);
          setErro(new Error('O link de pagamento veio inválido. Tente de novo.'));
          return;
        }
        // O navegador pode recusar a escrita depois de uma espera (Safari): então o link fica na tela para copiar à mão.
        void copiarTexto(seguro).then((ok) => {
          setCopiando(false);
          if (ok) {
            avisar('Link copiado.', 'sucesso');
            return;
          }
          setLinkParaCopiarAMao(seguro);
          avisar('Não foi possível copiar sozinho. Selecione o link e copie à mão.', 'neutro');
        });
      },
      (e: unknown) => {
        setCopiando(false);
        setErro(e);
        // A cobrança deixou de estar aberta em outro lugar: a lista confere de novo.
        if (codigoApi(e) === 'COBRANCA_NAO_ABERTA') aoMudar();
      },
    );
  };

  const copiarId = () => {
    void copiarTexto(cobranca.id).then((ok) => {
      if (ok) {
        avisar('ID copiado.', 'sucesso');
        return;
      }
      setIdParaCopiarAMao(true);
      avisar('Não foi possível copiar sozinho. Selecione o ID e copie à mão.', 'neutro');
    });
  };

  // Saídas para outra tela passam pela guarda (a ficha pode estar em edição, D7); o modal só fecha se a pessoa sair.
  const { confirmar } = useSaidaGuardada();
  const sairPara = (href: Href) => () => confirmar(() => {
    aoFechar();
    router.push(href);
  });

  const whatsapp = botaoDoWhatsApp(lembretes);
  const mensagem = lembretes?.whatsapp?.mensagem ?? null;
  // Abre fora do app, sem token; nada é registrado como enviado (é a equipe quem manda a mensagem).
  const abrirWhatsApp = () => {
    if (!whatsapp?.link) return;
    Linking.openURL(whatsapp.link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo'));
  };
  const copiarMensagem = () => {
    if (!mensagem) return;
    void copiarTexto(mensagem).then((ok) => avisar(ok ? 'Mensagem copiada.' : 'Não foi possível copiar a mensagem. Tente de novo ou envie pelo WhatsApp.', ok ? 'sucesso' : 'neutro'));
  };

  const perguntar = (p: Exclude<Pergunta, null>) => { setMotivo(''); setErro(null); setUltimaPergunta(p); setPergunta(p); };
  const voltar = () => setPorCima(null);

  const ajuste = ajusteNaFolha(cobranca, podeAlterar);
  const cpf = cpfMascarado(cobranca.alunoCpf);
  const nome = cobranca.alunoNome ?? '—';
  const prazo = prazoDaCobranca(cobranca, hoje);
  const corDoPrazo: Record<TomDoPrazo, string> = { suave: cores.textoSuave, atencao: cores.atencao, perigo: cores.perigo, sucesso: cores.sucesso };
  const emAberto = cobranca.situacao === 'ABERTA';
  const selo = seloDaCobranca(cobranca);
  const kiwify = emAberto && ehCobradaPelaKiwify(cobranca);
  const comLink = querLink && !!recebimento && podeCopiarLink(cobranca, recebimento.configurado);
  const semConfigurar = querLink && !!recebimento && !recebimento.configurado;
  const temHistorico = !!lembretes && (lembretes.itens.length > 0 || lembretes.alunoDesligou);
  const acessoNoMenu = emAberto && cobranca.vencida && podeAlterar && alunoAcessoMotivo !== 'MANUAL';
  const motivoDoRenegociar = motivoDeRenegociarDesabilitado(cobranca);
  const doParcial = acoesDoParcial(cobranca, original);
  const recebido = textoDoRecebido(cobranca);
  const textos = textosDaPergunta(ultimaPergunta, cobranca);

  // ⋯: as ações que não são do dia a dia, na ordem da folha de antes; as que destroem por último, em vermelho.
  const mais: (AcaoDoMenu | false)[] = podeAlterar ? [
    // Sem o campo (resposta antiga), nada aparece; sem poder, o motivo é o da API.
    !!ajuste && cobranca.ajuste?.parcialPermitido !== undefined && {
      rotulo: 'Pagamento parcial', Icone: CircleDollarSign, desabilitado: !cobranca.ajuste.parcialPermitido, aoTocar: () => setPorCima('parcial'),
      detalhe: cobranca.ajuste.parcialPermitido ? 'Entrou só uma parte: o resto continua em aberto.' : cobranca.ajuste.parcialMotivo ?? undefined,
    },
    !!ajuste?.mostraDesconto && { rotulo: 'Dar desconto', Icone: Tag, aoTocar: () => setPorCima('desconto') },
    podeRenegociar(cobranca) && {
      rotulo: 'Renegociar', detalhe: motivoDoRenegociar ?? 'Monta um acordo em parcelas.', Icone: Handshake,
      desabilitado: !!motivoDoRenegociar, aoTocar: () => setPorCima('renegociar'),
    },
    acessoNoMenu && (acessoPausado
      ? { rotulo: 'Reativar acesso', detalhe: 'O aluno volta a acessar o aplicativo.', Icone: Lock, aoTocar: () => { setErro(null); setConfirmarAcesso('reativar'); } }
      : { rotulo: 'Pausar acesso até quitar', detalhe: 'Até quitar as cobranças vencidas.', Icone: Lock, aoTocar: () => { setErro(null); setConfirmarAcesso('pausar'); } }),
    podeDesfazerBaixa(cobranca) && doParcial.desfazer && { rotulo: 'Desfazer baixa', aoTocar: () => perguntar('desfazer') },
    podeMarcarContestacao(cobranca) && doParcial.contestarOuEstornar && { rotulo: 'Marcar contestação', aoTocar: () => perguntar('contestar') },
    podeManterPaga(cobranca) && { rotulo: 'Manter como paga', aoTocar: () => perguntar('manterPaga') },
    podeDesfazerAcordo(cobranca) && { rotulo: 'Desfazer acordo', aoTocar: () => perguntar('desfazerAcordo') },
    podeMarcarEstorno(cobranca) && doParcial.contestarOuEstornar && { rotulo: 'Marcar estorno', perigo: true, aoTocar: () => perguntar('estornar') },
    podeCancelarCobranca(cobranca) && { rotulo: 'Cancelar cobrança', perigo: true, aoTocar: () => perguntar('cancelar') },
  ] : [];
  const temMais = mais.some(Boolean);
  const registrar = podeAlterar && podeRegistrarPagamento(cobranca);
  // "Cobrar" fica estável enquanto os lembretes carregam: os itens que dependem deles nascem apagados, com o motivo.
  const cobrar: (AcaoDoMenu | false)[] = emAberto ? [
    {
      rotulo: 'Enviar pelo WhatsApp', Icone: MessageCircle, desabilitado: !whatsapp?.link, aoTocar: abrirWhatsApp,
      detalhe: whatsapp?.link ? 'Abre o WhatsApp com o lembrete pronto; quem envia é você.' : whatsapp?.motivo ?? (lembretes ? 'Sem mensagem para esta cobrança.' : 'Carregando a mensagem…'),
    },
    querLink && {
      rotulo: 'Gerar link de pagamento', Icone: Link2, desabilitado: !comLink, aoTocar: gerarLink,
      detalhe: comLink ? 'Gera o link e copia para você mandar ao aluno.' : semConfigurar ? TEXTO_CONFIGURE_PARA_O_LINK : 'Conferindo o recebimento online…',
    },
    {
      rotulo: 'Copiar mensagem', Icone: Copy, desabilitado: !mensagem, aoTocar: copiarMensagem,
      detalhe: mensagem ? 'O texto do lembrete, para colar onde quiser.' : lembretes ? 'Sem mensagem para esta cobrança.' : 'Carregando a mensagem…',
    },
  ] : [];

  // Os blocos, só os que têm o que dizer; em duas colunas no PC, cada um na coluna mais baixa (pelo número de linhas).
  const blocos: { chave: string; peso: number; conteudo: ReactNode }[] = [];
  const comoCobrar = soOsItens(
    kiwify && { icone: RefreshCw, texto: DETALHE_COBRADA_PELA_KIWIFY },
    comLink && { icone: Link2, texto: 'Link de pagamento: gere e copie em “Cobrar”.' },
    semConfigurar && {
      icone: Link2, tom: 'aviso', texto: (
        <>
          {TEXTO_CONFIGURE_PARA_O_LINK}{' '}
          <LinkNaFrase texto="Configurar" rotulo="Configurar o recebimento online"
            href="/treinador/financeiro?aba=recebimento" aoAbrir={sairPara({ pathname: '/treinador/financeiro', params: { aba: 'recebimento' } })} />
        </>
      ),
    },
    !!whatsapp?.link && { icone: MessageCircle, texto: 'WhatsApp: abre a mensagem pronta; quem envia é você.' },
    !!whatsapp?.motivo && {
      icone: MessageCircle, tom: 'aviso', texto: (
        <>
          {whatsapp.motivo}
          {whatsapp.motivo === MOTIVO_SEM_TELEFONE && pode('ALUNO_ALTERAR') ? (
            <>
              {' '}
              <LinkNaFrase texto="Adicionar telefone" rotulo={`Adicionar telefone de ${nome}`}
                href={`/treinador/alunos/${cobranca.alunoId}?editar=1`} aoAbrir={sairPara(`/treinador/alunos/${cobranca.alunoId}?editar=1`)} />
            </>
          ) : null}
        </>
      ),
    },
    !!lembretes?.paraResponsavel && { icone: Mail, texto: LINHA_DOS_LEMBRETES },
  );
  if (emAberto && comoCobrar.length > 0) blocos.push({ chave: 'cobrar', peso: comoCobrar.length + 1, conteudo: <ListaComIcones titulo="Como cobrar" itens={comoCobrar} /> });

  const avisoDoAcordo = mostraAvisoDoAcordo(cobranca);
  const contrato = soOsItens(
    // A parcela de um acordo aponta as originais (situação "Renegociada", do mesmo aluno); a parcela do contrato fechado, não.
    avisoDoAcordo && {
      icone: Handshake, texto: cobranca.situacao === 'RENEGOCIADA'
        ? 'Entrou num acordo de renegociação e não é mais cobrada. Quem se cobra agora são as parcelas, com o selo “Acordo” na lista.'
        : (
          <>
            {'Parcela de um acordo de renegociação. '}
            <LinkNaFrase texto="Ver cobranças originais" rotulo="Ver cobranças originais"
              href={`/treinador/financeiro?aba=cobrancas&alunoId=${encodeURIComponent(cobranca.alunoId)}&situacao=RENEGOCIADA`}
              aoAbrir={sairPara({ pathname: '/treinador/financeiro', params: { aba: 'cobrancas', alunoId: cobranca.alunoId, situacao: 'RENEGOCIADA' } })} />
          </>
        ),
    },
    !!cobranca.vencimentoOriginal && { icone: CalendarClock, texto: <Texto variante="pequeno" numerico>{`Vencimento original ${dataParaTela(cobranca.vencimentoOriginal)}`}</Texto> },
    // O motivo de não haver desconto (o do vencimento fica sob o "Mudar vencimento", uma vez só).
    !!ajuste?.vencimentoPermitido && !!ajuste.motivo && { icone: Tag, texto: ajuste.motivo },
  );
  if (contrato.length > 0) blocos.push({ chave: 'contrato', peso: contrato.length + 1, conteudo: <ListaComIcones titulo="Contrato e acordo" itens={contrato} /> });

  if (acessoNoMenu) {
    blocos.push({
      chave: 'acesso', peso: 2, conteudo: (
        <ListaComIcones titulo="Acesso ao app" itens={[{
          icone: Lock, tom: acessoPausado ? 'aviso' : 'neutro',
          texto: acessoPausado
            ? 'O acesso deste aluno está pausado até a quitação das cobranças vencidas. “Reativar acesso” fica no menu ⋯.'
            : 'Você pode pausar o acesso deste aluno ao aplicativo até que as cobranças vencidas sejam quitadas: “Pausar acesso até quitar”, no menu ⋯.',
        }]} />
      ),
    });
  }

  if (temBaixaRegistrada(cobranca)) {
    // A data e (na paga) a forma já estão no prazo e na linha do tempo; aqui fica quem deu a baixa e o provedor.
    const baixaPor = cobranca.provedor === 'KIWIFY' ? 'Automática (Kiwify)' : ehPagamentoOnline(cobranca) ? 'Automática (pagamento online)' : cobranca.baixaPorNome ?? '—';
    const pagamento = soOsItens(
      cobranca.situacao !== 'PAGA' && { icone: Wallet, texto: `Forma: ${rotuloDaForma(cobranca.forma)}` },
      { icone: UserRound, texto: `Baixa dada por ${baixaPor}` },
      !!cobranca.idExterno && { icone: Receipt, texto: `Transação no provedor: ${cobranca.idExterno}` },
    );
    blocos.push({ chave: 'pagamento', peso: pagamento.length + 1, conteudo: <ListaComIcones titulo="Pagamento" itens={pagamento} /> });
  }

  if (lembretes && temHistorico) {
    blocos.push({
      chave: 'lembretes', peso: lembretes.itens.length + 2, conteudo: (
        <View role="group" aria-label="Lembretes por e-mail" style={estilos.lembretes}>
          <Texto variante="rotulo">Lembretes por e-mail</Texto>
          {/* No aberto a linha do responsável já está em "Como cobrar". */}
          {!emAberto && lembretes.paraResponsavel ? <Texto variante="suave">{LINHA_DOS_LEMBRETES}</Texto> : null}
          <HistoricoDosLembretes lembretes={lembretes} />
        </View>
      ),
    });
  }

  const observacoes = soOsItens(
    !!cobranca.observacao && { icone: StickyNote, texto: `Observação: ${cobranca.observacao}` },
    !!cobranca.motivo && { icone: FileText, texto: `Motivo: ${cobranca.motivo}` },
  );
  if (observacoes.length > 0) blocos.push({ chave: 'observacoes', peso: observacoes.length + 1, conteudo: <ListaComIcones titulo="Observações" itens={observacoes} /> });

  const colunas = larguraDoCorpo >= DUAS_COLUNAS && blocos.length > 1 ? 2 : 1;
  const colunaDe = colunasDaAlvenaria(blocos.map((b) => b.peso), colunas);
  const temBarra = registrar || emAberto || !!ajuste || temMais;
  const soOMenu = !registrar && !emAberto && !ajuste;

  return (
    <View style={estilos.corpo}>
      {/* Quem, de onde e quanto, num grupo só; o resto vem em grupos, do mais usado ao menos. */}
      <View style={estilos.identidade}>
      <View style={estilos.cabeca}>
        <View style={estilos.topo}>
          {mostrarFicha ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Abrir ficha de ${nome}`} style={estilos.alvoDoLink}
              {...propsDeLink(`/treinador/alunos/${cobranca.alunoId}?aba=ficha`, sairPara(`/treinador/alunos/${cobranca.alunoId}?aba=ficha`))}>
              <Texto style={[estilos.sublinhado, estilos.forte]}>Abrir ficha</Texto>
            </Pressable>
          ) : <View />}
          <View style={estilos.selos}>
            <Selo texto={selo.rotulo} tipo={selo.tom} />
            {cobranca.situacao === 'PAGA' && ehPagamentoOnline(cobranca) ? <Selo texto={ROTULO_ONLINE} tipo="neutro" /> : null}
            {ehCobradaPelaKiwify(cobranca) ? <Selo texto={TEXTO_COBRADA_PELA_KIWIFY} tipo="neutro" /> : null}
          </View>
        </View>
        <View style={estilos.subtitulo}>
          <Texto variante="suave">{origemDaCobranca(cobranca)}</Texto>
          {/* CPF só quando a API manda (com `ALUNO_SENSIVEL_LER`), e só o meio dele. */}
          {cpf ? <Texto variante="suave" numerico accessibilityLabel={`CPF ${cpf}`}>· CPF {cpf}</Texto> : null}
          {/* O id encurtado; o inteiro vai na cópia e no leitor de tela, para conferir com quem pergunta pela cobrança. */}
          <View style={estilos.id}>
            <Texto variante="suave" accessibilityLabel={`ID da cobrança: ${cobranca.id}`}>ID <Texto variante="suave" style={NUMERICO}>{idEncurtado(cobranca.id)}</Texto></Texto>
            <IconeBotao Icone={Copy} rotulo="Copiar ID da cobrança" aoTocar={copiarId} compacto />
          </View>
        </View>
        {idParaCopiarAMao ? <Texto variante="pequeno" style={NUMERICO} selectable>{cobranca.id}</Texto> : null}
      </View>

      <View style={estilos.valor}>
        <Texto variante="destaque" numerico accessibilityLabel={`Valor: ${centavosParaTela(cobranca.valorCentavos)}`}>{centavosParaTela(cobranca.valorCentavos)}</Texto>
        {/* Depois de um desconto, o valor atual fica em destaque e o original logo abaixo, em texto secundário. */}
        {cobranca.valorOriginalCentavos ? <Texto variante="suave" numerico>{`Valor original ${centavosParaTela(cobranca.valorOriginalCentavos)}`}</Texto> : null}
        {recebido ? <Texto variante="suave" numerico>{recebido}</Texto> : null}
        {/* A cor acompanha o selo (texto, nunca só a cor); a data exata fica na linha do tempo. */}
        {prazo ? <Texto cor={corDoPrazo[prazo.tom]} style={prazo.tom === 'suave' ? null : estilos.forte}>{prazo.texto}</Texto> : null}
      </View>
      </View>

      {temBarra ? (
        <LinhaDeAcoes>
          {registrar ? <Botao rotulo="Registrar pagamento" aoTocar={() => { setErro(null); setPorCima('baixa'); }} /> : null}
          {emAberto ? (
            <Botao rotulo="Cobrar" rotuloAcessivel="Cobrar: escolher como" tipo="secundario" Icone={ChevronDown} carregando={copiando}
              aoTocar={() => setPorCima('cobrar')} />
          ) : null}
          {ajuste ? (
            <Botao rotulo="Mudar vencimento" tipo="secundario" aoTocar={() => setPorCima('vencimento')} desabilitado={!ajuste.vencimentoPermitido}
              motivo={ajuste.vencimentoPermitido ? undefined : ajuste.motivo ?? undefined} />
          ) : null}
          {temMais ? (soOMenu
            ? <Botao rotulo="Ações da cobrança" tipo="secundario" Icone={Ellipsis} aoTocar={() => setPorCima('mais')} />
            : <IconeBotao Icone={Ellipsis} rotulo="Mais ações da cobrança" aoTocar={() => setPorCima('mais')} moldura />) : null}
        </LinhaDeAcoes>
      ) : null}
      {erro && !pergunta ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {linkParaCopiarAMao ? (
        // A cópia foi recusada: o link fica aqui, com rótulo, para selecionar e copiar à mão.
        <View style={estilos.aMao}>
          <Texto variante="rotulo">Link de pagamento para copiar</Texto>
          <Texto selectable>{linkParaCopiarAMao}</Texto>
        </View>
      ) : null}

      <Divisor />
      <LinhaDoTempoDaCobranca cobranca={cobranca} lembretes={lembretes} hoje={hoje} larguraDisponivel={larguraDoCorpo} />

      {blocos.length > 0 ? (
        <View style={colunas === 2 ? estilos.duasColunas : estilos.umaColuna}>
          {Array.from({ length: colunas }, (_, c) => (
            <View key={c} style={colunas === 2 ? estilos.coluna : estilos.umaColuna}>
              {blocos.filter((_, i) => colunaDe[i] === c).map((b) => <View key={b.chave}>{b.conteudo}</View>)}
            </View>
          ))}
        </View>
      ) : null}

      <PainelConfirmacao visivel={pergunta !== null}
        titulo={textos.titulo}
        mensagem={textos.mensagem}
        rotuloConfirmar={textos.confirmar} rotuloCancelar="Voltar"
        perigo={textos.perigo} carregando={enviando} desabilitado={!motivo.trim()} motivo="Informe o motivo."
        aoConfirmar={confirmarPergunta} aoCancelar={() => setPergunta(null)}>
        <Campo rotulo="Motivo" valor={motivo} aoMudar={setMotivo} linhas={3} maxLength={LIMITES.motivo} />
        {erro && pergunta ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
      <PainelConfirmacao
        visivel={confirmarAcesso === 'pausar'}
        titulo="Pausar acesso até quitar?"
        mensagem="O aluno continua entrando, mas vê só as cobranças em aberto. O acesso volta sozinho quando ele quitar as vencidas."
        rotuloConfirmar="Pausar acesso"
        rotuloCancelar="Voltar"
        carregando={alterandoAcesso}
        aoConfirmar={() => executarAcesso('pausar')}
        aoCancelar={() => setConfirmarAcesso(null)}
      />
      <PainelConfirmacao
        visivel={confirmarAcesso === 'reativar'}
        titulo="Reativar acesso do aluno?"
        mensagem="O aluno volta a acessar o aplicativo normalmente."
        rotuloConfirmar="Reativar acesso"
        rotuloCancelar="Voltar"
        carregando={alterandoAcesso}
        aoConfirmar={() => executarAcesso('reativar')}
        aoCancelar={() => setConfirmarAcesso(null)}
      />

      {/* As folhas de cada ação abrem por cima do modal, que fica: "Cancelar" nelas volta à cobrança. */}
      {porCima === 'cobrar' ? <FolhaDeAcoes titulo={`Cobrar ${nome}`} acoes={cobrar} aoFechar={voltar} /> : null}
      {porCima === 'mais' ? <FolhaDeAcoes titulo="Mais ações" acoes={mais.map((a) => a && { ...a, aoTocar: () => depoisDoMenu(a.aoTocar) })} aoFechar={voltar} /> : null}
      {porCima === 'baixa' ? (
        <FolhaDaBaixa cobranca={cobranca} nome={nome} aoVoltar={abrirEmBaixa ? aoFechar : voltar} aoFechar={aoFechar} aoMudar={aoMudar} />
      ) : null}
      {porCima === 'parcial' ? <FolhaPagamentoParcial cobranca={cobranca} aoVoltar={voltar} aoFechar={aoFechar} aoMudar={aoMudar} /> : null}
      {porCima === 'renegociar' ? <FolhaRenegociar cobrancas={[cobranca]} aoFechar={aoFechar} aoCancelar={voltar} aoMudar={aoMudar} /> : null}
      {porCima === 'vencimento' ? <FolhaMudarVencimento cobranca={cobranca} aoCancelar={voltar} aoFechar={aoFechar} aoMudar={aoMudar} /> : null}
      {porCima === 'desconto' ? <FolhaDarDesconto cobranca={cobranca} aoCancelar={voltar} aoFechar={aoFechar} aoMudar={aoMudar} /> : null}
    </View>
  );
}

/**
 * "Registrar pagamento" (baixa manual) numa folha por cima do modal, como "Mudar vencimento": data (até hoje), forma e
 * observação; o valor é sempre o do servidor. Sucesso fecha tudo e quem abriu recarrega.
 */
function FolhaDaBaixa({ cobranca, nome, aoVoltar, aoFechar, aoMudar }: {
  cobranca: CobrancaResponse; nome: string; aoVoltar: () => void; aoFechar: () => void; aoMudar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const [data, setData] = useState(dataParaTela(hojeEmBrasilia()));
  const [forma, setForma] = useState<FormaDePagamento | null>('PIX_DIRETO');
  const [observacao, setObservacao] = useState('');
  const [tentou, setTentou] = useState(false);
  const { enviando, erro, concluir } = useConcluir(aoMudar, aoFechar);
  const conta = useContaDaBaixa(forma);
  const iso = dataDaTela(data);
  const erroDaBaixa = validarBaixa({ data: iso ?? null, forma }, hoje);
  const dataInvalida = tentou && (!iso || iso > hoje) ? erroDaBaixa : null;
  const registrar = () => {
    setTentou(true);
    if (erroDaBaixa || !iso || !forma) return;
    concluir(
      () => registrarPagamentoManual(cobranca.id, { data: iso, forma, observacao: observacao.trim() || null, versao: cobranca.versao, ...conta.noPedido }),
      'Pagamento registrado.',
    );
  };
  return (
    <Folha visivel titulo="Registrar pagamento" subtitulo={`${nome} · ${centavosParaTela(cobranca.valorCentavos)}`} aoFechar={aoVoltar}
      statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : undefined}
      rodape={(
        <>
          <Botao rotulo="Voltar" tipo="secundario" aoTocar={aoVoltar} desabilitado={enviando} />
          <Botao rotulo="Registrar pagamento" aoTocar={registrar} carregando={enviando} />
        </>
      )}>
      <Texto variante="suave">{origemDaCobranca(cobranca)}</Texto>
      <CampoData rotulo="Data do pagamento" valor={data} aoMudar={setData} erro={dataInvalida} />
      <Escolha rotulo="Forma de pagamento" opcoes={FORMAS_MANUAIS.map((f) => ({ valor: f.valor as FormaDePagamento | null, rotulo: f.rotulo }))}
        valor={forma} aoMudar={setForma} />
      {conta.campo}
      <Campo rotulo="Observação (opcional)" valor={observacao} aoMudar={setObservacao} linhas={3} maxLength={LIMITES.observacao}
        ajuda="Só a equipe vê; o aluno não." />
    </Folha>
  );
}

/**
 * Lembretes por e-mail desta cobrança, numa lista compacta: o tipo e a data à esquerda, o selo da situação à direita.
 */
function HistoricoDosLembretes({ lembretes }: { lembretes: LembretesDaCobranca }) {
  return (
    <View style={estilos.lembretes}>
      {lembretes.alunoDesligou ? <Texto variante="suave">O aluno desligou os lembretes por e-mail</Texto> : null}
      {lembretes.itens.map((l) => {
        const s = situacaoDoLembrete(l);
        return (
          <View key={l.id} style={estilos.lembrete}>
            <View style={estilos.quem}>
              <Texto>{rotuloDoTipo(l.tipo)}</Texto>
              <Texto variante="pequeno">{s.texto}</Texto>
            </View>
            <Selo texto={s.selo} tipo={s.tom} />
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Entre grupos o dobro do vão de dentro deles (P2): cabeça, valor, ações, linha do tempo e blocos.
  corpo: { gap: espaco(3) },
  cabeca: { gap: espaco(0.5) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5), flexWrap: 'wrap' },
  selos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(0.5) },
  subtitulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.75) },
  id: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.25) },
  identidade: { gap: espaco(1.5) },
  valor: { gap: espaco(0.25) },
  aMao: { gap: espaco(0.5) },
  quem: { flex: 1, gap: 2, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  sublinhado: { textDecorationLine: 'underline' },
  // O link da ficha fica na altura do texto (o alvo de 44 px vem do `minHeight`).
  alvoDoLink: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  duasColunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flex: 1, minWidth: 0, gap: espaco(3) },
  umaColuna: { gap: espaco(3) },
  lembretes: { gap: espaco(1) },
  lembrete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
});
