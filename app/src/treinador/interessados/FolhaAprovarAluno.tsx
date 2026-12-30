import { router } from 'expo-router';
import { ClipboardList, Copy, Dumbbell, FileSignature, Gift, KeyRound, Link, Send, UserPlus, Wallet } from 'lucide-react-native';
import { useRef, useState, type RefObject } from 'react';
import { Linking, StyleSheet, View, type TextInput } from 'react-native';

import { ErroApi } from '../../api/cliente';
import type { PlanoResponse } from '../../api/financeiroTipos';
import type { LayoutDeEnvio } from '../../api/layouts';
import type { AprovacaoResponse, InscricaoDetalhe, ModoFinanceiroDaAprovacao } from '../../api/inscricoesTipos';
import { aprovarInscricao, listarPlanosComerciais, opcoesDeQuestionario } from '../../api/rotas';
import type { OpcaoQuestionario } from '../../api/tipos';
import { planoDoInteressado } from '../../dominio/cobrancaDoInteressado';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { textoDoTreinoDaOferta } from '../../dominio/prazoDeAcesso';
import {
  alunoDoConflito,
  anamneseInicialDoAceite,
  avisosDaAprovacao,
  corpoDaAprovacao,
  errosDaAprovacao,
  foiPago,
  linkDasBoasVindas,
  mensagemDeBoasVindas,
  MAXIMO_DE_DIAS_DE_TESTE,
  MODOS_DE_APROVACAO,
  modosDeAprovacao,
  opcoesDeAnamneseDoAceite,
  PERIODICIDADES,
  primeiroNome,
  valorDaProposta,
  type FormularioDaAprovacao,
} from '../../dominio/inscricoes';
import { montarLinkWaMe, renderizarTags } from '../../dominio/tagsDeLayout';
import { LINK_DE_ENTRADA_DO_ALUNO, TAMANHO_DO_CODIGO } from '../../dominio/otpAluno';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_FORMULARIO, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmCartoes, type OpcaoEmCartao } from '../../ui/EscolhaEmCartoes';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAvisoDoPlano } from '../../ui/useAvisoDoPlano';
import { useCarregar } from '../../ui/useCarregar';
import { CampoMoeda } from '../financeiro/comum';
import { useLayoutsAtivos } from '../layouts/useLayoutsAtivos';
import { copiarOuFalhar } from '../../ui/copiarOuFalhar';

const SEM_PLANO = null;
const CARREGANDO_A_MENSAGEM = 'Carregando a mensagem…';

/**
 * Modos que a folha oferece. Parte de `modosDeAprovacao` (Financeiro ligado + `FINANCEIRO_ALTERAR`) e corrige dois casos que
 * a API aceita ou recusa (`AprovacaoDaInscricao`): "Cobrar depois" sem plano não pede o Financeiro (só aceita o aluno), então
 * sempre existe; a cortesia e o teste de uma inscrição com o pagamento já confirmado são 409 `PAGAMENTO_JA_CONFIRMADO`, então somem. Paga pelo
 * link, só "Pagamento confirmado" vale (a API vincula aquele pagamento).
 * shortcut: regra local à tela, trocar por `modosDeAprovacao` quando o F1 levar o pagamento em conta (pedido no relatório).
 */
function modosDaFolha(base: readonly ModoFinanceiroDaAprovacao[], pagamentoConfirmado: boolean, pagoOnline: boolean): ModoFinanceiroDaAprovacao[] {
  if (pagoOnline) return ['PAGO_AGORA'];
  return MODOS_DE_APROVACAO.map((m) => m.valor).filter((m) =>
    m === 'COBRAR_DEPOIS' || (base.includes(m) && !((m === 'CORTESIA' || m === 'TESTE') && pagamentoConfirmado)));
}

/**
 * "Aprovar aluno" (D7 de `docs/planos/onboarding-otp-anamnese-04-12.md`): uma folha só, já preenchida, que numa ação cadastra o
 * aluno com o WhatsApp da inscrição, libera o acesso ao app pelo e-mail (login por código), contrata o plano (com a primeira
 * cobrança paga, em aberto ou nenhuma) e envia a anamnese com o link. Depois, a mensagem de boas-vindas pronta para o
 * WhatsApp, que só existe nesta folha (o link da anamnese não volta: fechar e abrir de novo não o mostra).
 */
