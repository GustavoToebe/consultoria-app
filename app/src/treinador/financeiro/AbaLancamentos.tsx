import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import type { LancamentoResponse, Painel, TipoDeLancamento } from '../../api/financeiroTipos';
import { alterarLancamento, categoriasDeLancamentos, criarLancamento, excluirLancamento, listarLancamentos } from '../../api/rotas';
import { hojeEmBrasilia, LIMITES, validarLancamento } from '../../dominio/financeiro';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import {
  CHAVES_DE_LANCAMENTOS, chaveDosLancamentos, chipsDosLancamentos, comOPeriodoDosLancamentos, escolhaDosLancamentos, lancamentosParaEndereco,
  lerLancamentosDoEndereco, limpoDosLancamentos, semOFiltroDeLancamentos, temFiltroDeLancamentos, TIPOS_DO_FILTRO,
  type ChaveDoFiltroDeLancamentos, type FiltrosDeLancamentos,
} from '../../dominio/filtrosDoFinanceiro';
import { centavosDaTela, centavosParaCampo, centavosParaTela, dataDaTela, dataParaTela } from '../../dominio/formatos';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { corDaEntradaAvulsa, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { CampoData } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { useAparenciaDoNumero } from '../../ui/NumeroDeDestaque';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { AcaoDaBusca, avisoDeConflito, CampoMoeda, ehConflito } from './comum';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { ListaOuTabela } from './ListaOuTabela';
import { ResultadoDoMes } from './ResultadoDoMes';

const TAMANHO_PAGINA = 50;
const TIPOS: { valor: TipoDeLancamento; rotulo: string }[] = [
  { valor: 'ENTRADA', rotulo: 'Entrada' },
  { valor: 'SAIDA', rotulo: 'Saída' },
];
const rotuloDoTipo = (t: TipoDeLancamento) => (t === 'SAIDA' ? 'Saída' : 'Entrada');
/** Valor com o sinal do tipo ("+R$ 350,00", "−R$ 350,00"): o sinal e o texto do tipo seguem junto da cor, que nunca é o único sinal. */
const valorComSinal = (l: LancamentoResponse) => `${l.tipo === 'SAIDA' ? '−' : '+'}${centavosParaTela(l.valorCentavos)}`;

/**
 * Verde mais claro para entrada (`corDaEntradaAvulsa`) e vermelho de destaque (`perigo`) para saída, os mesmos do Resultado
 * do mês, só como sinal de direção (uma saída válida não é erro nem status). `marca` é a seta e o texto sobre o campo
 * (4,5:1 nas claras); `texto` é o texto solto da linha, que também passa pelo hover (`sobre`): lá o verde claro das claras
 * fica abaixo de 4,5:1, então a entrada leva `texto` e o sinal "+" e a seta dizem a direção.
 */
function useCoresDoTipo(): { marca: (tipo: TipoDeLancamento) => string; texto: (tipo: TipoDeLancamento) => string } {
  const { cores, variante } = useTema();
  const saida = useAparenciaDoNumero('vermelho').numero;
  return {
    marca: (tipo) => (tipo === 'SAIDA' ? saida : corDaEntradaAvulsa(variante)),
    texto: (tipo) => (tipo === 'SAIDA' ? saida : cores.texto),
  };
}

/** Valor da linha na cor do tipo. */
function ValorDoLancamento({ lancamento }: { lancamento: LancamentoResponse }) {
  const { texto } = useCoresDoTipo();
  return <Texto numerico cor={texto(lancamento.tipo)}>{valorComSinal(lancamento)}</Texto>;
}

/**
 * Marcador do tipo: seta e o texto "Entrada"/"Saída", sempre juntos (a cor nunca é o único sinal), sem selo.
 */
function TipoDoLancamento({ tipo }: { tipo: TipoDeLancamento }) {
  const { marca, texto } = useCoresDoTipo();
  const saida = tipo === 'SAIDA';
  const Icone = saida ? ArrowUpRight : ArrowDownLeft;
  return (
    <View style={estilos.tipo}>
      <Icone size={16} color={marca(tipo)} strokeWidth={2.5} aria-hidden />
      <Texto variante="rotulo" cor={texto(tipo)}>{rotuloDoTipo(tipo)}</Texto>
    </View>
  );
}

/**
 * Lançamentos avulsos da consultoria (aluguel, equipamento, entrada que não vem de plano). Entram no "Resultado do mês
 * (entradas − saídas registradas)". Categoria é texto livre. Criar, editar e excluir exigem `FINANCEIRO_ALTERAR`; a
 * edição e a exclusão levam a versão vista, e um 409 recarrega a lista. Na barra de filtros (lote 2), a busca na descrição
 * (na API, 300 ms depois de digitar), o seletor de mês do topo (22/12: o mês, um período ou todos, pela data do
 * lançamento; nunca vira chip) e, no painel, o tipo e as categorias já usadas; tudo no endereço junto do `?aba=lancamentos` (`?de=&ate=&tipo=&categoria=`). "Novo lançamento" fica na linha da busca (`AcaoDaBusca`).
 */
export function AbaLancamentos({ podeAlterar, resultado }: {
  podeAlterar: boolean;
  /** O `/financeiro/painel` do mês corrente, buscado uma vez pela tela do Financeiro (a mesma resposta serve à folha de exportar). */
  resultado: { dados?: Painel; erro?: unknown; recarregar: () => void };
}) {
  const [pagina, setPagina] = useState(0);
  const [aberto, setAberto] = useState<LancamentoResponse | 'novo' | null>(null);
  const filtros = lerLancamentosDoEndereco(useLocalSearchParams<{ de?: string; ate?: string; tipo?: string; categoria?: string }>());
  const { de, ate } = filtros.periodo;
  const [buscaDigitada, setBuscaDigitada] = useState('');
  const busca = useAtrasado(buscaDigitada.trim(), 300);
  const lista = useCarregar(`lancamentos|${chaveDosLancamentos(filtros, busca)}|${pagina}`, () => listarLancamentos({
    pagina, de: de ?? undefined, ate: ate ?? undefined, tipo: filtros.tipo ?? undefined, categorias: filtros.categorias, busca: busca || undefined,
  }));
  // Categorias já usadas (texto livre); falha deixa o filtro só com as que já estão no endereço.
  const categorias = useCarregar('categorias-de-lancamentos', () => categoriasDeLancamentos().catch((): string[] => []));
  const opcoesDeCategoria = [...new Set([...(categorias.dados ?? []), ...filtros.categorias])].map((c) => ({ valor: c, rotulo: c }));
  const aplicar = (novos: FiltrosDeLancamentos) => {
    if (chaveDosLancamentos(novos, busca) === chaveDosLancamentos(filtros, busca)) return;
    setPagina(0);
    router.setParams(paraSetParams(CHAVES_DE_LANCAMENTOS, lancamentosParaEndereco(novos)));
  };
  const filtrado = temFiltroDeLancamentos(filtros) || !!busca;
  const hoje = hojeEmBrasilia();
  const escolha = escolhaDosLancamentos(filtros);
  const verTodosOsMeses = { rotulo: 'Ver todos os meses', aoTocar: () => aplicar(comOPeriodoDosLancamentos(filtros, null)) };
  const dados = lista.dados;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  const { recarregar: recarregarLista } = lista;
  const { recarregar: recarregarResultado } = resultado;
  const aoMudar = () => { recarregarLista(); recarregarResultado(); };
  useFocusEffect(useCallback(() => { recarregarLista(); recarregarResultado(); }, [recarregarLista, recarregarResultado]));
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const mes = <SeletorDeMes rotulo="Mês do lançamento" escolha={escolha} hoje={hoje} aoEscolher={(e) => aplicar(comOPeriodoDosLancamentos(filtros, e))} cheio={celular} />;
  const novo = podeAlterar ? <AcaoDaBusca rotulo="Novo lançamento" Icone={Plus} aoTocar={() => setAberto('novo')} /> : null;

  return (
    <View style={estilos.coluna}>
      {resultado.erro ? <MensagemErro texto={textoDoErro(resultado.erro)} erro={resultado.erro} tentarDeNovo={recarregarResultado} /> : null}
      {resultado.dados ? <ResultadoDoMes resultado={resultado.dados.resultadoDoMes} periodo="Mês atual" /> : null}
      <BarraDeFiltros busca={{ valor: buscaDigitada, aoMudar: (t) => { setBuscaDigitada(t); setPagina(0); }, placeholder: 'Buscar descrição', campo: { rotuloOculto: true } }}
        valor={filtros} aoAplicar={aplicar} limpo={limpoDosLancamentos(filtros)} chips={chipsDosLancamentos(filtros)}
        aoTirar={(chave) => aplicar(semOFiltroDeLancamentos(filtros, chave as ChaveDoFiltroDeLancamentos))}
        painelLateral={{ titulo: 'Filtros de lançamentos' }}
        resultado={{ itens: { um: 'lançamento', varios: 'lançamentos' }, total: lista.dadosDeOutraChave ? undefined : lista.dados?.total, buscar: (r) => listarLancamentos({
          pagina: 0, de: r.periodo.de ?? undefined, ate: r.periodo.ate ?? undefined, tipo: r.tipo ?? undefined, categorias: r.categorias, busca: busca || undefined,
        }).then((p) => p.total) }}
        entre={celular ? <></> : mes}
        depois={celular ? <><View style={estilos.linhaDoMes}>{mes}</View>{novo}</> : novo}
        seletores={(atuais, mudar) => (
          <>
            <GrupoDoPainel titulo="Identificação" primeiro>
              <UmaOpcao<TipoDeLancamento | 'TODOS'> rotulo="Tipo" opcoes={[{ valor: 'TODOS', rotulo: 'Todos' }, ...TIPOS_DO_FILTRO]} valor={atuais.tipo ?? 'TODOS'}
                aoMudar={(v) => mudar({ ...atuais, tipo: v === 'TODOS' ? null : v })} />
              {/* Exceção da regra única: categoria é texto livre do treinador, pode ser muitas; segue com busca. */}
              <SelecaoMultiplaSuspensa rotulo="Categoria" opcoes={opcoesDeCategoria} marcados={new Set(atuais.categorias)} rotuloDeTodos="Todas"
                aoMudar={(m) => mudar({ ...atuais, categorias: opcoesDeCategoria.map((o) => o.valor).filter((v) => m.has(v)) })} style={estilos.cheio} />
            </GrupoDoPainel>
          </>
        )} />
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregarLista} /> : null}
      {!dados && lista.carregando ? <Esqueleto /> : null}
      {dados && dados.itens.length === 0 ? (
        filtrado ? <Vazio titulo="Nenhum lançamento com esses filtros" texto="Tente outro mês, outro filtro ou limpe a busca."
          acao={temFiltroDeLancamentos(filtros) ? { rotulo: 'Limpar filtros', aoTocar: () => aplicar(limpoDosLancamentos(filtros)) } : escolha ? verTodosOsMeses : undefined} />
          : escolha ? <Vazio titulo="Nenhum lançamento neste período" texto="Não há entrada nem saída registrada nestas datas." acao={verTodosOsMeses} />
          : <Vazio titulo="Nenhum lançamento" texto={podeAlterar ? 'Toque em Novo lançamento para registrar a primeira entrada ou saída.' : 'Os lançamentos registrados pela equipe aparecem aqui.'} />
      ) : null}
      {dados && dados.itens.length > 0 ? (
        <Cartao descricao={`${dados.total} ${dados.total === 1 ? 'lançamento' : 'lançamentos'}, do mais recente ao mais antigo. Toque na linha para abrir.`}>
          <View style={lista.carregando ? estilos.esmaecido : null}>
            <ListaOuTabela rotulo="Lançamentos avulsos" linhas={dados.itens} chave={(l) => l.id} aoTocar={setAberto}
              rotuloDaLinha={(l) => `Abrir lançamento ${l.descricao}, ${rotuloDoTipo(l.tipo)} de ${centavosParaTela(l.valorCentavos)}`}
              // Entrada e saída não são status: texto do tipo com a cor só de sinal, sem selo.
              item={(l) => ({
                titulo: l.descricao,
                detalhe: `${valorComSinal(l)} · ${dataSemAnoCorrente(l.data, hoje)}${l.categoria ? ` · ${l.categoria}` : ''}`,
                extra: <TipoDoLancamento tipo={l.tipo} />,
              })}
              colunas={[
                { chave: 'descricao', titulo: 'Descrição', flex: 2, principal: true, render: (l) => <Texto variante="bloco" numberOfLines={2}>{l.descricao}</Texto> },
                // Financeiro em tela larga (23/11): a tabela usa a largura toda; Descrição 2, Data, Tipo e Categoria 1, Valor à direita.
                { chave: 'data', titulo: 'Data', flex: 1, minimo: 92, render: (l) => <Texto numerico>{dataParaTela(l.data)}</Texto> },
                { chave: 'tipo', titulo: 'Tipo', flex: 1, render: (l) => <TipoDoLancamento tipo={l.tipo} /> },
                { chave: 'categoria', titulo: 'Categoria', flex: 1, render: (l) => <Texto numberOfLines={1}>{l.categoria ?? '—'}</Texto> },
                { chave: 'valor', titulo: 'Valor', flex: 1, minimo: 112, alinhar: 'direita', render: (l) => <ValorDoLancamento lancamento={l} /> },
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
      <FolhaDoLancamento alvo={aberto} podeAlterar={podeAlterar} aoFechar={() => setAberto(null)} aoMudar={aoMudar} />
    </View>
  );
}

function FolhaDoLancamento({ alvo, podeAlterar, aoFechar, aoMudar }: {
  alvo: LancamentoResponse | 'novo' | null;
  podeAlterar: boolean;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  if (!alvo) return null;
  return <Formulario key={alvo === 'novo' ? 'novo' : `${alvo.id}:${alvo.versao}`} lancamento={alvo === 'novo' ? null : alvo}
    podeAlterar={podeAlterar} aoFechar={aoFechar} aoMudar={aoMudar} />;
}

function Formulario({ lancamento, podeAlterar, aoFechar, aoMudar }: {
  lancamento: LancamentoResponse | null;
  podeAlterar: boolean;
  aoFechar: () => void;
  aoMudar: () => void;
}) {
  const { avisar } = useAviso();
  const corDoTipo = useCoresDoTipo().marca;
  const [tipo, setTipo] = useState<TipoDeLancamento>(lancamento?.tipo ?? 'SAIDA');
  const [data, setData] = useState(dataParaTela(lancamento?.data ?? hojeEmBrasilia()));
  const [descricao, setDescricao] = useState(lancamento?.descricao ?? '');
  const [valor, setValor] = useState(centavosParaCampo(lancamento?.valorCentavos));
  const [categoria, setCategoria] = useState(lancamento?.categoria ?? '');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [excluindo, setExcluindo] = useState(false);
  // "Continuar incluindo": qual botão disparou o envio (o indicador vai nele) e o recado dentro da Folha (o `avisar` fica atrás do véu dela).
  const [continuando, setContinuando] = useState(false);
  const [registrado, setRegistrado] = useState<string | null>(null);
  const campoDescricao = useRef<TextInput>(null);
  // Um por lançamento novo, repetido ao reenviar: a API não grava duas vezes o mesmo pedido.
  const pedidoId = useRef(novoUid());

  const iso = dataDaTela(data);
  const centavos = centavosDaTela(valor);
  const problema = validarLancamento({ data: iso ?? null, descricao, valorCentavos: centavos, categoria });

  const terminar = (mensagem: string) => {
    setEnviando(false);
    avisar(mensagem, 'sucesso');
    aoMudar();
    aoFechar();
  };
  const falhar = (e: unknown) => {
    setEnviando(false);
    if (ehConflito(e)) {
      setExcluindo(false);
      avisar(avisoDeConflito('O lançamento foi alterado'), 'neutro');
      aoMudar();
      aoFechar();
      return;
    }
    setErro(e);
  };

  /** Com `continuar` (só em lançamento novo), a Folha fica aberta: tipo, data e categoria ficam, descrição e valor voltam vazios. */
  const salvar = (continuar = false) => {
    setTentou(true);
    if (problema || !iso || centavos === null) return;
    setEnviando(true);
    setContinuando(continuar);
    setErro(null);
    setRegistrado(null);
    const corpo = { data: iso, descricao: descricao.trim(), valorCentavos: centavos, tipo, categoria: categoria.trim() || null, versao: lancamento?.versao ?? null };
    // O PUT substitui: o que esta tela ainda não edita volta como veio.
    const mantido = lancamento ? { contaId: lancamento.contaId, paraQuem: lancamento.paraQuem, forma: lancamento.forma, observacao: lancamento.observacao } : null;
    (lancamento ? alterarLancamento(lancamento.id, { ...corpo, ...mantido }) : criarLancamento({ ...corpo, pedidoId: pedidoId.current })).then(
      () => {
        if (!continuar) return terminar(lancamento ? 'Lançamento salvo.' : 'Lançamento registrado.');
        pedidoId.current = novoUid();
        setEnviando(false);
        setRegistrado(`Lançamento registrado: ${descricao.trim()}. Pode incluir o próximo.`);
        aoMudar();
        setDescricao('');
        setValor('');
        setTentou(false);
        campoDescricao.current?.focus();
      },
      falhar,
    );
  };

  const excluir = () => {
    if (!lancamento) return;
    setEnviando(true);
    setErro(null);
    excluirLancamento(lancamento.id, lancamento.versao).then(() => terminar('Lançamento excluído.'), falhar);
  };

  return (
    <Folha visivel titulo={lancamento ? (podeAlterar ? 'Editar lançamento' : 'Lançamento') : 'Novo lançamento'} aoFechar={aoFechar}
      statusDoRodape={registrado ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{registrado}</Texto> : undefined}
      rodape={podeAlterar ? (
        <LinhaDeAcoes alinhar="fim">
          {lancamento ? <Botao rotulo="Excluir" tipo="perigoTexto" aoTocar={() => { setErro(null); setExcluindo(true); }} desabilitado={enviando} /> : null}
          {lancamento ? null : <Botao rotulo="Registrar e continuar incluindo" tipo="secundario" aoTocar={() => salvar(true)} desabilitado={enviando} carregando={enviando && continuando} />}
          <Botao rotulo={lancamento ? 'Salvar lançamento' : 'Registrar lançamento'} aoTocar={() => salvar()} desabilitado={enviando} carregando={enviando && !continuando} />
        </LinhaDeAcoes>
      ) : undefined}>
      <View style={{ gap: espaco(1.5) }}>
        {podeAlterar ? (
          <>
            <Escolha rotulo="Tipo" opcoes={TIPOS} valor={tipo} aoMudar={setTipo} />
            <CampoData rotulo="Data" valor={data} aoMudar={setData} erro={tentou && !iso ? 'Informe a data do lançamento.' : null} />
            <Campo ref={campoDescricao} rotulo="Descrição" valor={descricao} aoMudar={(v) => { setDescricao(v); setRegistrado(null); }} maxLength={LIMITES.descricaoDoLancamento}
              erro={tentou && !descricao.trim() ? 'Descreva o lançamento.' : null} />
            <CampoMoeda mascara rotulo="Valor" texto={valor} aoMudar={setValor} corDoTexto={corDoTipo(tipo)}
              erro={tentou && centavos === null ? 'Informe um valor maior que zero, por exemplo 150,00.' : null} />
            <Campo rotulo="Categoria (opcional)" valor={categoria} aoMudar={setCategoria} maxLength={LIMITES.categoria}
              ajuda="Texto livre, por exemplo Aluguel ou Equipamentos." />
          </>
        ) : lancamento ? (
          <>
            <CampoLeitura rotulo="Descrição" valor={lancamento.descricao} />
            <CamposEmLinha>
              <CampoLeitura rotulo="Tipo" valor={rotuloDoTipo(lancamento.tipo)} />
              <CampoLeitura rotulo="Valor" valor={valorComSinal(lancamento)} numerico />
              <CampoLeitura rotulo="Data" valor={dataParaTela(lancamento.data)} numerico />
              <CampoLeitura rotulo="Categoria" valor={lancamento.categoria} />
            </CamposEmLinha>
          </>
        ) : null}
        {tentou && problema && iso && descricao.trim() && centavos !== null ? <MensagemErro texto={problema} /> : null}
        {erro && !excluindo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </View>
      <PainelConfirmacao visivel={excluindo} titulo="Excluir este lançamento?"
        mensagem="O lançamento sai das contas do resultado do mês. Esta ação não pode ser desfeita."
        rotuloConfirmar="Excluir lançamento" rotuloCancelar="Voltar" perigo carregando={enviando}
        aoConfirmar={excluir} aoCancelar={() => setExcluindo(false)}>
        {erro && excluindo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      </PainelConfirmacao>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  esmaecido: { opacity: 0.6 },
  cheio: { alignSelf: 'stretch' },
  linhaDoMes: { flexBasis: '100%', flexDirection: 'row' },
  tipo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
