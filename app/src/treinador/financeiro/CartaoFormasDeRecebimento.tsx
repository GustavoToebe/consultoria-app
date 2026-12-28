import { Trash2 } from 'lucide-react-native';
import { createContext, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type KeyboardTypeOptions, type StyleProp, type TextInput, type TextInputProps, type ViewStyle } from 'react-native';

import type { SituacaoHomologacao } from '../../api/financeiroOvertrainingPay';
import type { FormasDeRecebimento, TipoDeChavePix } from '../../api/financeiroTipos';
import { apagarDadosDoPix } from '../../api/financeiroF1';
import { buscarFormasDeRecebimento, salvarFormasDeRecebimento } from '../../api/rotas';
import {
  contadorDoPix, corpoDasFormas, DICA_DA_CHAVE_ALEATORIA, estadoDasFormas, formasAlteradas, LIMITES_DO_PIX, mascaraDaChavePix, MENSAGEM_APAGAR_PIX,
  MENSAGEM_CAMPOS_DAS_FORMAS, MENSAGEM_PIX_APAGADO, podeApagarPix, TIPOS_DE_CHAVE_PIX, traduzirErroDasFormas,
  traduzirErroDoApagarPix, type CampoDasFormas, type ErrosDasFormas, type EstadoDasFormas,
} from '../../dominio/formasDeRecebimento';
import { faltaNaInfinitePay, faltaNoPix, type ResultadoDaSecao } from '../../dominio/recebimento';
import { seloDaHomologacao } from '../../dominio/overtrainingPay';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { semPreencher } from '../../ui/CampoDeChave';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { useRolagem } from '../../ui/RolagemComTopo';
import { useCarregar } from '../../ui/useCarregar';
import { GrupoDeOpcoes, LinhaDeOpcao, LinkDeAba } from './AjustesDaAba';
import { CampoEmDestaque, ConfiguracaoDaForma } from './BlocoDaForma';
import { ColunasDoRecebimento, PREENCHER_A_COLUNA } from './ColunasDoRecebimento';
import { PreviaDoRecebimento } from './PreviaDoRecebimento';
import { useSecaoDoSalvar } from './SalvarDoRecebimento';

/** Para a homologação (renderizada aqui dentro) buscar as formas de novo quando o servidor desliga uma delas. */
export const RecarregarAsFormas = createContext<() => void>(() => {});

const TITULO = 'Formas de recebimento';
const DESCRICAO = 'Como o aluno pode pagar as cobranças, na Conta dele.';
const TEXTO_MANUAL = 'Você combina com o aluno e registra o pagamento à mão. É o que ele vê quando nenhuma outra forma vale para a cobrança.';
const TEXTO_PIX = 'O aluno copia um código Pix com o valor da cobrança e paga no app do banco. Você confere o extrato e registra o pagamento à mão.';
// A recomendação (chave aleatória) fica uma vez só, na ajuda do campo da chave (`DICA_DA_CHAVE_ALEATORIA`).
const AVISO_DA_CHAVE = 'A chave Pix vai dentro do código que o aluno copia: quem tiver o código consegue ver a chave.';

/** O link próprio, com "Planos › Link de pagamento" levando à aba Planos (onde o link de cada plano é posto). */
const textoDoLinkProprio = (
  <>O aluno abre o link que você põe no plano (<LinkDeAba aba="planos" texto="Planos › Link de pagamento" />). Vale só para a mensalidade; você registra o pagamento à mão.</>
);

/** Teclado e ajuda por tipo de chave (os exemplos são fictícios). */
const DO_TIPO: Readonly<Record<TipoDeChavePix, { teclado: KeyboardTypeOptions; modo: TextInputProps['inputMode']; ajuda: string }>> = {
  CPF: { teclado: 'number-pad', modo: 'numeric', ajuda: 'Só os números; os pontos e o traço entram sozinhos.' },
  CNPJ: { teclado: 'default', modo: 'text', ajuda: 'Números e letras do CNPJ; a pontuação entra sozinha.' },
  EMAIL: { teclado: 'email-address', modo: 'email', ajuda: 'O e-mail cadastrado como chave no seu banco.' },
  TELEFONE: { teclado: 'phone-pad', modo: 'tel', ajuda: 'Com DDD, como (45) 99999-8888.' },
  ALEATORIA: { teclado: 'default', modo: 'text', ajuda: 'Cole a chave de 36 caracteres que o seu banco mostra.' },
};