export function FolhaAprovarAluno({ visivel, dados, aoFechar, aoAprovado, aoRecarregar, aoAbrirFicha }: {
  visivel: boolean;
  dados: InscricaoDetalhe;
  /** Fecha a folha; `aprovou` = a inscrição virou aluno (quem abriu recarrega o detalhe). */
  aoFechar: (aprovou: boolean) => void;
  /** A aprovação deu certo: a lista recarrega e as decisões da inscrição saem. */
  aoAprovado: () => void;
  /** A inscrição mudou em outro lugar (versão ou pagamento): recarregar o detalhe. */
  aoRecarregar: () => void;
  aoAbrirFicha: (alunoId: string) => void;
}) {
  // Montada só enquanto aberta: abrir de novo começa do zero (e a mensagem com o link da anamnese não volta).
  if (!visivel) return null;
  return <Aprovacao dados={dados} aoFechar={aoFechar} aoAprovado={aoAprovado} aoRecarregar={aoRecarregar} aoAbrirFicha={aoAbrirFicha} />;
}

/** Uma `Folha` só para o formulário e o resultado: depois de aprovar, título, corpo e rodapé trocam sem fechar a folha. */
function Aprovacao({ dados, aoFechar, aoAprovado, aoRecarregar, aoAbrirFicha }: {
  dados: InscricaoDetalhe;
  aoFechar: (aprovou: boolean) => void;
  aoAprovado: () => void;
  aoRecarregar: () => void;
  aoAbrirFicha: (alunoId: string) => void;
}) {
  const [resultado, setResultado] = useState<AprovacaoResponse | null>(null);
  const fechar = () => aoFechar(!!resultado);
  const formulario = useFormulario({ dados, aoFechar: fechar, aoRecarregar, aoAbrirFicha, aoAprovado: (r) => { setResultado(r); aoAprovado(); } });
  const aprovado = useAlunoAprovado({ dados, resultado, aoAbrirFicha });
  const parte = aprovado ?? formulario;
  return (
    <Folha visivel titulo={aprovado ? 'Aluno aprovado' : 'Aprovar aluno'} aoFechar={fechar} telaCheiaNoCelular rodape={parte.rodape}>
      {parte.conteudo}
    </Folha>
  );
}

