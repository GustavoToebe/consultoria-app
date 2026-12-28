import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { COLUNAS_DO_INICIO_LARGO, larguraDaFaixaDaAtualizacao } from '../../dominio/arranjoDoInicioLargo';
import { LARGURA_DO_APOIO, VAO_DA_PRINCIPAL } from '../../dominio/arranjoPrincipalComApoio';
import { duasColunasCom } from '../../dominio/grade';
import type { ProximaAtualizacao } from '../../dominio/proximaAtualizacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAvisoDoContrato } from '../contratos/useAvisoDoContrato';
import { avisoDaAtualizacao } from './avisoDaAtualizacao';
import { CartaoDeAviso, type Aviso } from './CartaoDeAviso';
import { useArranjoDoInicio } from './useArranjoDoInicio';
import { useAvisoDeAtualizacaoDoApp } from './useAvisoDeAtualizacaoDoApp';
import { useAvisoDePlanoNovo } from './useAvisoDePlanoNovo';
import { useAvisoDoRanking } from './useAvisoDoRanking';

/** Largura em que o cartão fica como no celular estreito; com o texto maior, cresce junto (senão, um embaixo do outro). */
const MINIMO_DO_AVISO = 300;

/**
 * Os avisos do topo do Início (`CartaoDeAviso`), primeiro o que pede ação do aluno, depois as novidades: aviso novo entra
 * nesta lista. Sem nenhum, nada é montado (nem o vão da `Tela`). No celular, um embaixo do outro; no tablet, dois por linha
 * quando cabem; no computador, nas colunas dos blocos de baixo (`useArranjoDoInicio`), sem passar delas. Na mesma linha todos
 * têm a mesma altura; empilhados, os que pedem ação têm a do maior cabeçalho.
 */
export function AvisosDoInicio({ proxima, planoNovo, emTreino }: {
  proxima: ProximaAtualizacao | null;
  planoNovo: Parameters<typeof useAvisoDePlanoNovo>[0];
  emTreino: boolean;
}) {
  const contrato = useAvisoDoContrato();
  const plano = useAvisoDePlanoNovo(planoNovo);
  const ranking = useAvisoDoRanking();
  const app = useAvisoDeAtualizacaoDoApp(emTreino);
  const { arranjo, largura, aoMedir } = useArranjoDoInicio();
  const { fatorTexto } = useTema();
  const [alturas, setAlturas] = useState<Record<string, number>>({});

  const avisos = [contrato, proxima && avisoDaAtualizacao(proxima), plano, ranking, app].filter((a): a is Aviso => !!a);
  if (avisos.length === 0) return null;

  const comum = arranjo === 'comum';
  const colunas = comum ? duasColunasCom(MINIMO_DO_AVISO * fatorTexto, espaco(2))(largura) : arranjo === 'duas' ? 2 : COLUNAS_DO_INICIO_LARGO;
  const linhas = Array.from({ length: Math.ceil(avisos.length / colunas) }, (_, i) => avisos.slice(i * colunas, (i + 1) * colunas));
  const alturaDoCabecalho = Math.max(0, ...avisos.map((a) => (a.acao ? alturas[a.testID] ?? 0 : 0)));
  const medir = (testID: string) => (altura: number) => setAlturas((atual) => (atual[testID] === altura ? atual : { ...atual, [testID]: altura }));
  return (
    <View testID="avisos-do-inicio" onLayout={aoMedir} style={estilos.pilha}>
      {arranjo ? linhas.map((linha, i) => (
        <View key={i} style={[estilos.linha, { gap: comum ? espaco(2) : VAO_DA_PRINCIPAL }]}>
          {linha.map((a, j) => (
            <View key={a.testID} style={arranjo === 'comum' ? estilos.divide : { width: arranjo === 'duas' && j === 1 ? LARGURA_DO_APOIO : larguraDaFaixaDaAtualizacao(arranjo, largura) }}>
              <CartaoDeAviso {...a} alturaDoCabecalho={a.acao ? alturaDoCabecalho : undefined} aoMedirCabecalho={medir(a.testID)} />
            </View>
          ))}
        </View>
      )) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'stretch' },
  divide: { flex: 1, minWidth: 0 },
});