/** A forma, para o selo do resumo "Ligadas agora" achar a linha dela. */
type Forma = 'overtrainingPay' | 'infinitePay' | 'linkProprio' | 'pix' | 'manual';
interface Ligada { forma: Forma; texto: string; tipo: TipoSelo }
/** "Falta a InfiniteTag" no meio da frase: "InfinitePay · falta a InfiniteTag". */
const comFalta = (titulo: string, falta: string | null): Pick<Ligada, 'texto' | 'tipo'> =>
  (falta ? { texto: `${titulo} · ${falta.charAt(0).toLowerCase()}${falta.slice(1)}`, tipo: 'atencao' } : { texto: titulo, tipo: 'neutro' });

const rotuloDoTipo = (t: TipoDeChavePix | null) => TIPOS_DE_CHAVE_PIX.find((o) => o.valor === t)?.rotulo ?? null;
const ligada = (v: boolean) => (v ? 'Ligado' : 'Desligado');

/**
 * Formas de recebimento da consultoria (`GET/PUT /financeiro/formas-de-recebimento`) e as colunas da aba Recebimento (pedido do
 * Gustavo, 28/11; `ColunasDoRecebimento`): formas | integrações externas | "O que o aluno vê", que nasce daqui porque segue o
 * que está na tela (salvo ou não). Uma linha por forma, com o interruptor à direita; o Pix ligado abre os dados logo embaixo, e
 * a InfinitePay se configura no cartão dela, nas integrações. Forma ligada sem configuração ganha o selo âmbar "● Falta a ..."
 * e o campo que falta em destaque. A homologação do Overtraining Pay vem logo depois deste cartão: embaixo numa coluna só, ao lado
 * (abrindo a coluna do meio) nas três colunas. O Manual está
 * sempre ligado. A chave Pix é DADO PESSOAL: a API só devolve `chaveMascarada`; o que se digita vive só no estado deste
 * formulário (e no da prévia, em memória) e some ao salvar (o formulário nasce de novo pela `versao`). Ler exige
 * `FINANCEIRO_LER` e `ALUNO_LER`; sem `FINANCEIRO_ALTERAR`, só leitura. `comInfinitePay` falso (módulo da InfinitePay
 * desligado na instalação): a linha some e o valor gravado segue igual no `PUT`. Salvar é o rodapé da aba
 * (`useSecaoDoSalvar`); "Apagar dados do Pix" (D12) confirma no painel e grava na hora, fora dele.
 */
