import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Categoria, Contas, ItemDoExtrato, LancamentoResponse, TipoNoExtrato, Transferencia } from '../../api/financeiroTipos';
import { extratoDoFinanceiro } from '../../api/rotas';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { paraSetParams } from '../../dominio/filtrosComuns';
import {
  CHAVES_DO_EXTRATO, chipsDoExtrato, comOPeriodoDoExtrato, escolhaDoExtrato, extratoParaApi, extratoParaEndereco, lerExtratoDoEndereco, limpoDoExtrato, SEM_CONTA,
  semOFiltroDoExtrato, temFiltroDoExtrato, TIPOS_DO_EXTRATO, type ChaveDoFiltroDoExtrato, type FiltrosDoExtrato,
} from '../../dominio/filtrosDoFinanceiro';
import { contaDoItem, textoDoItem, valorDoItem } from '../../dominio/movimentacoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { textoDoErro } from '../../ui/erros';
import { CaixaDaLinha } from '../../ui/LinhaDaLista';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { FolhaDaTransferencia } from './FolhaDaTransferencia';
import { FolhaDefinirEscolhidos } from './FolhaDefinirEscolhidos';
import { FolhaDoLancamento } from './FolhaDoLancamento';
import { ListaOuTabela } from './ListaOuTabela';
import { ModalDaCobranca } from './ModalDaCobranca';
import { ResumoDeValores } from './ResumoDeValores';
import { useCoresDoTipo } from './TipoDoLancamento';

const TAMANHO_PAGINA = 50;
const chaveDaLinha = (i: ItemDoExtrato) => `${i.origem}:${i.id}`;
const podeMarcar = (i: ItemDoExtrato) => i.origem === 'COBRANCA' || i.origem === 'LANCAMENTO';

/**
 * Extrato de Movimentações: pagamentos dos alunos, lançamentos, transferências e taxas, pela data em que o dinheiro entrou ou saiu.
 * A API junta, ordena, pagina e soma; os três totais são do filtro inteiro. Os filtros (mês, conta, categoria, tipo e busca) moram no
 * endereço. Pagamento de aluno abre a cobrança; o resto abre o lançamento ou a transferência. Com "Sem conta" escolhido, quem altera
 * marca os itens um a um e diz em que conta entraram.
 */
