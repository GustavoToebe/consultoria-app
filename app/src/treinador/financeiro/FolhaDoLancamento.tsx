import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { type TextInput, useWindowDimensions, View } from 'react-native';

import { corpoDosArquivos } from '../../api/exames';
import type { Categoria, Contas, EscopoDoLancamento, FormaDoLancamento, LancamentoResponse, Repeticao, SituacaoDeLancamento, TipoDeLancamento } from '../../api/financeiroTipos';
import { alterarLancamento, anexarComprovante, criarLancamento, desfazerPagamentoDoLancamento, excluirLancamento, removerComprovante } from '../../api/rotas';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { LIMITES } from '../../dominio/financeiro';
import { centavosDaTela, centavosParaCampo, dataDaTela, dataParaTela } from '../../dominio/formatos';
import {
  categoriaNova, categoriasDoTipo, corpoDoLancamento, criadosComAtraso, dataAoTrocarSituacao, errosDoLancamento, FORMAS_DO_LANCAMENTO, mexeNasProximas, PARA_QUEM_MAXIMO,
  PARCELAS_MAXIMO, PARCELAS_MINIMO, pedidoDoEnvio, podeDesfazerPagamento, podeFicarAPagar, repeticaoParaTela, situacaoParaTela, type FormularioDoLancamento, type Pedido,
} from '../../dominio/movimentacoes';
import { novoUid } from '../../dominio/uid';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { erroDeConexao, focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { CampoDaConta, ComRotulo, SO_QUEM_ALTERA, useContaNova } from './CampoDaConta';
import { CampoDoComprovante, type MudancaDoComprovante, VerComprovante } from './CampoDoComprovante';
import { avisoDeConflito, CampoMoeda, ehConflito } from './comum';
import { LinkNaFrase } from './LinkNaFrase';
import { useTransferencia } from './FolhaDaTransferencia';
import { rotuloDoTipo, useCoresDoTipo, valorComSinal } from './TipoDoLancamento';

type TipoDaFolha = TipoDeLancamento | 'TRANSFERENCIA';

const TIPOS: { valor: TipoDaFolha; rotulo: string }[] = [
  { valor: 'SAIDA', rotulo: 'Saída' },
  { valor: 'ENTRADA', rotulo: 'Entrada' },
  { valor: 'TRANSFERENCIA', rotulo: 'Transferência' },
];
const REPETICOES: { valor: Repeticao | null; rotulo: string }[] = [
  { valor: null, rotulo: 'Não repete' },
  { valor: 'MENSAL', rotulo: 'Todo mês' },
  { valor: 'ANUAL', rotulo: 'Todo ano' },
  { valor: 'PARCELADO', rotulo: 'Parcelado' },
];
const ESCOPOS: { valor: EscopoDoLancamento; rotulo: string }[] = [
  { valor: 'SO_ESTA', rotulo: 'Só esta' },
  { valor: 'ESTA_E_PROXIMAS', rotulo: 'Esta e as próximas' },
];
const NA_TELA = ['data', 'descricao', 'valorCentavos', 'parcelas', 'categoriaId', 'contaId'] as const;

/** A situação dita como a pessoa fala, em cada tipo. */
const rotuloDaSituacao = (tipo: TipoDeLancamento, s: SituacaoDeLancamento) =>
  s === 'PAGO' ? (tipo === 'SAIDA' ? 'Já paguei' : 'Já recebi') : tipo === 'SAIDA' ? 'A pagar' : 'A receber';

interface Digitado extends Omit<FormularioDoLancamento, 'data' | 'valorCentavos' | 'parcelas'> { data: string; valor: string; parcelas: string }

const inicial = (l: LancamentoResponse | null, hoje: string): Digitado => ({
  tipo: l?.tipo ?? 'SAIDA', situacao: l?.situacao ?? 'PAGO', data: dataParaTela(l?.data ?? hoje), descricao: l?.descricao ?? '',
  valor: centavosParaCampo(l?.valorCentavos), categoriaId: l?.categoriaId ?? null, categoria: l?.categoria ?? null, contaId: l?.contaId ?? null,
  repeticao: null, parcelas: '', paraQuem: l?.paraQuem ?? '', forma: l?.forma ?? null, observacao: l?.observacao ?? '',
});

/** O que é de um tipo só: guardado ao trocar e devolvido ao voltar para ele. */
type DoTipo = Pick<Digitado, 'categoriaId' | 'categoria'> & Partial<Pick<Digitado, 'situacao' | 'data'>>;
const NADA_GUARDADO: DoTipo = { categoriaId: null, categoria: null };

interface Props {
  lancamento: LancamentoResponse | null;
  podeAlterar: boolean;
  contas: Contas | undefined;
  categorias: readonly Categoria[];
  aoFechar: () => void;
  aoMudar: () => void;
}

/**
 * Novo lançamento (saída, entrada ou transferência) e a edição de um que já existe. Só o essencial fica à vista; para quem, forma,
 * observação e comprovante moram em "Mais detalhes". O Tipo fica na faixa fixa da folha, então o foco abre em Descrição. Num item
 * que se repete, mexer no que as próximas também têm (ou excluir) pergunta "Só esta" ou "Esta e as próximas". O mesmo conteúdo reenviado
 * leva o mesmo `pedidoId`, então repetir não duplica.
 */
export function FolhaDoLancamento(props: Props) {
  return props.podeAlterar || !props.lancamento ? <Formulario {...props} /> : <Leitura {...props} lancamento={props.lancamento} />;
}

function Formulario({ lancamento, podeAlterar, contas, categorias, aoFechar, aoMudar }: Props) {
  const { avisar } = useAviso();
  const corDoTipo = useCoresDoTipo().marca;
  // O que está gravado: muda quando o lançamento é salvo e só o comprovante falha (a versão nova vale no próximo envio).
  const [gravado, setGravado] = useState(lancamento);
  const [transferindo, setTransferindo] = useState(false);
  const [doOutroTipo, setDoOutroTipo] = useState(NADA_GUARDADO);
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const hoje = useHojeEmBrasilia();
  const [f, setF] = useState(() => inicial(lancamento, hoje));
  const [comprovante, setComprovante] = useState<MudancaDoComprovante>(null);
  const [detalhes, setDetalhes] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState<'salvar' | 'incluir' | 'excluir' | 'desfazer' | null>(null);
  const [erro, setErro] = useState<unknown>(null);
  const [erroDoComprovante, setErroDoComprovante] = useState<string | null>(null);
  const [perguntando, setPerguntando] = useState<'salvar' | 'excluir' | null>(null);
  const [escopo, setEscopo] = useState<EscopoDoLancamento>('SO_ESTA');
  // Repetição com início antigo: o aviso de quantos vão nascer e qual dos dois botões o abriu.
  const [atraso, setAtraso] = useState<{ qual: 'salvar' | 'incluir'; total: number; atrasados: number } | null>(null);
  // Fica no rodapé da folha até a pessoa começar o próximo; o aviso de rodapé sumiria em 4 segundos.
  const [registrado, setRegistrado] = useState<string | null>(null);
  const pedido = useRef<Pedido | null>(null);
  const ocupado = useRef(false);
  const refDescricao = useRef<TextInput>(null);
  const refValor = useRef<TextInput>(null);
  const refCategoria = useRef<{ focus: () => void }>(null);
  const refConta = useRef<{ focus: () => void }>(null);
  const refParcelas = useRef<TextInput>(null);
  const refData = useRef<TextInput>(null);
  const escolhido = useRef<MudancaDoComprovante>(null);
  useEffect(() => { escolhido.current = comprovante; }, [comprovante]);
  useEffect(() => () => { if (escolhido.current && escolhido.current !== 'REMOVER') void escolhido.current.descartar(); }, []);

  // Num lançamento novo, só o que foi digitado conta como alteração: tipo, data, categoria e conta se refazem num toque.
  const alterado = !!comprovante || (gravado ? JSON.stringify(f) !== JSON.stringify(inicial(gravado, hoje)) : [f.descricao, f.valor, f.paraQuem, f.observacao].some((t) => t.trim() !== ''));
  // "Use Cobranças" fecha a folha pelo mesmo caminho do X (pergunta antes, se há algo digitado) e só então troca de aba.
  const irACobrancas = useRef(false);
  const { fechar, aviso: perguntaDeSaida } = useFecharComAviso(true, alterado, () => {
    aoFechar();
    if (irACobrancas.current) depoisDeFecharAsFolhas(() => router.push({ pathname: '/treinador/financeiro', params: { aba: 'cobrancas' } }));
  });
  const sair = (paraCobrancas: boolean) => { irACobrancas.current = paraCobrancas; fechar(); };

  const saida = f.tipo === 'SAIDA';
  const repete = gravado ? repeticaoParaTela(gravado) : null;
  const formulario: FormularioDoLancamento = {
    ...f, data: dataDaTela(f.data) ?? null, valorCentavos: centavosDaTela(f.valor), parcelas: f.parcelas ? Number(f.parcelas) : null, repeticao: gravado || !saida ? null : f.repeticao,
  };
  const locais = errosDoLancamento(formulario, hoje);
  const daApi = erro && !perguntando ? separarErros(erro, NA_TELA) : { campos: {} as Record<string, string>, geral: null };
  const erros: Record<string, string | undefined> = { ...(tentou ? locais : null), ...daApi.campos };

  const mudar = (parte: Partial<Digitado>) => { setF((a) => ({ ...a, ...parte })); setErro(null); setRegistrado(null); };
  const nova = useContaNova(contas?.contas, aoMudar);
  const cadastrar = podeAlterar && contas ? nova.cadastrar : undefined;
  const transferencia = useTransferencia({ contas: nova.contas, cadastrar, digitado: f, aoDigitar: mudar, original: null, aoMudar, aoFechar });
  const trocarSituacao = (situacao: SituacaoDeLancamento) => {
    const data = dataAoTrocarSituacao(situacao, dataDaTela(f.data) ?? null, hoje, gravado);
    mudar({ situacao, ...(data ? { data: dataParaTela(data) } : null) });
  };
  const trocarTipo = (tipo: TipoDaFolha) => {
    setTransferindo(tipo === 'TRANSFERENCIA');
    if (tipo === 'TRANSFERENCIA' || tipo === f.tipo) return;
    const aPagar = f.situacao === 'A_PAGAR';
    if (aPagar && !podeFicarAPagar(tipo, gravado)) trocarSituacao('PAGO');
    // A categoria é de um grupo só: a de despesa não serve para entrada. Fica guardada, com o vencimento, para a volta.
    // Se a volta traz um vencimento, a data de agora também fica guardada, para não virar o vencimento nem sumir.
    const { data, ...resto } = doOutroTipo;
    setDoOutroTipo({ categoriaId: f.categoriaId, categoria: f.categoria, ...(aPagar ? { situacao: f.situacao, data: f.data } : resto.situacao ? { data: f.data } : null) });
    mudar({ tipo, ...resto, ...(data && (resto.situacao || aPagar) ? { data } : null) });
  };
  const mudarComprovante = (m: MudancaDoComprovante) => {
    if (comprovante && comprovante !== 'REMOVER') void comprovante.descartar();
    setComprovante(m);
    setErroDoComprovante(null);
    setRegistrado(null);
  };

  const falhar = (e: unknown) => {
    ocupado.current = false;
    setEnviando(null);
    // Sem resposta, o pedido pode ter sido gravado: a lista por trás mostra a verdade, e repetir não duplica.
    if (erroDeConexao(e)) aoMudar();
    if (ehConflito(e)) {
      avisar(avisoDeConflito('O lançamento foi alterado'), 'neutro');
      aoMudar();
      aoFechar();
      return;
    }
    setPerguntando((p) => (p === 'excluir' ? p : null));
    setErro(e);
  };
  const terminar = (mensagem: string) => {
    ocupado.current = false;
    avisar(mensagem, 'sucesso');
    aoMudar();
    aoFechar();
  };

  const guardarComprovante = async (salvo: LancamentoResponse): Promise<void> => {
    if (comprovante === 'REMOVER') await removerComprovante(salvo.id);
    else if (comprovante) await anexarComprovante(salvo.id, await corpoDosArquivos([comprovante.arquivo]));
  };

  const enviar = (qual: 'salvar' | 'incluir', alcance: EscopoDoLancamento) => {
    const { data, valorCentavos } = formulario;
    if (!data || valorCentavos === null || ocupado.current) return;
    const corpo = corpoDoLancamento({ ...formulario, data, valorCentavos }, gravado);
    ocupado.current = true;
    setEnviando(qual);
    setErro(null);
    setErroDoComprovante(null);
    setRegistrado(null);
    if (!gravado) pedido.current = pedidoDoEnvio(pedido.current, corpo, novoUid);
    (gravado ? alterarLancamento(gravado.id, { ...corpo, ...(gravado.repeticao ? { escopo: alcance } : null) }) : criarLancamento({ ...corpo, pedidoId: pedido.current?.id }))
      .then((salvo) => guardarComprovante(salvo).then(() => {
        if (qual === 'salvar') return terminar(gravado ? 'Lançamento salvo.' : 'Lançamento registrado.');
        ocupado.current = false;
        pedido.current = null;
        setEnviando(null);
        mudarComprovante(null);
        setRegistrado(`Lançamento registrado: ${corpo.descricao}. Pode incluir o próximo.`);
        aoMudar();
        // Ficam tipo, situação, data, categoria e conta; o que é só deste sai.
        setF((a) => ({ ...a, descricao: '', valor: '', repeticao: null, parcelas: '', paraQuem: '', forma: null, observacao: '' }));
        setDoOutroTipo(NADA_GUARDADO);
        setDetalhes(false);
        setTentou(false);
        refDescricao.current?.focus();
      }, (e: unknown) => {
        // O lançamento já está gravado: daqui em diante é edição dele, e salvar de novo só repete o comprovante.
        ocupado.current = false;
        setEnviando(null);
        setPerguntando(null);
        setGravado(salvo);
        setDetalhes(true);
        aoMudar();
        setErroDoComprovante(`O lançamento foi salvo, mas o comprovante não. ${textoDoErro(e)}`);
      }), falhar);
  };

  const salvar = (qual: 'salvar' | 'incluir') => {
    setTentou(true);
    if (Object.keys(locais).length > 0) return focarPrimeiroComErro(locais as Record<string, string>, [['descricao', refDescricao], ['valorCentavos', refValor], ['data', refData], ['parcelas', refParcelas], ['categoriaId', refCategoria], ['contaId', refConta]]);
    const { data, valorCentavos } = formulario;
    if (gravado && data && valorCentavos !== null && mexeNasProximas(corpoDoLancamento({ ...formulario, data, valorCentavos }, gravado), gravado)) {
      setEscopo('SO_ESTA');
      setErro(null);
      setPerguntando('salvar');
      return;
    }
    const antigos = !gravado && data ? criadosComAtraso({ ...formulario, data }, hoje) : null;
    if (antigos) {
      setErro(null);
      setAtraso({ qual, ...antigos });
      return;
    }
    enviar(qual, 'SO_ESTA');
  };
  const confirmarAtraso = () => {
    if (!atraso) return;
    setAtraso(null);
    enviar(atraso.qual, 'SO_ESTA');
  };
  const excluir = () => {
    if (!gravado || ocupado.current) return;
    ocupado.current = true;
    setEnviando('excluir');
    setErro(null);
    const alcance = gravado.repeticao && gravado.situacao === 'A_PAGAR' ? escopo : undefined;
    excluirLancamento(gravado.id, gravado.versao, alcance).then(() => terminar(alcance === 'ESTA_E_PROXIMAS' ? 'Lançamentos excluídos.' : 'Lançamento excluído.'), falhar);
  };

  const desfazer = () => {
    if (!gravado || ocupado.current) return;
    ocupado.current = true;
    setEnviando('desfazer');
    setErro(null);
    desfazerPagamentoDoLancamento(gravado.id, gravado.versao).then(() => terminar('Pagamento desfeito. O lançamento voltou a ficar a pagar.'), falhar);
  };

  const doTipo = categoriasDoTipo(f.tipo, categorias, f.categoriaId);
  const doGrupo = categorias.filter((c) => (c.grupo === 'RECEITA') === !saida);
  const valorDaCategoria = f.categoriaId ? `id:${f.categoriaId}` : f.categoria ? `texto:${f.categoria}` : null;
  const opcoesDeCategoria = [
    { valor: null as string | null, rotulo: 'Sem categoria' },
    ...doTipo.map((c) => ({ valor: `id:${c.id}`, rotulo: c.nome, detalhe: c.arquivada ? 'Arquivada' : c.grupo === 'RETIRADA' ? 'Retirada do dono' : undefined })),
  ];
  // Texto de lançamento antigo, categoria recém-digitada ou lista que não carregou: a escolhida continua à vista.
  if (valorDaCategoria && !opcoesDeCategoria.some((o) => o.valor === valorDaCategoria)) opcoesDeCategoria.push({ valor: valorDaCategoria, rotulo: f.categoria ?? 'Categoria atual' });
  const escolherCategoria = (v: string | null) => {
    if (v?.startsWith('texto:')) return mudar({ categoriaId: null, categoria: v.slice(6) });
    const id = v ? v.slice(3) : null;
    mudar({ categoriaId: id, categoria: doTipo.find((c) => c.id === id)?.nome ?? null });
  };

  const parado = enviando !== null;
  const titulo = gravado ? 'Editar lançamento' : 'Novo lançamento';
  const jaPaga = gravado?.situacao === 'PAGO';

  return (
    <Folha visivel titulo={titulo} subtitulo={repete ?? undefined} aoFechar={() => sair(false)}
      faixa={repete ? undefined : (
        <Escolha<TipoDaFolha> rotulo="Tipo" opcoes={gravado ? TIPOS.slice(0, 2) : TIPOS} valor={transferindo ? 'TRANSFERENCIA' : f.tipo} aoMudar={trocarTipo} segmentosIguais />
      )}
      statusDoRodape={registrado && !transferindo ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{registrado}</Texto> : undefined}
      rodape={transferindo ? transferencia.rodape : (
        <>
          {gravado ? <Botao rotulo="Excluir" tipo="perigoTexto" aoTocar={() => { setErro(null); setEscopo('SO_ESTA'); setPerguntando('excluir'); }} desabilitado={parado} />
            : <Botao rotulo="Salvar e incluir outro" tipo="secundario" aoTocar={() => salvar('incluir')} desabilitado={parado} carregando={enviando === 'incluir'} />}
          <Botao rotulo="Salvar lançamento" aoTocar={() => salvar('salvar')} desabilitado={parado} carregando={enviando === 'salvar' && !perguntando} />
        </>
      )}>
      <View style={{ gap: espaco(1.5) }}>
        {transferindo ? transferencia.corpo : (
          <>
            <Campo ref={refDescricao} rotulo="Descrição" valor={f.descricao} aoMudar={(descricao) => mudar({ descricao })} maxLength={LIMITES.descricaoDoLancamento} erro={erros.descricao} />
            <CamposEmLinha minimo={210}>
              <CampoMoeda ref={refValor} mascara rotulo={formulario.repeticao === 'PARCELADO' ? 'Valor de cada parcela' : 'Valor'} texto={f.valor}
                aoMudar={(valor) => mudar({ valor })} corDoTexto={corDoTipo(f.tipo)} erro={erros.valorCentavos} />
              <ComRotulo rotulo="Categoria">
                <EscolhaSuspensa<string | null> ref={refCategoria} rotulo="Categoria" rotuloFora valor={valorDaCategoria} opcoes={opcoesDeCategoria} aoMudar={escolherCategoria}
                  erro={erros.categoriaId} rotuloDaBusca="Buscar ou criar categoria" textoVazio="Nenhuma categoria encontrada."
                  digitado={{ maxLength: LIMITES.categoria, opcao: (t) => { const nova = categoriaNova(t, doGrupo); return nova ? { valor: `texto:${nova}`, rotulo: `Criar “${nova}”` } : null; } }} />
              </ComRotulo>
            </CamposEmLinha>
            <CamposEmLinha minimo={210}>
              {podeFicarAPagar(f.tipo, gravado) ? (
                <Escolha<SituacaoDeLancamento> rotulo="Situação" valor={f.situacao} aoMudar={trocarSituacao} segmentosIguais
                  opcoes={(['PAGO', 'A_PAGAR'] as const).map((s) => ({ valor: s, rotulo: rotuloDaSituacao(f.tipo, s) }))} />
              ) : (
                <View style={{ gap: espaco(0.5) }}>
                  <Campo rotulo="Situação" valor={rotuloDaSituacao(f.tipo, 'PAGO')} aoMudar={() => undefined} editable={false} />
                  {gravado ? null : (
                    <Texto variante="pequeno">
                      {'Vai receber de um aluno depois? '}
                      <LinkNaFrase texto={'Use\u00a0Cobranças'} rotulo="Use Cobranças" href="/treinador/financeiro?aba=cobrancas" aoAbrir={() => sair(true)} />
                    </Texto>
                  )}
                </View>
              )}
              <CampoData ref={refData} rotulo={f.situacao === 'A_PAGAR' ? 'Vence em' : 'Data'} valor={f.data} aoMudar={(data) => mudar({ data })} erro={erros.data} />
            </CamposEmLinha>
            <CamposEmLinha minimo={210}>
              <CampoDaConta ref={refConta} rotulo="Conta" contas={nova.contas ?? []} valor={f.contaId} aoMudar={(contaId) => mudar({ contaId })} erro={erros.contaId}
                ajuda={podeAlterar ? undefined : SO_QUEM_ALTERA} aoCadastrar={cadastrar && (() => cadastrar(refConta, (contaId) => mudar({ contaId })))} />
              {saida && !gravado ? (
                <ComRotulo rotulo="Repetir">
                  <EscolhaSuspensa<Repeticao | null> rotulo="Repetir" rotuloFora semBusca valor={f.repeticao} opcoes={REPETICOES} aoMudar={(repeticao) => mudar({ repeticao })} />
                </ComRotulo>
              ) : celular ? null : <View />}
            </CamposEmLinha>
            {formulario.repeticao === 'PARCELADO' ? (
              <Campo ref={refParcelas} rotulo="Parcelas" valor={f.parcelas} aoMudar={(t) => mudar({ parcelas: t.replace(/\D/g, '') })} keyboardType="number-pad" inputMode="numeric" maxLength={2}
                numerico ajuda={`De ${PARCELAS_MINIMO} a ${PARCELAS_MAXIMO}, uma por mês. O valor acima é o de cada uma.`} erro={erros.parcelas} />
            ) : null}
            {gravado && podeDesfazerPagamento(gravado) && !alterado ? (
              <View style={{ alignItems: 'flex-start' }}>
                <Botao rotulo="Desfazer pagamento" tipo="secundario" aoTocar={desfazer} desabilitado={parado} carregando={enviando === 'desfazer'} />
              </View>
            ) : null}
            <SecaoRecolhivel titulo="Mais detalhes" resumo="Para quem, forma, observação e comprovante" aberta={detalhes} aoMudar={setDetalhes} seta="na-borda">
              <View style={{ gap: espaco(1.5) }}>
                <CamposEmLinha minimo={210}>
                  <Campo rotulo={saida ? 'Para quem (opcional)' : 'De quem (opcional)'} valor={f.paraQuem} aoMudar={(paraQuem) => mudar({ paraQuem })} maxLength={PARA_QUEM_MAXIMO} />
                  <ComRotulo rotulo="Forma (opcional)">
                    <EscolhaSuspensa<FormaDoLancamento | null> rotulo="Forma (opcional)" rotuloFora semBusca valor={f.forma} aoMudar={(forma) => mudar({ forma })}
                      opcoes={[{ valor: null, rotulo: 'Não informada' }, ...FORMAS_DO_LANCAMENTO]} />
                  </ComRotulo>
                </CamposEmLinha>
                <Campo rotulo="Observação (opcional)" valor={f.observacao} aoMudar={(observacao) => mudar({ observacao })} linhas={2} maxLength={LIMITES.observacao} ajuda="Só a equipe vê." />
                {contas?.comprovanteDisponivel ? (
                  <CampoDoComprovante lancamentoId={gravado?.id ?? null} tem={!!gravado?.temComprovante} mudanca={comprovante} aoMudar={mudarComprovante} desabilitado={parado} />
                ) : null}
              </View>
            </SecaoRecolhivel>
            {erroDoComprovante ? <MensagemErro texto={erroDoComprovante} /> : null}
            {daApi.geral ? <MensagemErro texto={daApi.geral} erro={erro} /> : null}
          </>
        )}
      </View>
      {perguntaDeSaida}
      {nova.folha}
      <PainelConfirmacao visivel={perguntando === 'salvar'} titulo="Salvar em quais?"
        mensagem={jaPaga ? 'Este já foi pago: em “Esta e as próximas” ele fica como está e só mudam as que faltam pagar.' : 'O que já foi pago não muda.'}
        rotuloConfirmar="Salvar" rotuloCancelar="Voltar" carregando={enviando === 'salvar'} aoConfirmar={() => enviar('salvar', escopo)} aoCancelar={() => setPerguntando(null)}>
        <Escolha rotulo="Vale para" opcoes={ESCOPOS} valor={escopo} aoMudar={setEscopo} />
      </PainelConfirmacao>
      <PainelConfirmacao visivel={atraso !== null} titulo="Criar lançamentos atrasados?"
        mensagem={atraso ? `A data é antiga: serão criados ${atraso.total} lançamentos, ${atraso.atrasados} ${atraso.atrasados === 1 ? 'deles já atrasado' : 'deles já atrasados'}.` : undefined}
        rotuloConfirmar="Criar lançamentos" rotuloCancelar="Voltar" aoConfirmar={confirmarAtraso} aoCancelar={() => setAtraso(null)} />
      <PainelConfirmacao visivel={perguntando === 'excluir'} titulo="Excluir este lançamento?"
        mensagem={repete && jaPaga ? 'Só este sai. Para encerrar a repetição, exclua a partir da próxima a pagar: abra-a em Movimentações › A pagar, toque em Excluir e escolha “Esta e as próximas”. Esta ação não pode ser desfeita.'
          : repete ? 'O que já foi pago fica. Esta ação não pode ser desfeita.' : 'O lançamento sai do resultado do mês e do saldo da conta. Esta ação não pode ser desfeita.'}
        rotuloConfirmar="Excluir lançamento" rotuloCancelar="Voltar" perigo carregando={enviando === 'excluir'} aoConfirmar={excluir} aoCancelar={() => { setPerguntando(null); setErro(null); }}>
        {repete && !jaPaga ? <Escolha rotulo="Excluir" opcoes={ESCOPOS} valor={escopo} aoMudar={setEscopo} /> : null}
        {erro && perguntando === 'excluir' ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}

/** Quem só lê o Financeiro: os mesmos dados, sem ação nenhuma além de ver o comprovante. */
function Leitura({ lancamento: l, contas, aoFechar }: Props & { lancamento: LancamentoResponse }) {
  const hoje = useHojeEmBrasilia();
  const conta = contas?.contas.find((c) => c.id === l.contaId)?.nome;
  return (
    <Folha visivel titulo="Lançamento" subtitulo={repeticaoParaTela(l) ?? undefined} aoFechar={aoFechar}>
      <CampoLeitura rotulo="Descrição" valor={l.descricao} />
      <CamposEmLinha>
        <CampoLeitura rotulo="Tipo" valor={rotuloDoTipo(l.tipo)} />
        <CampoLeitura rotulo="Valor" valor={valorComSinal(l)} numerico />
        <CampoLeitura rotulo="Situação" valor={situacaoParaTela(l, hoje).texto} />
        <CampoLeitura rotulo={l.situacao === 'A_PAGAR' ? 'Vence em' : 'Data'} valor={dataParaTela(l.data)} numerico />
        <CampoLeitura rotulo="Categoria" valor={l.categoria} />
        <CampoLeitura rotulo="Conta" valor={l.contaId ? conta : 'Sem conta'} />
        <CampoLeitura rotulo={l.tipo === 'SAIDA' ? 'Para quem' : 'De quem'} valor={l.paraQuem} />
        <CampoLeitura rotulo="Forma" valor={FORMAS_DO_LANCAMENTO.find((x) => x.valor === l.forma)?.rotulo} />
      </CamposEmLinha>
      <CampoLeitura rotulo="Observação" valor={l.observacao} />
      {l.temComprovante && contas?.comprovanteDisponivel ? <View style={{ gap: espaco(0.5), alignItems: 'flex-start' }}><Texto variante="rotulo">Comprovante</Texto><VerComprovante lancamentoId={l.id} /></View> : null}
    </Folha>
  );
}