/** O formulário da aprovação: conteúdo e rodapé, que a folha da `Aprovacao` desenha. */
function useFormulario({ dados, aoFechar, aoAprovado, aoRecarregar, aoAbrirFicha }: {
  dados: InscricaoDetalhe;
  aoFechar: () => void;
  aoAprovado: (r: AprovacaoResponse) => void;
  aoRecarregar: () => void;
  aoAbrirFicha: (alunoId: string) => void;
}) {
  const { pode, pagamentosHabilitados } = useSessao();
  const { avisar } = useAviso();
  const avisoDoPlano = useAvisoDoPlano(aoFechar);
  // Contratar pede o Financeiro ligado, ler os planos e `FINANCEIRO_ALTERAR` (a API confere de novo).
  const podeContratar = pagamentosHabilitados && pode('FINANCEIRO_LER') && pode('FINANCEIRO_ALTERAR');
  const podeEnviarAnamnese = pode('ANAMNESE_LER') && pode('ANAMNESE_ALTERAR') && pode('ALUNO_SENSIVEL_LER');
  const pagamentoConfirmado = foiPago(dados.pagamento);
  const pagoOnline = dados.pagamento === 'PAGO_ONLINE';
  const valorPago = pagoOnline ? dados.cobrancaOnline?.valorCentavos ?? null : null;
  const modos = modosDaFolha(modosDeAprovacao({ financeiroLigado: pagamentosHabilitados && pode('FINANCEIRO_LER'), financeiroAlterar: pode('FINANCEIRO_ALTERAR') }),
    pagamentoConfirmado, pagoOnline);
  // Vincular o pagamento é contratar: sem o Financeiro, a API recusa.
  const semFinanceiro = pagoOnline && !podeContratar;

  const planos = useCarregar(podeContratar ? 'interessado:planos-comerciais' : null, () => listarPlanosComerciais(false));
  const opcoes = useCarregar(podeEnviarAnamnese ? 'aceite:anamneses' : null, () => opcoesDeQuestionario('ANAMNESE'));
  const semAcessoAsAnamneses = opcoes.erro instanceof ErroApi && opcoes.erro.status === 403;

  // A oferta do link por onde entrou já preenche o teste, a anamnese e o treino (o plano vem na inscrição).
  const oferta = dados.oferta;
  const temModelo = !!oferta?.modeloNome;
  const podeEntregar = pode('TREINO_ALTERAR') && pode('PASTA_ALTERAR');
  const [email, setEmail] = useState('');
  const [modoEscolhido, setModo] = useState<ModoFinanceiroDaAprovacao>(pagamentoConfirmado && modos.includes('PAGO_AGORA') ? 'PAGO_AGORA'
    : oferta?.diasDeTeste && modos.includes('TESTE') ? 'TESTE' : 'COBRAR_DEPOIS');
  const [diasDeTeste, setDiasDeTeste] = useState(oferta?.diasDeTeste ? String(oferta.diasDeTeste) : '');
  const [querEntregar, setQuerEntregar] = useState(true);
  const entregarTreino = temModelo && podeEntregar && querEntregar;
  // `undefined` = a pessoa ainda não mexeu: vale o plano do interessado (proposta, senão o da página) se ainda está ativo.
  const [planoEscolhido, setPlano] = useState<string | null | undefined>(undefined);
  const [valor, setValor] = useState('');
  const [motivoValor, setMotivoValor] = useState('');
  const [anamneseEscolhida, setAnamnese] = useState<string | null | undefined>(undefined);
  const [tentou, setTentou] = useState(false);
  const [doServidor, setDoServidor] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<unknown>(null);
  const [alunoExistente, setAlunoExistente] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  // O segundo toque chega antes de a tela redesenhar: sem a trava sairiam dois pedidos (o segundo voltaria 409).
  const ocupado = useRef(false);
  const refEmail = useRef<TextInput>(null);
  const refPlano = useRef<{ focus: () => void } | null>(null);
  const refValor = useRef<TextInput>(null);
  const refMotivo = useRef<TextInput>(null);
  const refDias = useRef<TextInput>(null);

  const modo = modos.includes(modoEscolhido) ? modoEscolhido : 'COBRAR_DEPOIS';
  const ativos = (planos.dados ?? []).filter((p) => !p.arquivado);
  const doInteressado = planoDoInteressado(dados).id;
  const planoInicial = ativos.some((p) => p.id === doInteressado) ? doInteressado : SEM_PLANO;
  const planoId = !podeContratar || modo === 'CORTESIA' || modo === 'TESTE' ? SEM_PLANO
    : planoEscolhido !== undefined && (planoEscolhido === SEM_PLANO || ativos.some((p) => p.id === planoEscolhido)) ? planoEscolhido : planoInicial;
  const plano = ativos.find((p) => p.id === planoId) ?? null;
  const anamneseId = !podeEnviarAnamnese || semAcessoAsAnamneses ? null
    : anamneseEscolhida !== undefined ? anamneseEscolhida
      : opcoes.dados?.some((o) => o.id === oferta?.anamneseQuestionarioId) ? oferta!.anamneseQuestionarioId! : anamneseInicialDoAceite(opcoes.dados ?? []);

  const form: FormularioDaAprovacao = { email, modo, planoId, valor, motivoValor, anamneseId, diasDeTeste,
    entregarTreino: temModelo ? entregarTreino : undefined };
  const valorDoPlano = plano?.valorCentavos ?? null;
  const locais = errosDaAprovacao(form, valorDoPlano);
  // Erro local só depois da primeira tentativa (o do servidor fica até a pessoa mexer no campo).
  const erros: Record<string, string> = { ...(tentou ? locais : {}), ...doServidor };
  const digitado = valorDaProposta(valor).valor;
  const valorDiferente = !!plano && digitado !== null && digitado !== valorDoPlano;
  const limpar = (campo: string) => setDoServidor((e) => {
    if (!(campo in e)) return e;
    const resto = { ...e };
    delete resto[campo];
    return resto;
  });

  const carregandoListas = (podeContratar && !planos.dados && !planos.erro) || (podeEnviarAnamnese && opcoes.carregando && !opcoes.dados);

  const falhou = (e: unknown) => {
    const aluno = alunoDoConflito(e);
    if (aluno) {
      setAlunoExistente(aluno);
      setErro(e);
      return;
    }
    const codigo = codigoApi(e);
    if (codigo === 'QUESTIONARIO_INDISPONIVEL') {
      // Nada foi criado: a anamnese escolhida saiu do ar. Recarrega as opções e a pessoa escolhe outra.
      avisar('Essa anamnese não está mais disponível. Escolha outra.', 'neutro');
      opcoes.recarregar();
      setAnamnese(undefined);
      return;
    }
    if (codigo === 'CONFLITO_EDICAO') {
      avisar('A inscrição foi alterada em outro lugar. Recarregamos para você conferir.', 'neutro');
      aoRecarregar();
      aoFechar();
      return;
    }
    if (codigo === 'PAGAMENTO_JA_CONFIRMADO') {
      avisar('O pagamento desta inscrição já foi confirmado. Escolha outra opção de pagamento.', 'neutro');
      aoRecarregar();
      return;
    }
    if (codigo === 'PLANO_COMERCIAL_ARQUIVADO') {
      avisar('O plano foi arquivado no Financeiro. Escolha outro.', 'neutro');
      planos.recarregar();
      setPlano(undefined);
      return;
    }
    if (avisoDoPlano(e)) return;
    const porCampo = errosPorCampo(e);
    const mapeados: Record<string, string> = {};
    if (porCampo.email) mapeados.email = porCampo.email;
    if (porCampo.planoComercialId) mapeados.planoId = porCampo.planoComercialId;
    if (porCampo.valorCentavos) mapeados.valor = porCampo.valorCentavos;
    if (porCampo.motivoValor) mapeados.motivoValor = porCampo.motivoValor;
    if (porCampo.diasDeTeste) mapeados.diasDeTeste = porCampo.diasDeTeste;
    if (Object.keys(mapeados).length) {
      setDoServidor(mapeados);
      focar(mapeados);
      return;
    }
    setErro(e);
  };

  const focar = (campos: Record<string, string>) => focarPrimeiroComErro(campos, [
    ['email', refEmail], ['planoId', refPlano], ['valor', refValor], ['motivoValor', refMotivo], ['diasDeTeste', refDias],
  ]);

  const aprovar = () => {
    setTentou(true);
    if (Object.keys(locais).length) {
      focar(locais);
      return;
    }
    if (ocupado.current) return;
    ocupado.current = true;
    setEnviando(true);
    setErro(null);
    setAlunoExistente(null);
    setDoServidor({});
    aprovarInscricao(dados.id, corpoDaAprovacao(form, dados.versao, valorDoPlano)).then(
      (r) => aoAprovado(r),
      falhou,
    ).finally(() => {
      ocupado.current = false;
      setEnviando(false);
    });
  };

  const descricaoDoModo = (m: ModoFinanceiroDaAprovacao, padrao: string) => {
    // Sem poder contratar, "Cobrar depois" só aceita: o pagamento fica combinado fora do app.
    if (m === 'COBRAR_DEPOIS' && !podeContratar) return 'Aceita o aluno agora, sem cobrança no app. O pagamento fica combinado com você.';
    if (semFinanceiro) return 'O pagamento foi feito pelo link. Para vincular ao aluno, quem aprova precisa de acesso ao Financeiro.';
    if (pagoOnline) return 'O pagamento foi feito pelo link. Cria o plano contratado e vincula o pagamento como a primeira cobrança, sem cobrar de novo.';
    if (m === 'PAGO_AGORA' && pagamentoConfirmado) return 'O pagamento já foi confirmado na inscrição. Cria o plano contratado e a primeira cobrança já paga.';
    return padrao;
  };
  const camposDoPlano = podeContratar ? (
    <CamposDoPlano planos={ativos} carregando={!planos.dados && !planos.erro} erroDaLista={planos.erro} aoTentarDeNovo={planos.recarregar}
      semPlano={modo === 'COBRAR_DEPOIS'} planoId={planoId} plano={plano} aoMudarPlano={(id) => { setPlano(id); limpar('planoId'); }}
      valor={valor} aoMudarValor={(t) => { setValor(t); limpar('valor'); }} motivo={motivoValor}
      aoMudarMotivo={(t) => { setMotivoValor(t); limpar('motivoValor'); }} valorDiferente={valorDiferente}
      valorDaProposta={dados.proposta.valorCentavos} valorPago={valorPago} erros={erros} refPlano={refPlano} refValor={refValor} refMotivo={refMotivo}
      precoVistoNaOferta={!!planoId && planoId === oferta?.planoComercialId} />
  ) : null;
  const opcoesDoModo: OpcaoEmCartao<ModoFinanceiroDaAprovacao>[] = MODOS_DE_APROVACAO.filter((m) => modos.includes(m.valor)).map((m) => ({
    valor: m.valor,
    titulo: m.rotulo,
    descricao: descricaoDoModo(m.valor, m.descricao),
    conteudo: m.valor === 'CORTESIA' ? undefined : m.valor !== 'TESTE' ? camposDoPlano : (
      <Campo ref={refDias} rotulo="Dias de teste" valor={diasDeTeste} aoMudar={(t) => { setDiasDeTeste(t.replace(/\D/g, '')); limpar('diasDeTeste'); }}
        erro={erros.diasDeTeste} keyboardType="number-pad" inputMode="numeric" maxLength={String(MAXIMO_DE_DIAS_DE_TESTE).length}
        ajuda="Contando hoje. O último dia é inclusivo." />
    ),
  }));

  const emailDeAcesso = dados.email?.trim() || email.trim();
  const resumo: ItemComIcone[] = [
    { icone: UserPlus, texto: `Cadastra ${dados.nome} como aluno, com o WhatsApp${dados.instagram ? ' e o Instagram' : ''} da inscrição.` },
    emailDeAcesso
      ? { icone: KeyRound, texto: `Libera o acesso ao app pelo e-mail ${emailDeAcesso}: o aluno entra com um código de ${TAMANHO_DO_CODIGO} dígitos, sem senha.` }
      : { icone: KeyRound, tom: 'aviso', texto: 'Sem e-mail, o aluno fica sem acesso ao app até você informar o e-mail na ficha.' },
    modo === 'CORTESIA' ? { icone: Gift, texto: 'Aceita como cortesia, sem plano nem cobrança.' }
      : modo === 'TESTE' ? { icone: Gift, texto: 'Libera o teste, sem plano nem cobrança. Vencido o teste, o acesso fecha e nada é devido.' }
      : { icone: Wallet, texto: plano && pagoOnline ? `Contrata ${plano.nome} por ${centavosParaTela(valorPago)} e vincula o pagamento online como a primeira cobrança paga.` : plano ? (modo === 'PAGO_AGORA' ? `Contrata ${plano.nome} e registra a primeira cobrança como paga.` : `Contrata ${plano.nome}; a primeira cobrança fica em aberto.`)
        : 'Não cria plano nem cobrança.' },
    ...(dados.cobrancaOnline?.situacao === 'ABERTA' ? [{ icone: Link, texto: 'Cancela o link de pagamento em aberto.' }] : []),
    ...(temModelo ? [{ icone: Dumbbell, texto: !entregarTreino ? `O treino "${oferta!.modeloNome}" fica pendente.`
      : oferta!.publicarModelo ? `Publica para o aluno uma cópia do treino "${oferta!.modeloNome}".` : `Cria em rascunho uma cópia do treino "${oferta!.modeloNome}".` }] : []),
    ...(anamneseId ? [{ icone: ClipboardList, texto: 'Envia a anamnese com um link para o aluno responder, sem precisar entrar no app.' }] : []),
  ];

  return {
    rodape: (
      <Botao rotulo="Aprovar aluno" aoTocar={aprovar} carregando={enviando} desabilitado={carregandoListas || semFinanceiro}
        motivo={semFinanceiro ? 'Peça a quem tem acesso ao Financeiro.' : 'Aguarde as listas de planos e anamneses.'} />
    ),
    conteudo: (
      <View style={estilos.corpo}>
        {dados.email ? (
          <View style={estilos.grupo}>
            <CampoLeitura rotulo="E-mail de acesso" valor={dados.email} />
            <Texto variante="pequeno">{`O aluno entra no app com este e-mail e um código de ${TAMANHO_DO_CODIGO} dígitos.`}</Texto>
          </View>
        ) : (
          <Campo ref={refEmail} rotulo="E-mail de acesso (opcional)" valor={email} aoMudar={(t) => { setEmail(t); limpar('email'); }} erro={erros.email}
            autoCapitalize="none" autoCorrect={false} spellCheck={false} keyboardType="email-address" inputMode="email" autoComplete="off"
            maxLength={200}
            ajuda="A inscrição veio sem e-mail. Com ele, o aluno já entra no app por código; sem ele, fica sem acesso por enquanto." />
        )}

        <EscolhaEmCartoes rotulo="Pagamento" opcoes={opcoesDoModo} valor={modo} aoMudar={(m) => { setModo(m); setDoServidor({}); }} />

        {podeEnviarAnamnese && !semAcessoAsAnamneses ? (
          <SeletorDaAnamnese opcoes={opcoes.dados} carregando={opcoes.carregando} erro={opcoes.erro} aoTentarDeNovo={opcoes.recarregar}
            valor={anamneseId} aoMudar={setAnamnese} />
        ) : null}

        {temModelo && podeEntregar ? (
          <Interruptor rotulo="Entregar o treino da oferta" valor={querEntregar} aoMudar={setQuerEntregar} ajuda={oferta!.modeloNome!} />
        ) : temModelo ? (
          <Texto variante="suave">O treino da oferta fica pendente: entregar exige alterar treinos e pastas.</Texto>
        ) : null}

        <ResumoDaAprovacao linhas={resumo} />

        {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
        {alunoExistente && pode('ALUNO_LER') ? (
          <LinhaDeAcoes>
            <Botao rotulo="Abrir ficha do aluno" tipo="secundario" aoTocar={() => aoAbrirFicha(alunoExistente)} />
          </LinhaDeAcoes>
        ) : null}
      </View>
    ),
  };
}

/** Plano (com "Sem plano" no "Cobrar depois"), valor e, só com valor diferente do plano, o motivo. Mora dentro do cartão do modo. */
function CamposDoPlano({ planos, carregando, erroDaLista, aoTentarDeNovo, semPlano, planoId, plano, aoMudarPlano, valor, aoMudarValor,
  motivo, aoMudarMotivo, valorDiferente, valorDaProposta: proposta, valorPago, erros, refPlano, refValor, refMotivo, precoVistoNaOferta }: {
  planos: readonly PlanoResponse[];
  carregando: boolean;
  erroDaLista: unknown;
  aoTentarDeNovo: () => void;
  /** "Cobrar depois" aceita sem plano. */
  semPlano: boolean;
  planoId: string | null;
  plano: PlanoResponse | null;
  aoMudarPlano: (id: string | null) => void;
  valor: string;
  aoMudarValor: (t: string) => void;
  motivo: string;
  aoMudarMotivo: (t: string) => void;
  valorDiferente: boolean;
  valorDaProposta: number | null;
  /** Pago pelo link: o contrato sai neste valor e o campo some. */
  valorPago: number | null;
  erros: Record<string, string>;
  refPlano: RefObject<{ focus: () => void } | null>;
  refValor: RefObject<TextInput | null>;
  refMotivo: RefObject<TextInput | null>;
  /** O plano é o da oferta do link: a pessoa viu o preço no dia da inscrição (não é guardado). */
  precoVistoNaOferta: boolean;
}) {
  if (erroDaLista) return <MensagemErro texto="Não foi possível carregar os planos do Financeiro." erro={erroDaLista} tentarDeNovo={aoTentarDeNovo} />;
  if (carregando) return <Texto variante="suave">Carregando os planos.</Texto>;
  if (planos.length === 0) {
    return <Texto variante="pequeno">{semPlano ? 'Nenhum plano ativo no Financeiro: o aluno é aceito sem plano.' : 'Nenhum plano ativo no Financeiro. Crie um plano em Financeiro › Planos.'}</Texto>;
  }
  const opcoes = [
    ...(semPlano ? [{ valor: null, rotulo: 'Sem plano (só aceitar)' }] : []),
    ...planos.map((p) => ({ valor: p.id as string | null, rotulo: `${p.nome} · ${centavosParaTela(p.valorCentavos)} · ${PERIODICIDADES[p.periodicidade]}` })),
  ];
  const propostaDiferente = !!plano && proposta !== null && proposta !== plano.valorCentavos;
  return (
    <View style={estilos.grupo}>
      {/* `EscolhaSuspensa` não tem `ref`: o foco no erro cai no primeiro campo focável seguinte. */}
      <View ref={refPlano as never} style={estilos.campoCurto}>
        <EscolhaSuspensa<string | null> rotulo="Plano" titulo="Plano do aluno" opcoes={opcoes} valor={planoId} aoMudar={aoMudarPlano}
          semBusca={opcoes.length <= 8} />
        {erros.planoId ? <MensagemDeErro erro={erros.planoId} /> : null}
      </View>
      {valorPago !== null ? (
        <View style={estilos.grupo}>
          <CampoLeitura rotulo="Valor pago pelo link" valor={centavosParaTela(valorPago)} numerico />
          {plano && plano.periodicidade !== 'PARCELA_UNICA' ? (
            <Texto variante="pequeno">O contrato fica neste valor. Se as próximas cobranças forem de outro, altere depois na ficha do aluno.</Texto>
          ) : null}
        </View>
      ) : plano ? (
        <CampoMoeda ref={refValor} mascara rotulo="Valor (opcional)" texto={valor} aoMudar={aoMudarValor} erro={erros.valor}
          ajuda={`Em branco, vale o do plano: ${centavosParaTela(plano.valorCentavos)}.${propostaDiferente ? ` A proposta combinou ${centavosParaTela(proposta)}.` : ''}`} />
      ) : null}
      {plano && precoVistoNaOferta && valorPago === null ? (
        <Texto variante="pequeno">A pessoa viu o preço do plano no dia da inscrição. Se ele mudou depois, ajuste o valor.</Texto>
      ) : null}
      {plano && valorDiferente ? (
        <Campo ref={refMotivo} rotulo="Motivo do valor diferente" valor={motivo} aoMudar={aoMudarMotivo} erro={erros.motivoValor} maxLength={200}
          placeholder="Ex.: desconto combinado na conversa" />
      ) : null}
    </View>
  );
}

/**
 * "Enviar anamnese": "Não enviar agora" mais as anamneses publicadas, a padrão já marcada. `Escolha` (botões que quebram linha),
 * como o painel de aceite de antes: poucas opções e nenhuma folha por cima da folha.
 */
function SeletorDaAnamnese({ opcoes, carregando, erro, aoTentarDeNovo, valor, aoMudar }: {
  opcoes: readonly OpcaoQuestionario[] | undefined;
  carregando: boolean;
  erro: unknown;
  aoTentarDeNovo: () => void;
  valor: string | null;
  aoMudar: (valor: string | null) => void;
}) {
  if (erro && !opcoes) return <MensagemErro texto="Não foi possível carregar as anamneses." tentarDeNovo={aoTentarDeNovo} erro={erro} />;
  if (!opcoes) return carregando ? <Texto variante="suave">Carregando as anamneses.</Texto> : null;
  if (opcoes.length === 0) return <Texto variante="suave">Nenhuma anamnese publicada: dá para enviar depois, pela ficha do aluno.</Texto>;
  return <Escolha rotulo="Enviar anamnese" valor={valor} opcoes={opcoesDeAnamneseDoAceite(opcoes)} aoMudar={aoMudar} />;
}

/** O lembrete sob a mensagem de boas-vindas, uma ideia por item (14/12, lista com ícones). */
const ANTES_DE_ENVIAR: readonly ItemComIcone[] = [
  { icone: Send, texto: 'Abrir o WhatsApp não envia nada: confira e envie.' },
  { icone: Link, texto: 'O link da anamnese só aparece agora; depois, gere outro na ficha do aluno.' },
];

/** O que a aprovação faz, em frases curtas, antes do botão: a confirmação mora aqui (sem painel por cima). */
function ResumoDaAprovacao({ linhas }: { linhas: readonly ItemComIcone[] }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.resumo, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <Texto variante="secao" nivel={3}>Ao aprovar</Texto>
      <ListaComIcones itens={linhas} />
    </View>
  );
}