export function Extrato({ podeAlterar, contas, categorias, aberto, aoAbrir, aoMudouAlgo }: {
  podeAlterar: boolean;
  contas: Contas | undefined;
  categorias: readonly Categoria[];
  /** O lançamento aberto na folha; "Novo lançamento" fica em cima, na linha das partes. */
  aberto: LancamentoResponse | 'novo' | null;
  aoAbrir: (l: LancamentoResponse | null) => void;
  /** Contas e categorias mudam junto (saldo, categoria nova). */
  aoMudouAlgo: () => void;
}) {
  const hoje = hojeEmBrasilia();
  const doEndereco = lerExtratoDoEndereco(useLocalSearchParams<Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], string>>>(), hoje);
  const [buscaDigitada, setBuscaDigitada] = useState(doEndereco.busca);
  const busca = useAtrasado(buscaDigitada.trim(), 300);
  // No endereço a cada tecla, não com atraso: uma gravação pendente que caísse com o painel de filtros aberto desfazia o "Aplicar".
  const buscar = (texto: string) => { setBuscaDigitada(texto); router.setParams({ busca: texto.trim() || undefined }); };
  const filtros: FiltrosDoExtrato = { ...doEndereco, busca };
  const chave = JSON.stringify(extratoParaApi(filtros));
  // A página e a marcação valem só para o recorte em que nasceram: trocar o filtro volta à primeira, sem nada marcado.
  const [paginaDe, setPaginaDe] = useState({ chave, n: 0 });
  const pagina = paginaDe.chave === chave ? paginaDe.n : 0;
  const setPagina = (n: number) => setPaginaDe({ chave, n });
  // Só os da página à vista (até 50): a API aceita no máximo 100 por vez.
  const chaveDaMarcacao = `${chave}|${pagina}`;
  const [marcacao, setMarcacao] = useState<{ chave: string; itens: ItemDoExtrato[] }>({ chave: chaveDaMarcacao, itens: [] });
  const marcados = marcacao.chave === chaveDaMarcacao ? marcacao.itens : [];
  const [definindo, setDefinindo] = useState(false);
  const [cobranca, setCobranca] = useState<string | null>(null);
  const [transferencia, setTransferencia] = useState<Transferencia | null>(null);
  const lista = useCarregar(`extrato|${chave}|${pagina}`, () => extratoDoFinanceiro({ ...extratoParaApi(filtros), pagina }));
  const { recarregar } = lista;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const { avisar } = useAviso();
  const { cores } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const aplicar = (novos: FiltrosDoExtrato) => router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco({ ...novos, busca: buscaDigitada.trim() })));
  const aoMudar = () => { recarregar(); aoMudouAlgo(); };

  const dados = lista.dados;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  const escolha = escolhaDoExtrato(filtros);
  const marcando = podeAlterar && filtros.contaId === SEM_CONTA;
  const estaMarcado = (i: ItemDoExtrato) => marcados.some((m) => chaveDaLinha(m) === chaveDaLinha(i));
  const alternar = (i: ItemDoExtrato) => setMarcacao({ chave: chaveDaMarcacao, itens: estaMarcado(i) ? marcados.filter((m) => chaveDaLinha(m) !== chaveDaLinha(i)) : [...marcados, i] });
  const categoriaDe = (id: string) => categorias.find((c) => c.id === id)?.nome;

  const abrir = (i: ItemDoExtrato) => {
    if (i.lancamento) return aoAbrir(i.lancamento);
    if (i.cobranca) return setCobranca(i.cobranca.id);
    if (podeAlterar) return setTransferencia(i.transferencia);
    avisar('Só quem altera o Financeiro abre a transferência.', 'neutro');
  };
  const rotuloDaLinha = (i: ItemDoExtrato) => {
    const { titulo, detalhe } = textoDoItem(i);
    return [`Abrir ${titulo}`, detalhe, dataSemAnoCorrente(i.data, hoje), contaDoItem(i, contas?.contas), valorDoItem(i)].filter(Boolean).join(', ');
  };
  const caixa = (i: ItemDoExtrato) => (podeMarcar(i) ? (
    <CaixaDaLinha rotulo={`Selecionar ${textoDoItem(i).titulo}, ${textoDoItem(i).detalhe}, ${valorDoItem(i)}`} marcado={estaMarcado(i)} aoMudar={() => alternar(i)} />
  ) : null);

  const mesEConta = (
    <View style={[estilos.mesEConta, celular ? estilos.larguraToda : null]}>
      <SeletorDeMes rotulo="Mês do extrato" escolha={escolha} hoje={hoje} aoEscolher={(e) => aplicar(comOPeriodoDoExtrato(filtros, e))} cheio={celular} />
      <View style={celular ? estilos.larguraToda : estilos.conta}>
        <EscolhaSuspensa<string | null> rotulo="Conta" rotuloFora valor={filtros.contaId} aoMudar={(contaId) => aplicar({ ...filtros, contaId })}
          opcoes={[{ valor: null, rotulo: 'Todas as contas' }, ...(contas?.contas ?? []).map((c) => ({ valor: c.id as string | null, rotulo: c.nome, detalhe: c.arquivada ? 'Arquivada' : undefined })), { valor: SEM_CONTA, rotulo: 'Sem conta' }]} />
      </View>
    </View>
  );
  const semFiltros = () => { setBuscaDigitada(''); router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco({ ...limpoDoExtrato(filtros), contaId: null, busca: '' }))); };

  return (
    <View style={estilos.coluna}>
      {dados ? (
        <ResumoDeValores partes={[
          { rotulo: 'Entrou', valorCentavos: dados.entrouCentavos, tom: 'sucesso' },
          { rotulo: 'Saiu', valorCentavos: dados.saiuCentavos, tom: 'perigo' },
          { rotulo: 'Diferença', valorCentavos: dados.diferencaCentavos },
        ]} />
      ) : null}
      <BarraDeFiltros busca={{ valor: buscaDigitada, aoMudar: buscar, placeholder: 'Buscar', campo: { rotuloOculto: true } }}
        valor={filtros} aoAplicar={aplicar} limpo={limpoDoExtrato(filtros)} chips={chipsDoExtrato(filtros, categoriaDe)}
        aoTirar={(c) => aplicar(semOFiltroDoExtrato(filtros, c as ChaveDoFiltroDoExtrato))}
        painelLateral={{ titulo: 'Filtros do extrato' }}
        resultado={{ itens: { um: 'movimentação', varios: 'movimentações' }, total: lista.dadosDeOutraChave ? undefined : dados?.total,
          buscar: (r) => extratoDoFinanceiro(extratoParaApi(r)).then((p) => p.total) }}
        entre={celular ? <></> : mesEConta}
        depois={celular ? mesEConta : undefined}
        seletores={(atuais, mudar) => (
          <GrupoDoPainel titulo="Identificação" primeiro>
            <UmaOpcao<TipoNoExtrato | 'TODOS'> rotulo="Tipo" opcoes={[{ valor: 'TODOS', rotulo: 'Todos' }, ...TIPOS_DO_EXTRATO]} valor={atuais.tipo ?? 'TODOS'}
              aoMudar={(v) => mudar({ ...atuais, tipo: v === 'TODOS' ? null : v })} />
            <UmaOpcao<string> rotulo="Categoria" opcoes={[{ valor: 'TODAS', rotulo: 'Todas' }, ...categorias.map((c) => ({ valor: c.id, rotulo: c.nome }))]} valor={atuais.categoriaId ?? 'TODAS'}
              aoMudar={(v) => mudar({ ...atuais, categoriaId: v === 'TODAS' ? null : v })} />
          </GrupoDoPainel>
        )} />
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && lista.carregando ? <Esqueleto /> : null}
      {dados && dados.total === 0 ? (
        temFiltroDoExtrato(filtros) || busca || filtros.contaId ? (
          <Vazio titulo="Nada com esses filtros" texto="Tente outro mês, outro filtro ou limpe a busca." acao={{ rotulo: 'Limpar filtros', aoTocar: semFiltros }} />
        ) : escolha ? (
          <Vazio titulo="Nenhuma movimentação neste período" texto="Nada entrou nem saiu nestas datas."
            acao={{ rotulo: 'Ver todos os meses', aoTocar: () => aplicar(comOPeriodoDoExtrato(filtros, null)) }} />
        ) : <Vazio titulo="Nenhuma movimentação" texto={podeAlterar ? 'Toque em Novo lançamento para registrar a primeira entrada ou saída.' : 'O que entrar e sair aparece aqui.'} />
      ) : null}
      {marcando && dados && dados.total > 0 ? (
        <View style={estilos.barraDaMarcacao}>
          <Texto variante="suave" accessibilityLiveRegion="polite">
            {marcados.length === 0 ? 'Marque os itens para dizer em que conta entraram ou saíram.' : `${marcados.length} ${marcados.length === 1 ? 'marcado' : 'marcados'}`}
          </Texto>
          {marcados.length > 0 ? <Botao rotulo="Definir conta" tamanho="pequeno" aoTocar={() => setDefinindo(true)} /> : null}
        </View>
      ) : null}
      {dados && dados.itens.length > 0 ? (
        <Cartao descricao={`${dados.total} ${dados.total === 1 ? 'movimentação' : 'movimentações'}, da mais recente à mais antiga. Toque na linha para abrir.`}>
          <View style={lista.carregando ? estilos.esmaecido : null}>
            {celular ? (
              <View role="list" aria-label="Movimentações">
                {dados.itens.map((i) => (
                  <View key={chaveDaLinha(i)} role="listitem" style={[estilos.linha, { borderColor: cores.divisor }]}>
                    {marcando ? <View style={estilos.lado}>{caixa(i)}</View> : null}
                    <Pressable accessibilityRole="button" accessibilityLabel={rotuloDaLinha(i)} onPress={() => abrir(i)}
                      style={(e) => [estilos.toque, sobre(e) ? { backgroundColor: cores.sobre } : null]}>
                      <Direcao item={i} />
                      <View style={estilos.textos}>
                        <Texto variante="bloco" numberOfLines={2}>{textoDoItem(i).titulo}</Texto>
                        <Texto variante="pequeno">{[dataSemAnoCorrente(i.data, hoje), textoDoItem(i).detalhe, contaDoItem(i, contas?.contas)].filter(Boolean).join(' · ')}</Texto>
                      </View>
                      <Valor item={i} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <ListaOuTabela rotulo="Movimentações" linhas={dados.itens} chave={chaveDaLinha} aoTocar={abrir} rotuloDaLinha={rotuloDaLinha}
                inicio={marcando ? caixa : undefined} selecionada={marcando ? estaMarcado : undefined}
                item={(i) => ({ titulo: textoDoItem(i).titulo, detalhe: valorDoItem(i) })}
                colunas={[
                  { chave: 'data', titulo: 'Data', flex: 1, minimo: 72, render: (i) => <Texto numerico>{dataSemAnoCorrente(i.data, hoje)}</Texto> },
                  { chave: 'descricao', titulo: 'Descrição', flex: 3, principal: true, render: (i) => (
                    <View style={estilos.descricao}>
                      <Direcao item={i} />
                      <View style={estilos.textos}>
                        <Texto variante="bloco" numberOfLines={2}>{textoDoItem(i).titulo}</Texto>
                        {textoDoItem(i).detalhe ? <Texto variante="pequeno" numberOfLines={2}>{textoDoItem(i).detalhe}</Texto> : null}
                      </View>
                    </View>
                  ) },
                  { chave: 'categoria', titulo: 'Categoria', flex: 1.5, render: (i) => <NomeDaCategoria item={i} /> },
                  { chave: 'conta', titulo: 'Conta', flex: 1.5, render: (i) => <Texto numberOfLines={2} variante={i.contaId ? undefined : 'suave'}>{contaDoItem(i, contas?.contas)}</Texto> },
                  { chave: 'valor', titulo: 'Valor', flex: 1, minimo: 112, alinhar: 'direita', render: (i) => <Valor item={i} /> },
                ]} />
            )}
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
      {aberto ? (
        <FolhaDoLancamento key={aberto === 'novo' ? 'novo' : aberto.id} lancamento={aberto === 'novo' ? null : aberto} podeAlterar={podeAlterar} contas={contas}
          categorias={categorias} aoFechar={() => aoAbrir(null)} aoMudar={aoMudar} />
      ) : null}
      {transferencia ? (
        <FolhaDaTransferencia key={transferencia.id} contas={contas?.contas ?? []} original={transferencia} aoMudar={aoMudar} aoFechar={() => setTransferencia(null)} />
      ) : null}
      {cobranca ? (
        <ModalDaCobranca cobrancaId={cobranca} idsDaLista={[cobranca]} aoTrocar={setCobranca} aoFechar={() => setCobranca(null)} aoMudou={aoMudar}
          cobrancas={dados?.itens.flatMap((i) => (i.cobranca ? [i.cobranca] : []))} />
      ) : null}
      {definindo ? (
        <FolhaDefinirEscolhidos contas={contas?.contas ?? []} escolhidos={marcados} aoMudar={() => { setMarcacao({ chave: chaveDaMarcacao, itens: [] }); aoMudar(); }} aoFechar={() => setDefinindo(false)} />
      ) : null}
    </View>
  );
}

function Direcao({ item }: { item: ItemDoExtrato }) {
  const { cores } = useTema();
  const { marca } = useCoresDoTipo();
  const Icone = item.origem === 'TRANSFERENCIA' ? ArrowLeftRight : item.tipo === 'SAIDA' ? ArrowUpRight : ArrowDownLeft;
  const cor = item.origem === 'TRANSFERENCIA' || !item.tipo ? cores.textoSuave : marca(item.tipo);
  return <Icone size={16} color={cor} strokeWidth={2.5} aria-hidden />;
}

/** A transferência não é entrada nem saída: valor neutro, mesmo com a conta escolhida. */
function Valor({ item }: { item: ItemDoExtrato }) {
  const { cores } = useTema();
  const { texto } = useCoresDoTipo();
  const cor = item.origem === 'TRANSFERENCIA' || !item.tipo ? cores.textoSuave : texto(item.tipo);
  return <Texto numerico cor={cor}>{valorDoItem(item)}</Texto>;
}

/** A bolinha diz o grupo (receita, despesa, retirada); o nome, sempre escrito, é o que identifica. */
function NomeDaCategoria({ item }: { item: ItemDoExtrato }) {
  const { cores } = useTema();
  const { marca } = useCoresDoTipo();
  if (!item.categoria) return <Texto variante="suave">—</Texto>;
  const cor = item.grupo === 'RECEITA' ? marca('ENTRADA') : item.grupo === 'DESPESA' ? marca('SAIDA') : item.grupo === 'RETIRADA' ? cores.atencao : cores.textoSuave;
  return (
    <View style={estilos.categoria}>
      <View aria-hidden style={[estilos.bolinha, { backgroundColor: cor }]} />
      <Texto numberOfLines={2} style={estilos.textos}>{item.categoria}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  esmaecido: { opacity: 0.6 },
  mesEConta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  larguraToda: { flexBasis: '100%', alignSelf: 'stretch' },
  conta: { width: 220 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderBottomWidth: 1 },
  lado: { width: ALVO_TOQUE, flexShrink: 0 },
  toque: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE + espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1.25) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  descricao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  categoria: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  bolinha: { width: 8, height: 8, borderRadius: 4 },
  barraDaMarcacao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
