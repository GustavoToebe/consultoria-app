import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, LARGURA_MENU_LATERAL, RAIO, espaco } from '../../tema/tokens';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Selo, type TipoSelo } from '../../ui/Selo';

export interface ItemDoCelular {
  titulo: string;
  detalhe?: string;
  selo?: { texto: string; tipo: TipoSelo };
  /** Conteúdo abaixo do detalhe (ex.: o tipo do lançamento com ícone); o leitor de tela usa o `rotuloDaLinha`. */
  extra?: ReactNode;
}

/**
 * Lista do financeiro: tabela no PC (cabeçalho e colunas) e, no celular, uma fila de `ItemDeLista` (o cartão inteiro é
 * o toque). Toda linha abre o registro. `inicio` (a caixa de marcar do lote) e `fim` (o ⋯ das ações da linha) ficam ao
 * lado do toque da linha, nunca dentro dele (botão dentro de botão some para o leitor de tela). `selecionada` (D18, as
 * Cobranças marcadas): fundo suave na cor de ação e a borda esquerda cheia; a caixa marcada continua dizendo o estado.
 */
export function ListaOuTabela<T>({ rotulo, linhas, chave, colunas, item, aoTocar, rotuloDaLinha, larguraMinima = 760, inicio, fim, selecionada, vao, alinharLinhas }: {
  rotulo: string;
  linhas: readonly T[];
  chave: (linha: T) => string;
  colunas: ColunaDaTabela<T>[];
  item: (linha: T) => ItemDoCelular;
  aoTocar: (linha: T) => void;
  rotuloDaLinha: (linha: T) => string;
  larguraMinima?: number;
  inicio?: (linha: T) => ReactNode;
  fim?: (linha: T) => ReactNode;
  selecionada?: (linha: T) => boolean;
  /** Espaço entre as colunas da tabela (`Tabela.vao`). */
  vao?: number;
  /** Linhas de duas alturas alinhadas pelo topo do texto (`Tabela.alinharLinhas`). */
  alinharLinhas?: 'centro' | 'topo';
}) {
  const { width } = useWindowDimensions();
  const { cores } = useTema();
  if (width < LARGURA_MENU_LATERAL) {
    return (
      <View accessibilityRole="list" accessibilityLabel={rotulo} style={{ gap: espaco(1) }}>
        {linhas.map((l) => {
          const i = item(l);
          const comLados = !!(inicio || fim || selecionada);
          // Com a caixa e o ⋯ dos lados, o selo desce para baixo do texto: ao lado, ele apertaria o nome e o valor (que quebrava no meio).
          const linha = (
            <ItemDeLista key={chave(l)} titulo={i.titulo} detalhe={i.detalhe} numerico selo={comLados ? undefined : i.selo} aoTocar={() => aoTocar(l)} rotulo={rotuloDaLinha(l)}>
              {i.extra}
              {comLados && i.selo ? <View style={estilos.seloAbaixo}><Selo texto={i.selo.texto} tipo={i.selo.tipo} /></View> : null}
            </ItemDeLista>
          );
          if (!comLados) return linha;
          const marcada = !!selecionada?.(l);
          return (
            <View key={chave(l)} style={[estilos.comLados, selecionada ? estilos.comMarca : null, marcada ? { backgroundColor: cores.acaoSuave, borderLeftColor: cores.acao } : null]}>
              {inicio ? <View style={estilos.lado}>{inicio(l)}</View> : null}
              <View style={estilos.resto}>{linha}</View>
              {fim ? <View style={estilos.lado}>{fim(l)}</View> : null}
            </View>
          );
        })}
      </View>
    );
  }
  return <Tabela rotulo={rotulo} larguraMinima={larguraMinima} linhas={linhas} chave={chave} colunas={colunas}
    aoTocarLinha={aoTocar} rotuloDaLinha={rotuloDaLinha} inicio={inicio} fim={fim} selecionada={selecionada} vao={vao} alinharLinhas={alinharLinhas} />;
}

const estilos = StyleSheet.create({
  comLados: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  // Toda linha leva a borda esquerda (transparente na não marcada), para os cartões não andarem 3 px ao marcar.
  comMarca: { borderLeftWidth: 3, borderLeftColor: 'transparent', borderRadius: RAIO, padding: espaco(0.5) },
  // A caixa e o ⋯ de 44 px; sem eles (cobrança que não entra no lote, paga sem ação) o espaço fica, para os cartões não desalinharem.
  lado: { width: ALVO_TOQUE, flexShrink: 0 },
  resto: { flex: 1, minWidth: 0 },
  seloAbaixo: { flexDirection: 'row', marginTop: 2 },
});