/**
 * A mensagem de boas-vindas: o layout `BOAS_VINDAS_ACESSO` padrão só com o acesso liberado (o de fábrica diz "está liberado");
 * sem acesso, ou sem layout, a mensagem fixa (`mensagemDeBoasVindas`, que já diz "Em seguida enviamos o seu acesso"). O link da
 * anamnese nunca some: layout sem a tag (o de fábrica não tem) ganha o link no fim.
 */
export function textoDasBoasVindas(r: Pick<AprovacaoResponse, 'acessoLiberado' | 'emailDeAcesso' | 'anamneseLink'>, layout: LayoutDeEnvio | null,
  d: { nome: string; email: string | null | undefined; consultoria: string | null | undefined }): string {
  const email = r.emailDeAcesso ?? d.email ?? '';
  if (!layout || !r.acessoLiberado || !email) return mensagemDeBoasVindas(r, { nome: d.nome, consultoria: d.consultoria });
  const texto = renderizarTags(layout.conteudo, {
    '#PESSOA.PRIMEIRO_NOME#': primeiroNome(d.nome),
    '#PESSOA.NOME#': d.nome,
    '#PESSOA.EMAIL#': email,
    '#CONSULTORIA.NOME#': d.consultoria ?? '',
    '#LINK.APP#': LINK_DE_ENTRADA_DO_ALUNO,
    '#LINK.ANAMNESE#': r.anamneseLink ?? '',
  });
  // shortcut: frase copiada de `mensagemDeBoasVindas` (inscricoes.ts, fora da lista); extrair para lá quando o dono puder exportá-la.
  return r.anamneseLink && !texto.includes(r.anamneseLink)
    ? `${texto}\n\nAntes de começar, responda a anamnese por este link (ele vale uma vez): ${r.anamneseLink}`
    : texto;
}