export function CartaoFormasDeRecebimento({
  podeAlterar,
  comInfinitePay,
  infinitePayConfigurada,
  tagNaoSalva,
  comOvertrainingPay = false,
  overtrainingPayAtivo = false,
  overtrainingPaySituacao,
  homologacao,
  integracoes,
  tresColunas,
  aoIrParaATag,
}: {
  podeAlterar: boolean;
  comInfinitePay: boolean;
  /** A InfiniteTag está salva (o "Pagar" da InfinitePay só aparece ao aluno com ela); `undefined` enquanto carrega. */
  infinitePayConfigurada: boolean | undefined;
  /** A InfiniteTag do campo difere da salva (e se ela vale): a prévia segue o que está na tela. */
  tagNaoSalva: { valida: boolean } | null;
  /** Overtraining Pay habilitado na plataforma. */
  comOvertrainingPay?: boolean;
  /** Subconta homologada (`ATIVA`): só então o interruptor do Overtraining Pay fica liberado. */
  overtrainingPayAtivo?: boolean;
  overtrainingPaySituacao?: SituacaoHomologacao;
  /** A homologação do Overtraining Pay: logo depois das formas (embaixo numa coluna só; no topo da coluna do meio nas três). */
  homologacao?: ReactNode;
  /** A coluna "Integrações externas" (InfinitePay e Kiwify); nula quando nenhuma está na instalação. */
  integracoes?: ReactNode;
  tresColunas: boolean;
  /** Ligou a InfinitePay sem a InfiniteTag salva, ou tocou no link da prévia: a aba leva o foco ao campo (nunca ao carregar a tela). */
  aoIrParaATag: () => void;
}) {
  const { pode } = useSessao();
  const podeLer = pode('ALUNO_LER');
  const carga = useCarregar(podeLer ? 'formas-de-recebimento' : null, () => buscarFormasDeRecebimento());
  const { dados, erro, recarregar, definir } = carga;
  // O que o formulário tem na tela, para a prévia. Vale só para a versão em que foi digitado: salvar ou recarregar traz outra.
  const [naTela, setNaTela] = useState<{ versao: number | null; estado: EstadoDasFormas } | null>(null);
  const gravado = dados ? estadoDasFormas(dados) : null;
  const estadoDaPrevia = naTela && dados && naTela.versao === dados.versao ? naTela.estado : gravado;
  // As formas são o único cartão da coluna delas (a homologação abre a coluna do meio): esticam até o fim da linha nas três colunas.
  const comHomologacao = comOvertrainingPay && !!homologacao;
  const doCartao = PREENCHER_A_COLUNA;

  let cartao: ReactNode;
  if (!podeLer || !dados) {
    // Sem as formas (sem permissão de ver alunos, carregando ou com erro), as configurações das integrações seguem à mão.
    cartao = (
      <>
        <Cartao titulo={TITULO} descricao={podeLer ? DESCRICAO : undefined} style={doCartao} preencher>
          {!podeLer
            ? <Texto variante="suave">Para ver as formas de recebimento, o seu perfil precisa também da permissão de ver alunos. Peça a um administrador da consultoria.</Texto>
            : erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : <Esqueleto />}
        </Cartao>
      </>
    );
  } else if (!podeAlterar) {
    cartao = <Leitura dados={dados} comInfinitePay={comInfinitePay} comOvertrainingPay={comOvertrainingPay} style={doCartao} preencher />;
  } else {
    // A chave do formulário é a versão: salvar ou recarregar traz outra versão e o formulário nasce de novo, sem resto de digitação.
    cartao = (
      <Formulario
        key={dados.versao ?? 'novo'}
        dados={dados}
        style={doCartao}
        preencher
        homologacaoAoLado={tresColunas}
        comInfinitePay={comInfinitePay}
        infinitePayConfigurada={infinitePayConfigurada}
        comOvertrainingPay={comOvertrainingPay}
        overtrainingPayAtivo={overtrainingPayAtivo}
        overtrainingPaySituacao={overtrainingPaySituacao}
        aoLigarInfinitePaySemTag={aoIrParaATag}
        // Salvar ou recarregar esquece o que estava na tela (a chave digitada inclusive): a prévia volta ao gravado.
        aoSalvar={(novo) => { setNaTela(null); definir(novo); }}
        aoRecarregar={() => { setNaTela(null); recarregar(); }}
        aoMudarEstado={(estado) => setNaTela({ versao: dados.versao, estado })}
      />
    );
  }
  return (
    <ColunasDoRecebimento
      tresColunas={tresColunas}
      formas={cartao}
      homologacao={comHomologacao ? <RecarregarAsFormas value={recarregar}>{homologacao}</RecarregarAsFormas> : null}
      integracoes={integracoes}
      previa={podeLer ? (
        <PreviaDoRecebimento
          formas={estadoDaPrevia ? {
            estado: estadoDaPrevia,
            infinitePay: { naInstalacao: comInfinitePay, configurada: tagNaoSalva ? tagNaoSalva.valida : infinitePayConfigurada },
            overtrainingPay: { naInstalacao: comOvertrainingPay, ativa: overtrainingPayAtivo },
          } : null}
          naoSalvo={!!tagNaoSalva || (!!estadoDaPrevia && !!gravado && formasAlteradas(estadoDaPrevia, gravado))}
          aoIrParaATag={podeAlterar ? aoIrParaATag : undefined}
        />
      ) : null}
    />
  );
}

