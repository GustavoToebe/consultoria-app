import { Eye } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco, LARGURA_FOLHA_LARGA } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { Folha } from '../../../ui/Folha';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import type { BlocoDaExplicacao } from './explicacoes';

export const COMO_FUNCIONA = 'Como funciona';

/** Colunas dos cartões pela largura medida: ao lado da lista de Configurações, em 1280 px, sobram ~700. */
export const emDuas = (largura: number): number => (largura >= 600 ? 2 : 1);
export const emTres = (largura: number): number => (largura >= 960 ? 3 : emDuas(largura));

const SeloDeExemplo = () => <Selo texto="Exemplo" pilula Icone={Eye} />;

/** Um bloco como cartão da página, com a altura da linha da `Grade`. */
export function CartaoDaExplicacao({ bloco, rodape }: { bloco: BlocoDaExplicacao; rodape?: ReactNode }) {
  return <Cartao titulo={bloco.titulo} acoes={bloco.exemplo ? <SeloDeExemplo /> : undefined} rodape={rodape} style={estilos.cresce}>{bloco.conteudo}</Cartao>;
}

/** A mesma explicação depois que a aba tem conteúdo. */
export function FolhaComoFunciona({ aba, blocos, aoFechar, aoMostrarNaPagina, children }: {
  aba: string; blocos: readonly BlocoDaExplicacao[]; aoFechar: () => void;
  /** Só com o cartão do topo recolhido: traz ele de volta. */
  aoMostrarNaPagina?: () => void;
  /** Os três blocos do topo, quando eles não estão na página. */
  children?: ReactNode;
}) {
  return (
    <Folha visivel titulo={COMO_FUNCIONA} subtitulo={aba} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={aoFechar}
      rodape={aoMostrarNaPagina ? <Botao rotulo="Mostrar na página" tipo="secundario" aoTocar={aoMostrarNaPagina} /> : undefined}>
      <View style={estilos.folha}>
        {children}
        {blocos.map((b) => (
          <View key={b.titulo} role="group" aria-label={b.titulo} style={estilos.secao}>
            {b.titulo === COMO_FUNCIONA ? null : <View style={estilos.topo}><Texto variante="bloco" nivel={3} style={estilos.titulo}>{b.titulo}</Texto>{b.exemplo ? <SeloDeExemplo /> : null}</View>}
            {b.conteudo}
          </View>
        ))}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  cresce: { flexGrow: 1 },
  folha: { gap: espaco(4) },
  secao: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  titulo: { flexShrink: 1 },
});
