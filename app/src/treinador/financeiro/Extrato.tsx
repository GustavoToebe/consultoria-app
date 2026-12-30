import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Categoria, Contas, LancamentoResponse, Painel, TipoDeLancamento } from '../../api/financeiroTipos';
import { categoriasDeLancamentos, listarLancamentos } from '../../api/rotas';
import { dataSemAnoCorrente } from '../../dominio/datasRelativas';
import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { paraSetParams } from '../../dominio/filtrosComuns';
import {
  CHAVES_DE_LANCAMENTOS, chaveDosLancamentos, chipsDosLancamentos, comOPeriodoDosLancamentos, escolhaDosLancamentos, lancamentosParaEndereco,
  lerLancamentosDoEndereco, limpoDosLancamentos, semOFiltroDeLancamentos, temFiltroDeLancamentos, TIPOS_DO_FILTRO,
  type ChaveDoFiltroDeLancamentos, type FiltrosDeLancamentos,
} from '../../dominio/filtrosDoFinanceiro';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { repeticaoParaTela, situacaoParaTela } from '../../dominio/movimentacoes';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { BarraDeFiltros, GrupoDoPainel } from '../../ui/BarraDeFiltros';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { SelecaoMultiplaSuspensa } from '../../ui/SelecaoMultiplaSuspensa';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { UmaOpcao } from '../SeletoresDeFiltro';
import { FolhaDoLancamento } from './FolhaDoLancamento';
import { ListaOuTabela } from './ListaOuTabela';
import { ResultadoDoMes } from './ResultadoDoMes';
import { rotuloDoTipo, TipoDoLancamento, ValorDoLancamento, valorComSinal } from './TipoDoLancamento';

const TAMANHO_PAGINA = 50;

/**
 * Extrato de Movimentações: as entradas e saídas avulsas da consultoria (o que não vem de cobrança), pagas ou a pagar. Entram no
 * "Resultado do mês (entradas − saídas registradas)". Criar, editar e excluir exigem `FINANCEIRO_ALTERAR`; a edição e a exclusão
 * levam a versão vista, e um 409 recarrega a lista. Na barra de filtros (lote 2), a busca na descrição (na API, 300 ms depois de
 * digitar), o seletor de mês do topo (22/12: o mês, um período ou todos, pela data do lançamento; nunca vira chip) e, no painel, o
 * tipo e as categorias já usadas; tudo no endereço junto do `?aba=lancamentos` (`?de=&ate=&tipo=&categoria=`).
 */
export function Extrato({ podeAlterar, resultado, contas, categorias: cadastradas, aberto, aoAbrir, aoMudouAlgo }: {
  podeAlterar: boolean;
  /** O `/financeiro/painel` do mês corrente, buscado uma vez pela tela do Financeiro (a mesma resposta serve à folha de exportar). */
  resultado: { dados?: Painel; erro?: unknown; recarregar: () => void };
  contas: Contas | undefined;
  categorias: readonly Categoria[];
  /** O lançamento aberto na folha; "Novo lançamento" fica em cima, na linha do Extrato e das Contas. */
  aberto: LancamentoResponse | 'novo' | null;
  aoAbrir: (l: LancamentoResponse | null) => void;
  /** Contas e categorias mudam junto (saldo, categoria nova). */
  aoMudouAlgo: () => void;
}) {
  const [pagina, setPagina] = useState(0);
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
  const hoje = useHojeEmBrasilia();
  const escolha = escolhaDosLancamentos(filtros);
  const verTodosOsMeses = { rotulo: 'Ver todos os meses', aoTocar: () => aplicar(comOPeriodoDosLancamentos(filtros, null)) };
  const dados = lista.dados;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / TAMANHO_PAGINA)) : 1;
  const { recarregar: recarregarLista } = lista;
  const { recarregar: recarregarResultado } = resultado;
  const { recarregar: recarregarCategorias } = categorias;
  const aoMudar = () => { recarregarLista(); recarregarResultado(); recarregarCategorias(); aoMudouAlgo(); };
  const nomeDaConta = (l: LancamentoResponse) => (l.contaId ? contas?.contas.find((c) => c.id === l.contaId)?.nome ?? '—' : 'Sem conta');
  useFocusEffect(useCallback(() => { recarregarLista(); recarregarResultado(); }, [recarregarLista, recarregarResultado]));
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const mes = <SeletorDeMes rotulo="Mês do lançamento" escolha={escolha} hoje={hoje} aoEscolher={(e) => aplicar(comOPeriodoDosLancamentos(filtros, e))} cheio={celular} />;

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
        depois={celular ? <View style={estilos.linhaDoMes}>{mes}</View> : undefined}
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
            <ListaOuTabela rotulo="Lançamentos avulsos" linhas={dados.itens} chave={(l) => l.id} aoTocar={aoAbrir}
              rotuloDaLinha={(l) => `Abrir lançamento ${l.descricao}, ${rotuloDoTipo(l.tipo)} de ${centavosParaTela(l.valorCentavos)}, ${situacaoParaTela(l, hoje).texto}`}
              // Entrada e saída não são status: texto do tipo com a cor só de sinal. O selo é da situação.
              item={(l) => ({
                titulo: l.descricao,
                detalhe: `${valorComSinal(l)} · ${dataSemAnoCorrente(l.data, hoje)}${l.categoria ? ` · ${l.categoria}` : ''}${l.contaId ? ` · ${nomeDaConta(l)}` : ''}`,
                selo: situacaoParaTela(l, hoje),
                extra: <TipoDoLancamento tipo={l.tipo} />,
              })}
              colunas={[
                { chave: 'descricao', titulo: 'Descrição', flex: 2, principal: true, render: (l) => (
                  <View>
                    <Texto variante="bloco" numberOfLines={2}>{l.descricao}</Texto>
                    {l.repeticao ? <Texto variante="pequeno">{repeticaoParaTela(l)}</Texto> : null}
                  </View>
                ) },
                // Financeiro em tela larga (23/11): a tabela usa a largura toda; Descrição 2, as outras 1, Valor à direita.
                { chave: 'data', titulo: 'Data', flex: 1, minimo: 92, render: (l) => <Texto numerico>{dataParaTela(l.data)}</Texto> },
                { chave: 'tipo', titulo: 'Tipo', flex: 1, render: (l) => <TipoDoLancamento tipo={l.tipo} /> },
                { chave: 'categoria', titulo: 'Categoria', flex: 1, render: (l) => <Texto numberOfLines={2}>{l.categoria ?? '—'}</Texto> },
                { chave: 'conta', titulo: 'Conta', flex: 1, render: (l) => <Texto numberOfLines={2} variante={l.contaId ? undefined : 'suave'}>{nomeDaConta(l)}</Texto> },
                { chave: 'situacao', titulo: 'Situação', flex: 1, minimo: 104, render: (l) => { const x = situacaoParaTela(l, hoje); return <Selo texto={x.texto} tipo={x.tipo} />; } },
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
      {aberto ? (
        <FolhaDoLancamento key={aberto === 'novo' ? 'novo' : aberto.id} lancamento={aberto === 'novo' ? null : aberto} podeAlterar={podeAlterar} contas={contas}
          categorias={cadastradas} aoFechar={() => aoAbrir(null)} aoMudar={aoMudar} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  esmaecido: { opacity: 0.6 },
  cheio: { alignSelf: 'stretch' },
  linhaDoMes: { flexBasis: '100%', flexDirection: 'row' },
  paginacao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), flexWrap: 'wrap' },
});