function Leitura({ dados, comInfinitePay, comOvertrainingPay, style, preencher }: {
  dados: FormasDeRecebimento; comInfinitePay: boolean; comOvertrainingPay: boolean; style?: StyleProp<ViewStyle>; preencher?: boolean;
}) {
  const p = dados.pixConfig;
  const valor = (texto: string) => <Texto variante="suave">{texto}</Texto>;
  return (
    <Cartao titulo={TITULO} descricao={DESCRICAO} style={style} preencher={preencher}>
      <GrupoDeOpcoes preencher={preencher}>
        {comOvertrainingPay ? (
          <LinhaDeOpcao titulo="Overtraining Pay" descricao="Principal · No aplicativo" controle={valor(ligada(dados.overtrainingPay === true))} />
        ) : null}
        {comInfinitePay ? (
          <LinhaDeOpcao titulo="InfinitePay" controle={valor(ligada(dados.infinitePay))} />
        ) : null}
        <LinhaDeOpcao titulo="Link de pagamento próprio" controle={valor(ligada(dados.linkProprio))} />
        <LinhaDeOpcao titulo="Pix copia e cola" controle={valor(ligada(dados.pix))}>
          {p ? (
            <ConfiguracaoDaForma>
              <CamposEmLinha minimo={160}>
                <CampoLeitura rotulo="Tipo da chave" valor={rotuloDoTipo(p.tipoChave)} />
                <CampoLeitura rotulo="Chave Pix" valor={p.chaveMascarada} />
                <CampoLeitura rotulo="Nome do recebedor" valor={p.nomeRecebedor} />
                <CampoLeitura rotulo="Cidade" valor={p.cidade} />
              </CamposEmLinha>
            </ConfiguracaoDaForma>
          ) : null}
        </LinhaDeOpcao>
        <LinhaDeOpcao titulo="Manual" controle={<Selo texto="Sempre ligado" tipo="neutro" />} />
      </GrupoDeOpcoes>
      <Texto variante="suave">Para mudar as formas de recebimento, peça a quem administra o financeiro.</Texto>
    </Cartao>
  );
}

