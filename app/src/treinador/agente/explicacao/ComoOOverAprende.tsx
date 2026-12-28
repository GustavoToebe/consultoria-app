import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ABAS_DO_OVER, COMO_O_OVER_APRENDE } from '../../../ajuda/conteudo';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Cartao } from '../../../ui/Cartao';
import { Grade } from '../../../ui/Grade';
import { coresDaSelecao } from '../../../ui/selecao';
import { sobre } from '../../../ui/sobre';
import { Texto } from '../../../ui/Texto';

export type AbaDoOver = (typeof ABAS_DO_OVER)[number]['aba'];
/** A situação real de cada aba; a que não carregou fica sem ela. */
export type SituacaoDasAbas = Readonly<Record<AbaDoOver, string | undefined>>;

export interface BlocosDasAbasProps { ativa: AbaDoOver; situacao: SituacaoDasAbas; aoAbrir: (aba: AbaDoOver) => void }

/** Um bloco por aba: o que ela é e como está. O da aba aberta fica marcado; os outros a abrem. */
export function BlocosDasAbas({ ativa, situacao, aoAbrir }: BlocosDasAbasProps) {
  const { cores } = useTema();
  return (
    <Grade colunas={(largura) => (largura >= 560 ? 3 : 1)}>
      {ABAS_DO_OVER.map(({ aba, titulo, antes, forte, detalhe }, i) => {
        const escolhido = aba === ativa;
        const selecao = coresDaSelecao(cores, escolhido);
        const nome = `${i + 1}. ${titulo}`;
        return (
          <Pressable key={aba} accessibilityRole="button" aria-current={escolhido || undefined} onPress={() => { if (!escolhido) aoAbrir(aba); }}
            accessibilityLabel={[nome, situacao[aba], `${antes} ${forte}`, detalhe].filter(Boolean).join('. ')}
            style={(estado) => [estilos.bloco, { backgroundColor: sobre(estado) ? cores.sobre : selecao.fundo, borderColor: escolhido ? selecao.borda : cores.divisor }]}>
            <View style={estilos.linha}>
              <Texto style={estilos.forte}>{nome}</Texto>
              {situacao[aba] ? <Texto variante="pequeno" numerico>{situacao[aba]}</Texto> : null}
            </View>
            <Texto variante="suave" cor={cores.texto}>{antes} <Texto variante="suave" cor={cores.texto} style={estilos.forte}>{forte}</Texto></Texto>
            <Texto variante="pequeno">{detalhe}</Texto>
          </Pressable>
        );
      })}
    </Grade>
  );
}

/** O cartão do topo das três abas (28/12); "Entendi" o recolhe. */
export function ComoOOverAprende({ aoRecolher, acao, ...blocos }: BlocosDasAbasProps & { aoRecolher: () => void; acao?: ReactNode }) {
  return (
    <Cartao titulo={COMO_O_OVER_APRENDE} acoes={<>{acao}<Botao rotulo="Entendi" rotuloAcessivel={`Entendi: recolher ${COMO_O_OVER_APRENDE}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={aoRecolher} /></>}>
      <BlocosDasAbas {...blocos} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  bloco: { flexGrow: 1, gap: espaco(0.5), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  // A situação cai para baixo do nome quando não cabe ao lado.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1) },
  forte: { fontFamily: fontes.semi },
});