/**
 * Depois da aprovação: como ficou o acesso, o plano e a anamnese e a mensagem de boas-vindas pronta (como entrar com o código de
 * 6 dígitos e o link da anamnese). Abrir o WhatsApp só prepara o texto: quem envia é a pessoa.
 */
export function useAlunoAprovado({ dados, resultado: r, aoAbrirFicha }: {
  dados: InscricaoDetalhe;
  /** `null` antes de aprovar: nada a mostrar. */
  resultado: AprovacaoResponse | null;
  aoAbrirFicha: (alunoId: string) => void;
}) {
  const { pode, marca, contratosHabilitados } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { padrao: layoutBoasVindas, carregando = false } = useLayoutsAtivos('BOAS_VINDAS_ACESSO', 'WHATSAPP', !!r);
  if (!r) return null;
  // Enquanto o layout carrega, nada de mensagem: a fixa só vale quando a consultoria não tem layout.
  const mensagem = carregando ? null : textoDasBoasVindas(r, layoutBoasVindas, { nome: dados.nome, email: dados.email, consultoria: marca?.nome });
  const whatsapp = mensagem === null ? null
    : montarLinkWaMe(r.whatsapp ?? dados.whatsapp, mensagem) ?? linkDasBoasVindas(r.whatsapp ?? dados.whatsapp, mensagem);
  const avisos = avisosDaAprovacao(r, r.anamneseId !== null || r.anamneseLink !== null);
  const acesso = r.acessoLiberado
    ? { selo: 'Acesso liberado', tipo: 'sucesso' as const, texto: `Entra no app com ${r.emailDeAcesso ? 'este e-mail' : 'o e-mail de acesso'} e um código de ${TAMANHO_DO_CODIGO} dígitos.` }
    : r.emailEmUso
      ? { selo: 'E-mail em uso', tipo: 'atencao' as const, texto: null }
      : { selo: 'Sem acesso ao app', tipo: 'neutro' as const, texto: null };

  const abrirWhatsApp = () => {
    if (!whatsapp) return;
    Linking.openURL(whatsapp).catch(() => avisar('Não foi possível abrir o WhatsApp neste aparelho. Copie a mensagem.', 'perigo'));
  };
  const copiar = () => {
    if (mensagem === null) return;
    copiarOuFalhar(mensagem).then(
      () => avisar('Mensagem copiada.', 'sucesso'),
      () => avisar('Não foi possível copiar. Selecione e copie à mão.', 'perigo'),
    );
  };

  return {
    rodape: <>
      <Botao rotulo="Copiar mensagem" tipo="secundario" Icone={Copy} aoTocar={copiar} desabilitado={mensagem === null} motivo={CARREGANDO_A_MENSAGEM} />
      <Botao rotulo="Enviar boas-vindas no WhatsApp" aoTocar={abrirWhatsApp} desabilitado={!whatsapp}
        motivo={mensagem === null ? CARREGANDO_A_MENSAGEM : 'O WhatsApp da inscrição não tem DDD válido. Copie a mensagem.'} />
    </>,
    conteudo: (
      <View style={estilos.corpo} accessibilityLiveRegion="polite">
        <Texto>{`${dados.nome} agora é aluno da consultoria. A inscrição fica em Aceitos.`}</Texto>
        <View style={estilos.grupo}>
          <View style={estilos.linhaDoSelo}>
            <Texto variante="rotulo" cor={cores.texto}>Acesso ao app</Texto>
            <Selo texto={acesso.selo} tipo={acesso.tipo} />
          </View>
          {acesso.texto ? <Texto variante="pequeno">{acesso.texto}</Texto> : null}
          {/* O código vai para este e-mail: digitado errado, o aluno não entra. Em destaque para o treinador conferir (D4). */}
          {r.acessoLiberado && r.emailDeAcesso ? (
            <Texto accessibilityLabel={`E-mail de acesso: ${r.emailDeAcesso}`} selectable style={estilos.emailDeAcesso}>{r.emailDeAcesso}</Texto>
          ) : null}
          {avisos.map((a) => <Texto key={a} variante="pequeno" cor={cores.texto}>{a}</Texto>)}
          {r.acessoAte ? <Texto variante="pequeno">{`Teste até ${dataParaTela(r.acessoAte)}, inclusive.`}</Texto> : null}
          {r.treino ? <Texto variante="pequeno">{textoDoTreinoDaOferta(r.treino)}</Texto> : null}
          {r.contratacaoId ? <Texto variante="pequeno">Plano contratado: as cobranças ficam no Financeiro, na ficha do aluno.</Texto> : null}
          {r.anamneseId ? <Texto variante="pequeno">{r.anamneseLink ? 'Anamnese enviada: o link está na mensagem e vale uma vez.' : 'Anamnese enviada: o aluno responde no app.'}</Texto> : null}
        </View>
        <View style={estilos.grupo}>
          <Texto variante="secao" nivel={3}>Mensagem de boas-vindas</Texto>
          <View style={[estilos.mensagem, { borderColor: cores.borda, backgroundColor: cores.superficie2 }]}>
            {mensagem === null ? <Texto variante="suave">{CARREGANDO_A_MENSAGEM}</Texto>
              : <Texto selectable style={estilos.textoDaMensagem}>{mensagem}</Texto>}
          </View>
          <ListaComIcones itens={ANTES_DE_ENVIAR} />
        </View>
        {pode('ALUNO_LER') || (contratosHabilitados && pode('CONTRATO_ALTERAR')) ? (
          <LinhaDeAcoes>
            {pode('ALUNO_LER') ? (
              <Botao rotulo="Abrir ficha do aluno" tipo="secundario" aoTocar={() => aoAbrirFicha(r.alunoId)} />
            ) : null}
            {contratosHabilitados && pode('CONTRATO_ALTERAR') ? (
              <Botao
                rotulo="Gerar contrato"
                tipo="secundario"
                Icone={FileSignature}
                aoTocar={() => router.push(`/treinador/alunos/${r.alunoId}?aba=contratos&gerarContrato=1` as never)}
              />
            ) : null}
          </LinhaDeAcoes>
        ) : null}
      </View>
    ),
  };
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2.5) },
  grupo: { gap: espaco(1) },
  campoCurto: { alignSelf: 'stretch', maxWidth: LARGURA_FORMULARIO },
  resumo: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  emailDeAcesso: { fontFamily: fontes.negrito, fontSize: 18 },
  linhaDoSelo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  mensagem: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textoDaMensagem: { fontFamily: fontes.normal, fontSize: 14, lineHeight: 20 },
});
