import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, useWindowDimensions, View, StyleSheet, type TextInput } from 'react-native';

import type { ContaFinanceira, ContaRequest, ModalidadeDaConta, TipoDeConta } from '../../api/financeiroTipos';
import { alterarConta, buscarFormasDeRecebimento, criarConta } from '../../api/rotas';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { DATA_DA_LISTA_DE_BANCOS } from '../../dominio/bancos';
import {
  ajudaDoSaldoInicial, bancoEDados, buscarBancos, errosDosDados, LIMITES_DOS_DADOS, nomeAoTrocarBanco, OPCOES_DE_BANCO, ROTULO_DA_MODALIDADE, temDadosGuardados, type FormularioDosDados,
} from '../../dominio/contaBancaria';
import { hojeEmBrasilia, LIMITES } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { errosDaConta, pedidoDoEnvio, ROTULO_DO_TIPO_DE_CONTA, saldoInicial, type Pedido } from '../../dominio/movimentacoes';
import { novoUid } from '../../dominio/uid';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo } from '../../ui/Campo';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ComRotulo } from './CampoDaConta';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';
import { LinkNaFrase } from './LinkNaFrase';
import { SeloDoBanco } from './SeloDoBanco';

const TIPOS = (Object.keys(ROTULO_DO_TIPO_DE_CONTA) as TipoDeConta[]).map((valor) => ({ valor, rotulo: ROTULO_DO_TIPO_DE_CONTA[valor] }));
const MODALIDADES: { valor: ModalidadeDaConta | ''; rotulo: string }[] = [
  { valor: '', rotulo: 'Não informar' }, ...(Object.keys(ROTULO_DA_MODALIDADE) as ModalidadeDaConta[]).map((valor) => ({ valor, rotulo: ROTULO_DA_MODALIDADE[valor] })),
];
const NA_TELA = ['nome', 'saldoInicialCentavos', 'dataInicial', 'bancoCodigo', 'dados.titular', 'dados.agencia', 'dados.numero'] as const;

/**
 * Nova conta e edição. O Tipo vem primeiro e decide o resto: "Em mãos" é só nome, saldo e data; as outras têm o banco e, recolhidos,
 * os dados para copiar. Na edição a folha só sabe o que há guardado (a API não manda os dados na lista): em branco mantém. O mesmo
 * conteúdo reenviado leva o mesmo `pedidoId`, então repetir depois de uma queda não cria outra conta.
 */
