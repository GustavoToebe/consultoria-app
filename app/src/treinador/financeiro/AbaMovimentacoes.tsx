import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, Plus, Tags } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { LancamentoResponse } from '../../api/financeiroTipos';
import { categoriasDoFinanceiro, contasDoFinanceiro } from '../../api/rotas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { CHAVES_DO_EXTRATO, extratoParaEndereco, type FiltrosDoExtrato } from '../../dominio/filtrosDoFinanceiro';
import { contasParaEscolher } from '../../dominio/movimentacoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { useCarregar } from '../../ui/useCarregar';
import { APagar } from './APagar';
import { ContasDoFinanceiro } from './ContasDoFinanceiro';
import { Extrato } from './Extrato';
import { FolhaDeCategorias } from './FolhaDeCategorias';
import { RepassePorMembro } from './RepassePorMembro';
import { ResultadoPorCategoria } from './ResultadoPorCategoria';

type Parte = 'extrato' | 'pagar' | 'contas' | 'resultado' | 'repasse';
const PARTES: { valor: Parte; rotulo: string }[] = [
  { valor: 'extrato', rotulo: 'Extrato' },
  { valor: 'pagar', rotulo: 'A pagar' },
  { valor: 'contas', rotulo: 'Contas' },
  { valor: 'resultado', rotulo: 'Resultado' },
  { valor: 'repasse', rotulo: 'Repasse' },
];

/**
 * Movimentações (a aba que se chamava Lançamentos; o endereço continua `?aba=lancamentos`): o Extrato, o A pagar (`?parte=pagar`),
 * as Contas (`?parte=contas`), o Resultado (`?parte=resultado`) e o Repasse (`?parte=repasse`, só com `EQUIPE_LER`). Contas e categorias são buscadas uma vez aqui e servem às três primeiras. Fechada para "só os próprios alunos".
 */
export function AbaMovimentacoes({ podeAlterar }: { podeAlterar: boolean }) {
  const { parte: pedida } = useLocalSearchParams<{ parte?: string }>();
  const { suporte, pode } = useSessao();
  const partes = pode('EQUIPE_LER') ? PARTES : PARTES.filter((p) => p.valor !== 'repasse');
  const parte: Parte = partes.find((p) => p.valor === pedida)?.valor ?? 'extrato';
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const contas = useCarregar('contas-do-financeiro', () => contasDoFinanceiro());
  const categorias = useCarregar('categorias-do-financeiro', () => categoriasDoFinanceiro());
  const [lancamento, setLancamento] = useState<LancamentoResponse | 'novo' | null>(null);
  const [acaoDeConta, setAcaoDeConta] = useState<'nova' | 'transferir' | null>(null);
  const [vendoCategorias, setVendoCategorias] = useState(false);
  // `abertura` monta o Extrato de novo (busca e página zeradas); `mudancas` só faz o Extrato e o uso das categorias buscarem outra vez, também no
  // "Desfazer" do aviso, que dura 10 s e pode ser tocado noutra parte ou por cima da janela Categorias.
  const [extrato, setExtrato] = useState({ abertura: 0, mudancas: 0 });
  const mudou = () => setExtrato((e) => ({ ...e, mudancas: e.mudancas + 1 }));
  const verNoExtrato = (filtros: FiltrosDoExtrato) => {
    setVendoCategorias(false);
    // A janela devolve a entrada dela do histórico ao fechar: o endereço trocado antes disso voltaria ao que era.
    depoisDeFecharAsFolhas(() => {
      setExtrato((e) => ({ ...e, abertura: e.abertura + 1 }));
      router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco(filtros)));
    });
  };
  // Transferir pede duas contas: com menos, o botão não aparece.
  const poucas = contasParaEscolher(contas.dados?.contas ?? []).length < 2;

  const doLancamento = {
    podeAlterar, contas: contas.dados, categorias: categorias.dados ?? [], aberto: lancamento, aoAbrir: setLancamento,
    aoMudouAlgo: () => { contas.recarregar(); categorias.recarregar(); mudou(); },
  };

  return (
    <View style={estilos.coluna}>
      <View style={estilos.topo}>
        {/* Com o Repasse são cinco, que o segmento corta no celular: lá viram chips e quebram linha. */}
        {/* A linha própria dá a largura: sem ela a Escolha não encolhe e o último chip sai da tela. */}
        <View style={celular ? estilos.noCelular : null}>
          <Escolha descricao="Parte de Movimentações" chips={celular && partes.length > 4} opcoes={partes} valor={parte} aoMudar={(p) => router.setParams({ parte: p === 'extrato' ? undefined : p })} />
        </View>
        {parte !== 'resultado' && parte !== 'repasse' && (podeAlterar || parte === 'extrato') ? (
          <View style={[estilos.acoes, celular ? estilos.noCelular : null]}>
            {parte !== 'contas' ? (
              <>
                {parte === 'extrato' ? <Botao rotulo="Categorias" tipo="secundario" Icone={Tags} aoTocar={() => setVendoCategorias(true)} /> : null}
                {podeAlterar ? <Botao rotulo="Novo lançamento" Icone={Plus} aoTocar={() => setLancamento('novo')} /> : null}
              </>
            ) : (
              <>
                {poucas ? null : <Botao rotulo="Transferir" tipo="secundario" Icone={ArrowLeftRight} aoTocar={() => setAcaoDeConta('transferir')} />}
                {suporte ? null : <Botao rotulo="Nova conta" Icone={Plus} aoTocar={() => setAcaoDeConta('nova')} />}
              </>
            )}
          </View>
        ) : null}
      </View>
      {parte === 'contas' ? <ContasDoFinanceiro podeAlterar={podeAlterar} contas={contas} acao={acaoDeConta} aoMudarAcao={setAcaoDeConta} /> : null}
      {parte === 'extrato' ? <Extrato key={extrato.abertura} {...doLancamento} mudancas={extrato.mudancas} /> : null}
      {parte === 'pagar' ? <APagar {...doLancamento} /> : null}
      {parte === 'resultado' ? <ResultadoPorCategoria mudancas={extrato.mudancas} /> : null}
      {parte === 'repasse' ? <RepassePorMembro podeAlterar={podeAlterar} /> : null}
      {vendoCategorias ? (
        <FolhaDeCategorias podeAlterar={podeAlterar} categorias={categorias} aoFechar={() => setVendoCategorias(false)} aoVerNoExtrato={verNoExtrato}
          mudancas={extrato.mudancas} aoRenomear={mudou} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginLeft: 'auto' },
  noCelular: { marginLeft: 0, flexBasis: '100%' },
});