function Formulario({
  dados,
  style,
  preencher,
  homologacaoAoLado,
  comInfinitePay,
  infinitePayConfigurada,
  comOvertrainingPay,
  overtrainingPayAtivo,
  overtrainingPaySituacao,
  aoLigarInfinitePaySemTag,
  aoSalvar,
  aoRecarregar,
  aoMudarEstado,
}: {
  dados: FormasDeRecebimento;
  style?: StyleProp<ViewStyle>;
  preencher?: boolean;
  /** Nas três colunas a homologação fica ao lado deste cartão, não embaixo: a frase que aponta para ela diz onde. */
  homologacaoAoLado: boolean;
  comInfinitePay: boolean;
  infinitePayConfigurada: boolean | undefined;
  comOvertrainingPay: boolean;
  overtrainingPayAtivo: boolean;
  overtrainingPaySituacao?: SituacaoHomologacao;
  aoLigarInfinitePaySemTag?: () => void;
  aoSalvar: (novo: FormasDeRecebimento) => void;
  aoRecarregar: () => void;
  /** Cada mudança (e o descartar) vai para a prévia. */
  aoMudarEstado: (estado: EstadoDasFormas) => void;
}) {
  const { avisar } = useAviso();
  const gravado = estadoDasFormas(dados);
  const [estado, setEstado] = useState<EstadoDasFormas>(gravado);
  const [trocando, setTrocando] = useState(false);
  const [erros, setErros] = useState<ErrosDasFormas>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<unknown>(null);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erroDoApagar, setErroDoApagar] = useState<string | null>(null);
  const refTipo = useRef<{ focus: () => void } | null>(null);
  const refChave = useRef<TextInput>(null);
  const refNome = useRef<TextInput>(null);
  const refCidade = useRef<TextInput>(null);
  const refTrocar = useRef<View>(null);
  // O resumo "Ligadas agora" leva às linhas das formas (`LinhaDeOpcao alvo`) pela rolagem da `Tela` (web e celular).
  const { rolarAte } = useRolagem();

  // Trocar o tipo da chave gravada pede a chave nova (o servidor recusa sem ela): o campo aparece sozinho. Erro na chave (do
  // servidor, com a gravada) também abre o campo: o erro precisa de um lugar e a saída é digitar outra.
  const campoDaChave = !estado.chaveConfigurada || trocando || estado.tipoChave !== estado.tipoChaveGravado || !!erros.chave;
  const mudou = formasAlteradas(estado, gravado);
  const mudar = (parcial: Partial<EstadoDasFormas>, campo?: CampoDasFormas) => {
    const novo = { ...estado, ...parcial };
    setEstado(novo);
    aoMudarEstado(novo);
    if (campo) setErros((e) => ({ ...e, [campo]: undefined }));
    setMensagem(null);
  };

  const descartar = () => {
    setEstado(gravado);
    aoMudarEstado(gravado);
    setTrocando(false);
    setErros({});
    setMensagem(null);
    setErroGeral(null);
  };

  const focarPrimeiro = (e: ErrosDasFormas) => {
    if (e.tipoChave) refTipo.current?.focus();
    else if (e.chave) refChave.current?.focus();
    else if (e.nomeRecebedor) refNome.current?.focus();
    else if (e.cidade) refCidade.current?.focus();
  };

  const validar = (focar: boolean) => {
    const r = corpoDasFormas(estado);
    setErroGeral(null);
    if (r.ok) {
      setErros({});
      setMensagem(null);
      return true;
    }
    setErros(r.erros);
    setMensagem(MENSAGEM_CAMPOS_DAS_FORMAS);
    if (focar) focarPrimeiro(r.erros);
    return false;
  };

  const salvar = (): Promise<ResultadoDaSecao> => {
    const r = corpoDasFormas(estado);
    if (!r.ok) return Promise.resolve('invalido');
    return salvarFormasDeRecebimento(r.corpo).then(
      (novo) => {
        aoSalvar(novo);
        return 'salvo' as const;
      },
      (e: unknown) => {
        const t = traduzirErroDasFormas(e);
        if (t.recarregar) {
          avisar(t.mensagem, 'neutro');
          aoRecarregar();
          return 'recarregado' as const;
        }
        setErros(t.campos);
        setMensagem(t.mensagem);
        setErroGeral(Object.keys(t.campos).length === 0 ? e : null);
        focarPrimeiro(t.campos);
        return 'erro' as const;
      },
    );
  };

  useSecaoDoSalvar('formas', { rotulo: 'Formas de recebimento', mudou, validar, salvar, descartar });

  const apagarPix = () => {
    if (dados.versao === null) return;
    setApagando(true);
    setErroDoApagar(null);
    apagarDadosDoPix(dados.versao).then(
      (novo) => {
        setApagando(false);
        setConfirmandoApagar(false);
        avisar(MENSAGEM_PIX_APAGADO, 'sucesso');
        aoSalvar(novo);
      },
      (e: unknown) => {
        setApagando(false);
        const t = traduzirErroDoApagarPix(e);
        if (t.recarregar) {
          setConfirmandoApagar(false);
          avisar(t.mensagem, 'neutro');
          aoRecarregar();
          return;
        }
        setErroDoApagar(t.mensagem);
      },
    );
  };
  const botaoApagarPix = podeApagarPix(dados) ? (
    <LinhaDeAcoes>
      <Botao rotulo="Apagar dados do Pix" tipo="perigo" Icone={Trash2}
        aoTocar={() => { setErroDoApagar(null); setConfirmandoApagar(true); }} />
    </LinhaDeAcoes>
  ) : null;

  const doTipo = estado.tipoChave ? DO_TIPO[estado.tipoChave] : null;
  // A dica da chave aleatória some quando ela já é a escolhida.
  const ajudaDaChave = estado.tipoChave === 'ALEATORIA'
    ? doTipo?.ajuda
    : `${doTipo?.ajuda ?? 'Escolha antes o tipo da chave.'} ${DICA_DA_CHAVE_ALEATORIA}`;
  const ajudaDaInfinitePay = infinitePayConfigurada === false
    ? 'O aluno paga por Pix ou cartão no link da InfinitePay. Ele só vê este "Pagar" depois que a sua InfiniteTag estiver salva, em Integrações externas.'
    : 'O aluno paga por Pix ou cartão no link da InfinitePay, e o pagamento é registrado sozinho.';
  const faltaNaInfinite = faltaNaInfinitePay(estado.infinitePay, infinitePayConfigurada);
  const faltaPix = faltaNoPix(estado.pix, estado.chaveConfigurada);

  // "Ligadas agora" (11/12): o que está ligado NA TELA (salvo ou não), com o mesmo "Falta a ..." das linhas; o Manual sempre.
  const ligadas: Ligada[] = [
    ...(comOvertrainingPay && estado.overtrainingPay ? [{ forma: 'overtrainingPay' as const, texto: 'Overtraining Pay', tipo: 'neutro' as const }] : []),
    ...(comInfinitePay && estado.infinitePay ? [{ forma: 'infinitePay' as const, ...comFalta('InfinitePay', faltaNaInfinite) }] : []),
    ...(estado.linkProprio ? [{ forma: 'linkProprio' as const, texto: 'Link de pagamento próprio', tipo: 'neutro' as const }] : []),
    ...(estado.pix ? [{ forma: 'pix' as const, ...comFalta('Pix copia e cola', faltaPix) }] : []),
    { forma: 'manual', texto: 'Manual', tipo: 'neutro' },
  ];
  // Clicar no selo rola até a linha da forma e, na web, leva o foco a ela (quem usa o teclado continua de lá).
  const irParaALinha = (forma: Forma) => {
    rolarAte([`forma-${forma}`]);
    if (Platform.OS === 'web') document.getElementById(`forma-${forma}`)?.focus({ preventScroll: true });
  };

  const ligarInfinitePay = (v: boolean) => {
    mudar({ infinitePay: v });
    if (v && infinitePayConfigurada === false) aoLigarInfinitePaySemTag?.();
  };
  const ligarPix = (v: boolean) => {
    mudar({ pix: v });
    // Ligou sem chave gravada: o foco vai ao primeiro campo que falta (o tipo, ou a chave se o tipo já está escolhido).
    if (v && !estado.chaveConfigurada) requestAnimationFrame(() => (estado.tipoChave ? refChave.current : refTipo.current)?.focus());
  };

  const campoDaChavePix = (
    <Campo ref={refChave} rotulo={estado.chaveConfigurada ? 'Nova chave Pix' : 'Chave Pix'} valor={estado.chave}
      aoMudar={(t) => mudar({ chave: mascaraDaChavePix(estado.tipoChave, t) }, 'chave')} erro={erros.chave ?? null}
      ajuda={ajudaDaChave} editable={!!estado.tipoChave} maxLength={LIMITES_DO_PIX.chave}
      // Chave do tipo E-mail é onde o navegador poria o e-mail do login: o campo pede para não preencher, com nome neutro.
      {...semPreencher('chave-pix')}
      keyboardType={doTipo?.teclado} inputMode={doTipo?.modo} autoCapitalize={estado.tipoChave === 'CNPJ' ? 'characters' : 'none'} />
  );

  return (
    <Cartao titulo={TITULO} descricao={DESCRICAO} style={style} preencher={preencher}
      rodape={<LigadasAgora ligadas={ligadas} aoEscolher={irParaALinha} />}>
      <GrupoDeOpcoes preencher={preencher}>
        {comOvertrainingPay ? (
          <LinhaDeOpcao
            alvo="forma-overtrainingPay"
            titulo="Overtraining Pay"
            descricao={overtrainingPayAtivo
              ? 'Principal · No aplicativo. O aluno paga com Pix na hora, pelo QR Code, no aplicativo, ou com cartão na página de pagamento, com baixa automática.'
              : `Principal · No aplicativo. Conclua a homologação e a cobrança de teste, ${homologacaoAoLado ? 'ao lado' : 'logo abaixo'}, para habilitar esta opção.`}
            interruptor={{
              valor: estado.overtrainingPay,
              desabilitado: !overtrainingPayAtivo,
              aoMudar: (v) => mudar({ overtrainingPay: v }),
            }}
          >
            {!overtrainingPayAtivo ? (
              <Selo
                texto={seloDaHomologacao(overtrainingPaySituacao).texto}
                tipo={seloDaHomologacao(overtrainingPaySituacao).tipo}
              />
            ) : null}
          </LinhaDeOpcao>
        ) : null}
        {comInfinitePay ? (
          <LinhaDeOpcao alvo="forma-infinitePay" titulo="InfinitePay" descricao={ajudaDaInfinitePay} interruptor={{ valor: estado.infinitePay, aoMudar: ligarInfinitePay }}>
            {faltaNaInfinite ? <Selo texto={faltaNaInfinite} tipo="atencao" ponto /> : null}
          </LinhaDeOpcao>
        ) : null}
        <LinhaDeOpcao alvo="forma-linkProprio" titulo="Link de pagamento próprio" descricao={textoDoLinkProprio}
          interruptor={{ valor: estado.linkProprio, aoMudar: (v) => mudar({ linkProprio: v }) }} />
        <LinhaDeOpcao alvo="forma-pix" titulo="Pix copia e cola" descricao={TEXTO_PIX} interruptor={{ valor: estado.pix, aoMudar: ligarPix }}>
          {/* Ligado sem chave gravada: o aluno não vê o Pix até os dados abaixo serem salvos (o Pix só vale ligado e configurado). */}
          {faltaPix ? <Selo texto={faltaPix} tipo="atencao" ponto /> : null}
          {estado.pix ? (
            <ConfiguracaoDaForma>
              <View style={estilos.secao}>
                <Texto variante="secao">Dados do Pix</Texto>
                <Alerta tom="atencao" texto={AVISO_DA_CHAVE} />
                <Escolha ref={refTipo} rotulo="Tipo da chave" compacta distribuida valor={estado.tipoChave} erro={erros.tipoChave ?? null}
                  opcoes={TIPOS_DE_CHAVE_PIX.map((o) => ({ valor: o.valor, rotulo: o.rotulo }))}
                  aoMudar={(t) => { mudar({ tipoChave: t, chave: '' }, 'tipoChave'); setErros((e) => ({ ...e, chave: undefined })); }} />
                {campoDaChave ? (
                  <View style={[estilos.chave, estilos.grupoDaChave]}>
                    {estado.chaveConfigurada ? campoDaChavePix : <CampoEmDestaque>{campoDaChavePix}</CampoEmDestaque>}
                    {estado.chaveConfigurada && estado.tipoChave === estado.tipoChaveGravado ? (
                      <LinhaDeAcoes>
                        {/* O campo some ao tocar: o foco vai ao "Trocar a chave", que volta no lugar dele (senão cairia no início da página). */}
                        <Botao rotulo="Manter a chave gravada" tipo="fantasma" style={estilos.fantasmaNaColuna}
                          aoTocar={() => { setTrocando(false); mudar({ chave: '' }, 'chave'); requestAnimationFrame(() => refTrocar.current?.focus()); }} />
                      </LinhaDeAcoes>
                    ) : null}
                  </View>
                ) : (
                  <View style={[estilos.chave, estilos.grupoDaChave]}>
                    <CampoLeitura rotulo="Chave Pix" valor={estado.chaveMascarada ?? 'Chave gravada'} />
                    <LinhaDeAcoes>
                      <Botao ref={refTrocar} rotulo="Trocar a chave" tipo="secundario" aoTocar={() => { setTrocando(true); requestAnimationFrame(() => refChave.current?.focus()); }} />
                    </LinhaDeAcoes>
                  </View>
                )}
                <CamposEmLinha minimo={220}>
                  <Campo ref={refNome} rotulo="Nome do recebedor" valor={estado.nomeRecebedor} aoMudar={(t) => mudar({ nomeRecebedor: t }, 'nomeRecebedor')}
                    erro={erros.nomeRecebedor ?? null} maxLength={LIMITES_DO_PIX.nomeRecebedor} autoComplete="off"
                    ajuda={`Aparece para o aluno no app do banco. ${contadorDoPix(estado.nomeRecebedor, LIMITES_DO_PIX.nomeRecebedor)}.`} />
                  <Campo ref={refCidade} rotulo="Cidade" valor={estado.cidade} aoMudar={(t) => mudar({ cidade: t }, 'cidade')}
                    erro={erros.cidade ?? null} maxLength={LIMITES_DO_PIX.cidade} autoComplete="off"
                    ajuda={`A cidade da sua conta. ${contadorDoPix(estado.cidade, LIMITES_DO_PIX.cidade)}.`} />
                </CamposEmLinha>
                {botaoApagarPix}
              </View>
            </ConfiguracaoDaForma>
          ) : estado.chaveConfigurada ? (
            <View style={estilos.chave}>
              <Texto variante="suave">O Pix está desligado. A chave e os dados gravados continuam guardados para quando você ligar de novo.</Texto>
              {botaoApagarPix}
            </View>
          ) : null}
        </LinhaDeOpcao>
        {/* Sempre ligado: não é um interruptor apagado (que pareceria quebrado), é um selo na mesma coluna dos interruptores. */}
        <LinhaDeOpcao alvo="forma-manual" titulo="Manual" descricao={TEXTO_MANUAL} controle={<Selo texto="Sempre ligado" tipo="neutro" />} />
      </GrupoDeOpcoes>
      {mensagem ? <MensagemErro texto={mensagem} erro={erroGeral ?? undefined} /> : null}
      <PainelConfirmacao visivel={confirmandoApagar} titulo="Apagar os dados do Pix?" mensagem={MENSAGEM_APAGAR_PIX}
        rotuloConfirmar="Apagar dados do Pix" rotuloCancelar="Voltar" perigo carregando={apagando}
        aoConfirmar={apagarPix} aoCancelar={() => setConfirmandoApagar(false)}>
        {/* Apagar grava na hora e o formulário nasce de novo com a resposta: o que não foi salvo some junto. */}
        {mudou ? <Texto variante="suave">As alterações ainda não salvas das formas de recebimento também serão descartadas.</Texto> : null}
        {erroDoApagar ? <MensagemErro texto={erroDoApagar} /> : null}
      </PainelConfirmacao>
    </Cartao>
  );
}