export function FolhaDaConta({ conta, contas, aoMudar, aoFechar, comAtalho }: {
  conta: ContaFinanceira | null;
  /** As que já existem: a segunda do mesmo banco nasce como "Caixa 2". */
  contas?: readonly ContaFinanceira[];
  /** Algo mudou no servidor; com `salva`, a conta criada ou alterada. */
  aoMudar: (salva?: ContaFinanceira) => void;
  aoFechar: () => void;
  /** Só quando não há outra folha embaixo: sair para Recebimento descartaria o que se digitou nela. */
  comAtalho?: boolean;
}) {
  const { avisar } = useAviso();
  const [nome, setNome] = useState(conta?.nome ?? '');
  const [tipo, setTipo] = useState<TipoDeConta>(conta?.tipo ?? 'BANCO');
  const [banco, setBanco] = useState(conta?.bancoCodigo ?? '');
  const [dados, setDados] = useState<FormularioDosDados>({ titular: '', agencia: '', numero: '', modalidade: conta?.dados.modalidade ?? '' });
  const [remover, setRemover] = useState(false);
  const [vendoDados, setVendoDados] = useState(false);
  const [saldo, setSaldo] = useState(conta?.saldoInicialCentavos ? centavosParaCampo(conta.saldoInicialCentavos) : '');
  const [negativo, setNegativo] = useState((conta?.saldoInicialCentavos ?? 0) < 0);
  const hoje = useHojeEmBrasilia();
  const [data, setData] = useState(dataParaTela(conta?.dataInicial ?? hojeEmBrasilia()));
  const [mexeu, setMexeu] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const ocupado = useRef(false);
  const pedido = useRef<Pedido | null>(null);
  const refBanco = useRef<{ focus: () => void }>(null);
  const refNome = useRef<TextInput>(null);
  const refSaldo = useRef<TextInput>(null);
  const refData = useRef<TextInput>(null);
  const refTitular = useRef<TextInput>(null);
  const refAgencia = useRef<TextInput>(null);
  const refNumero = useRef<TextInput>(null);
  const refs = [['bancoCodigo', refBanco], ['nome', refNome], ['saldoInicialCentavos', refSaldo], ['dataInicial', refData], ['dados.titular', refTitular], ['dados.agencia', refAgencia], ['dados.numero', refNumero]] as const;
  // Aberta por cima de outra folha, a trava de foco do `Modal` de baixo tira o foco do primeiro campo e o deixa no X: volta depois que ela solta.
  const { width } = useWindowDimensions();
  const [noPc] = useState(Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL);
  useEffect(() => {
    if (!noPc) return;
    const espera = setTimeout(() => (refBanco.current ?? refNome.current)?.focus(), 0);
    return () => clearTimeout(espera);
  }, [noPc]);

  const comBanco = tipo !== 'DINHEIRO';
  const outras = (contas ?? []).filter((c) => c.id !== conta?.id);
  const guardado = !remover && conta ? conta.dados : null;
  const formulario = { nome, saldo, negativo, dataInicial: dataDaTela(data) ?? null };
  const locais: Record<string, string> = { ...errosDaConta(formulario, hoje), ...(comBanco ? errosDosDados(dados) : null) };
  const daApi = erro ? separarErros(erro, NA_TELA) : { campos: {} as Record<string, string>, geral: null };
  const erros: Record<string, string | undefined> = { ...(tentou ? locais : null), ...daApi.campos };
  const comErroNosDados = Object.keys(erros).some((c) => c.startsWith('dados.'));
  // "Alterar em Recebimento" sai pelo mesmo caminho do X (pergunta antes, se há algo digitado) e só então troca de aba.
  const irAoRecebimento = useRef(false);
  const { fechar, aviso } = useFecharComAviso(true, mexeu, () => {
    aoFechar();
    if (irAoRecebimento.current) depoisDeFecharAsFolhas(() => router.push({ pathname: '/treinador/financeiro', params: { aba: 'recebimento' } }));
  });
  const sair = (paraRecebimento: boolean) => { irAoRecebimento.current = paraRecebimento; fechar(); };

  const irAoErro = (campos: Record<string, string>) => {
    focarPrimeiroComErro(campos, refs);
    // O foco rola só até a caixa, e a mensagem embaixo dela ficava atrás do rodapé.
    if (Platform.OS === 'web' && Object.keys(campos).length > 0) setTimeout(() => document.activeElement?.scrollIntoView({ block: 'center' }), 0);
  };
  // Num efeito: com a seção recolhida, o campo recusado pela API só existe depois que o erro a abre.
  const irAoErroDaApi = useEffectEvent(() => irAoErro(daApi.campos));
  useEffect(() => { if (erro) irAoErroDaApi(); }, [erro]);
  const salvar = () => {
    setTentou(true);
    if (Object.keys(locais).length > 0) return irAoErro(locais);
    if (!formulario.dataInicial || ocupado.current) return;
    const corpo: ContaRequest = {
      nome: nome.trim(), tipo, saldoInicialCentavos: saldoInicial(formulario), dataInicial: formulario.dataInicial, ...bancoEDados({ tipo, banco, dados, remover }, conta),
      ...(conta ? { versao: conta.versao } : null),
    };
    ocupado.current = true;
    setEnviando(true);
    setErro(null);
    if (!conta) pedido.current = pedidoDoEnvio(pedido.current, corpo, novoUid);
    (conta ? alterarConta(conta.id, corpo) : criarConta({ ...corpo, pedidoId: pedido.current?.id })).then(
      (salva) => { avisar(conta ? 'Conta salva.' : 'Conta criada.', 'sucesso'); aoMudar(salva); aoFechar(); },
      (e: unknown) => {
        ocupado.current = false;
        setEnviando(false);
        // Sem resposta, a conta pode ter sido criada: a lista por trás mostra a verdade, e repetir não duplica.
        if (erroDeConexao(e)) aoMudar();
        const jaCriada = codigoApi(e) === 'PEDIDO_JA_USADO';
        if (jaCriada || ehConflito(e)) {
          avisar(jaCriada ? 'Esta conta já tinha sido criada. Confira na lista.' : avisoDeConflito('A conta foi alterada'), 'neutro');
          aoMudar();
          aoFechar();
          return;
        }
        setErro(e);
      },
    );
  };
  const ao = <T,>(definir: (v: T) => void) => (v: T) => { definir(v); setMexeu(true); setErro(null); };
  // O nome que veio do banco não serve para o dinheiro em mãos: sai com o banco e volta com ele.
  const trocarTipo = (novo: TipoDeConta) => {
    if (!conta) setNome(nomeAoTrocarBanco(nome, comBanco ? banco : '', novo === 'DINHEIRO' ? '' : banco, outras));
    setTentou(false);
    setTipo(novo);
  };
  const aoDado = (campo: 'titular' | 'agencia' | 'numero') => ao((v: string) => setDados((d) => ({ ...d, [campo]: v })));
  const ajudaDe = (ha: boolean | undefined, qual = 'Já guardado') => (ha ? `${qual}. Em branco, fica como está.` : undefined);
  // Trocar só o banco deixaria a agência e o número do banco anterior.
  const trocouSoOBanco = !!guardado && banco !== (conta?.bancoCodigo ?? '') && ((guardado.temAgencia && !dados.agencia.trim()) || (!!guardado.finalDaConta && !dados.numero.trim()));

  return (
    <Folha visivel titulo={conta ? 'Editar conta' : 'Nova conta'} aoFechar={() => sair(false)}
      faixa={<Escolha rotulo="Tipo" opcoes={TIPOS} valor={tipo} aoMudar={ao(trocarTipo)} segmentosIguais />}
      statusDoRodape={daApi.geral ? (
        <MensagemErro erro={erro} texto={codigoApi(erro) === 'PAGAMENTOS_CIFRA_INDISPONIVEL'
          ? 'Não foi possível guardar titular, agência e número agora. Tente de novo mais tarde ou salve sem eles.' : daApi.geral} />
      ) : null}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={() => sair(false)} desabilitado={enviando} />
          <Botao rotulo={conta ? 'Salvar conta' : 'Criar conta'} aoTocar={salvar} carregando={enviando} />
        </>
      )}>
      {comBanco ? (
        <ComRotulo rotulo="Banco (opcional)">
          <EscolhaSuspensa ref={refBanco} rotulo="Banco" titulo="Banco" rotuloFora valor={banco} semEscolha="Escolher" erro={erros.bancoCodigo}
            opcoes={OPCOES_DE_BANCO} filtrar={(texto) => buscarBancos(texto, banco)} rotuloDaBusca="Buscar por nome ou código" iconeDaOpcao={(o) => <SeloDoBanco pequeno codigo={o.valor} tipo={tipo} />}
            aoMudar={ao((novo: string) => { setNome(nomeAoTrocarBanco(nome, banco, novo, outras)); setBanco(novo); })} />
          <Texto variante="pequeno">{`Lista do Banco Central do Brasil, de ${dataParaTela(DATA_DA_LISTA_DE_BANCOS)}.`}</Texto>
        </ComRotulo>
      ) : temDadosGuardados(conta) || conta?.bancoCodigo ? (
        <Alerta tom="atencao" texto="Ao salvar como “Em mãos”, o banco e os dados guardados desta conta são apagados." />
      ) : null}
      {comBanco && trocouSoOBanco ? <Alerta tom="atencao" texto="A agência e o número guardados são do banco anterior. Escreva os novos ou apague os guardados em “Dados para receber”." /> : null}
      <Campo ref={refNome} rotulo="Nome" valor={nome} aoMudar={ao(setNome)} maxLength={LIMITES.categoria} erro={erros.nome} ajuda="Como você reconhece esta conta no app." />
      <CamposEmLinha minimo={210}>
        <CampoMoeda ref={refSaldo} mascara rotulo="Saldo inicial" texto={saldo} aoMudar={ao(setSaldo)} erro={erros.saldoInicialCentavos} ajuda={ajudaDoSaldoInicial(formulario.dataInicial, hoje)} />
        <CampoData ref={refData} rotulo="Contar a partir de" valor={data} aoMudar={ao(setData)} erro={erros.dataInicial} />
      </CamposEmLinha>
      {negativo || centavosDaTela(saldo) !== null ? <CaixaSelecao semMoldura rotulo="A conta estava no vermelho" marcado={negativo} aoMudar={ao(setNegativo)} /> : null}
      {comBanco ? (
        <SecaoRecolhivel titulo="Dados para receber (opcional)" aberta={vendoDados || comErroNosDados} aoMudar={setVendoDados}>
          <View style={estilos.dados}>
            <Texto variante="suave">Para copiar e mandar a quem vai pagar. Nunca pedimos senha.</Texto>
            <ChavePixDaConsultoria aoIr={comAtalho ? () => sair(true) : undefined} />
            <Campo ref={refTitular} rotulo="Titular" valor={dados.titular} aoMudar={aoDado('titular')} maxLength={LIMITES_DOS_DADOS.titular} autoComplete="off" autoCapitalize="words"
              erro={erros['dados.titular']} ajuda={ajudaDe(guardado?.temTitular)} />
            <CamposEmLinha minimo={210}>
              <Campo ref={refAgencia} numerico rotulo="Agência" valor={dados.agencia} aoMudar={aoDado('agencia')} maxLength={LIMITES_DOS_DADOS.agencia} autoComplete="off" autoCapitalize="characters"
                autoCorrect={false} erro={erros['dados.agencia']} ajuda={ajudaDe(guardado?.temAgencia, 'Já guardada')} />
              <Campo ref={refNumero} numerico rotulo="Número da conta" valor={dados.numero} aoMudar={aoDado('numero')} maxLength={LIMITES_DOS_DADOS.numero} autoComplete="off" autoCapitalize="characters"
                autoCorrect={false} erro={erros['dados.numero']} ajuda={ajudaDe(!!guardado?.finalDaConta, `Já guardado, final ${guardado?.finalDaConta}`)} />
            </CamposEmLinha>
            <Escolha rotulo="Tipo de conta" opcoes={MODALIDADES} valor={dados.modalidade} aoMudar={ao((modalidade: ModalidadeDaConta | '') => setDados((d) => ({ ...d, modalidade })))} />
            {temDadosGuardados(conta) ? (
              <CaixaSelecao semMoldura rotulo="Apagar os dados guardados" marcado={remover}
                aoMudar={ao((v: boolean) => { setRemover(v); setDados((d) => ({ ...d, modalidade: v ? '' : conta?.dados.modalidade ?? '' })); })} />
            ) : null}
          </View>
        </SecaoRecolhivel>
      ) : null}
      {aviso}
    </Folha>
  );
}

/** A chave Pix é uma só por consultoria: aqui só se vê, mascarada como a API manda. Sem resposta, fica dito onde ela mora. */
function ChavePixDaConsultoria({ aoIr }: { aoIr?: () => void }) {
  const { dados } = useCarregar('chave-pix-na-conta', () => buscarFormasDeRecebimento());
  if (!dados) return <Texto variante="pequeno">A chave Pix fica em Recebimento.</Texto>;
  const chave = dados.pixConfig?.chaveMascarada;
  return (
    <Texto variante="pequeno">
      {chave ? `Chave Pix: ${chave}` : 'Nenhuma chave Pix cadastrada'}
      {aoIr ? <>{'. '}<LinkNaFrase texto={'Alterar em\u00a0Recebimento'} rotulo="Alterar em Recebimento" href="/treinador/financeiro?aba=recebimento" aoAbrir={aoIr} /></> : ', em Recebimento.'}
    </Texto>
  );
}

const estilos = StyleSheet.create({ dados: { gap: espaco(1.5) } });
