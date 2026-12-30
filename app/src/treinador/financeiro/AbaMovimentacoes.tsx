import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, Plus, Tags } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { LancamentoResponse } from '../../api/financeiroTipos';
import { categoriasDoFinanceiro, contasDoFinanceiro } from '../../api/rotas';
import { contasParaEscolher } from '../../dominio/movimentacoes';
import { espaco, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Escolha } from '../../ui/Escolha';
import { useCarregar } from '../../ui/useCarregar';
import { APagar } from './APagar';
import { ContasDoFinanceiro } from './ContasDoFinanceiro';
import { Extrato } from './Extrato';
import { FolhaDeCategorias } from './FolhaDeCategorias';

type Parte = 'extrato' | 'pagar' | 'contas';
const PARTES: { valor: Parte; rotulo: string }[] = [
  { valor: 'extrato', rotulo: 'Extrato' },
  { valor: 'pagar', rotulo: 'A pagar' },
  { valor: 'contas', rotulo: 'Contas' },
];

/**
 * Movimentações (a aba que se chamava Lançamentos; o endereço continua `?aba=lancamentos`): o Extrato, o A pagar (`?parte=pagar`) e
 * as Contas (`?parte=contas`). Contas e categorias são buscadas uma vez aqui e servem às três. Fechada para "só os próprios alunos".
 */
export function AbaMovimentacoes({ podeAlterar }: { podeAlterar: boolean }) {
  const { parte: pedida } = useLocalSearchParams<{ parte?: string }>();
  const parte: Parte = PARTES.find((p) => p.valor === pedida)?.valor ?? 'extrato';
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const contas = useCarregar('contas-do-financeiro', () => contasDoFinanceiro());
  const categorias = useCarregar('categorias-do-financeiro', () => categoriasDoFinanceiro());
  const [lancamento, setLancamento] = useState<LancamentoResponse | 'novo' | null>(null);
  const [acaoDeConta, setAcaoDeConta] = useState<'nova' | 'transferir' | null>(null);
  const [vendoCategorias, setVendoCategorias] = useState(false);
  // Transferir pede duas contas: com menos, o botão não aparece.
  const poucas = contasParaEscolher(contas.dados?.contas ?? []).length < 2;

  const doLancamento = {
    podeAlterar, contas: contas.dados, categorias: categorias.dados ?? [], aberto: lancamento, aoAbrir: setLancamento,
    aoMudouAlgo: () => { contas.recarregar(); categorias.recarregar(); },
  };

  return (
    <View style={estilos.coluna}>
      <View style={estilos.topo}>
        <Escolha descricao="Parte de Movimentações" opcoes={PARTES} valor={parte} aoMudar={(p) => router.setParams({ parte: p === 'extrato' ? undefined : p })} />
        {podeAlterar ? (
          <View style={[estilos.acoes, celular ? estilos.noCelular : null]}>
            {parte !== 'contas' ? (
              <>
                {parte === 'extrato' ? <Botao rotulo="Categorias" tipo="secundario" Icone={Tags} aoTocar={() => setVendoCategorias(true)} /> : null}
                <Botao rotulo="Novo lançamento" Icone={Plus} aoTocar={() => setLancamento('novo')} />
              </>
            ) : (
              <>
                {poucas ? null : <Botao rotulo="Transferir" tipo="secundario" Icone={ArrowLeftRight} aoTocar={() => setAcaoDeConta('transferir')} />}
                <Botao rotulo="Nova conta" Icone={Plus} aoTocar={() => setAcaoDeConta('nova')} />
              </>
            )}
          </View>
        ) : null}
      </View>
      {parte === 'contas' ? <ContasDoFinanceiro podeAlterar={podeAlterar} contas={contas} acao={acaoDeConta} aoMudarAcao={setAcaoDeConta} /> : null}
      {parte === 'extrato' ? <Extrato {...doLancamento} /> : null}
      {parte === 'pagar' ? <APagar {...doLancamento} /> : null}
      {vendoCategorias ? <FolhaDeCategorias categorias={categorias} aoFechar={() => setVendoCategorias(false)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginLeft: 'auto' },
  noCelular: { marginLeft: 0, flexBasis: '100%' },
});