/**
 * Rodapé do cartão das formas (11/12): o resumo ao vivo do que o aluno vê, um selo por forma ligada (o âmbar diz o que falta),
 * encostado na base do cartão esticado. Cada selo é um botão que leva à linha da forma.
 */
function LigadasAgora({ ligadas, aoEscolher }: { ligadas: readonly Ligada[]; aoEscolher: (forma: Forma) => void }) {
  const { cores, bordas } = useTema();
  return (
    <View style={[estilos.resumo, { borderTopColor: cores.divisor, borderTopWidth: bordas.item }]}>
      <Texto variante="rotulo" cor={cores.texto} nativeID="ligadas-agora">Ligadas agora:</Texto>
      <View role="list" aria-labelledby="ligadas-agora" style={estilos.selos}>
        {ligadas.map((l) => (
          <View key={l.forma} role="listitem">
            <Pressable accessibilityRole="button" accessibilityLabel={l.texto}
              onPress={() => aoEscolher(l.forma)} style={({ pressed }) => [estilos.seloDoResumo, { opacity: pressed ? 0.7 : 1 }]}>
              <Selo texto={l.texto} tipo={l.tipo} pilula />
            </Pressable>
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Teto de formulário (30/11): numa coluna só (1366), os campos do Pix não esticam até ~1040 px.
  secao: { gap: espaco(1.5), width: '100%', maxWidth: LARGURA_FORMULARIO },
  // Valor e botão da chave são um grupo (8); até o grupo seguinte, o `secao` (12) mais a margem: o dobro (30/11, estava colado).
  chave: { gap: espaco(1) },
  grupoDaChave: { marginBottom: espaco(0.5) },
  // O fantasma não tem contorno: sem o recuo do preenchimento, o texto dele começa na mesma borda dos rótulos dos campos.
  fantasmaNaColuna: { marginLeft: -espaco(2) },
  resumo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), paddingTop: espaco(1) },
  // `flexShrink`: sem ele (padrão 0 na web) a fila não cabe na linha e os selos vazam do cartão em vez de quebrar (390 px).
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5), flexShrink: 1, minWidth: 0 },
  // O selo tem 22 px; o alvo do toque, 44 (o mesmo `ALVO_TOQUE` dos botões).
  seloDoResumo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
});
