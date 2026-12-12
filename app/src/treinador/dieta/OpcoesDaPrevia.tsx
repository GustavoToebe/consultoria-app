import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConteudoDieta } from '../../api/tipos';
import { nomeDaOpcao } from '../../dominio/dieta';
import { escolhasDaLista, type EscolhasDeOpcao } from '../../dominio/listaDeCompras';
import { espaco } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

const EXPLICACAO = 'Nas refeições com mais de uma opção, escolha a que vai comprar. A lista soma só a opção escolhida de cada refeição; a primeira já vem marcada. A escolha vale só para esta prévia e o PDF.';

/**
 * "Opções das refeições" da prévia da lista de compras do treinador (12/12): a coluna da esquerda da folha. Um subtítulo
 * curto com o texto completo no ⓘ e, por refeição com mais de uma opção, o nome à esquerda e o segmento "Opção A | Opção B"
 * à direita, com o que a opção escolhida tem embaixo dele, em secundário. Sem refeição com escolha, nada (como antes). O
 * aluno e a folha do PDF da dieta seguem com `ui/ListaDeCompras.OpcoesDaLista`; o nome acessível de cada segmento é o
 * mesmo dela ("12:00 · Almoço").
 */
export function OpcoesDaPrevia({ conteudo, escolhas, aoMudar, aoMudarDica }: {
  conteudo: ConteudoDieta;
  escolhas: EscolhasDeOpcao;
  aoMudar: (escolhas: EscolhasDeOpcao) => void;
  /** O balão do ⓘ abriu ou fechou: quem põe a coluna ao lado da lista a sobe de camada, senão a lista pinta por cima. */
  aoMudarDica?: (aberto: boolean) => void;
}) {
  const [dicaAberta, setDicaAberta] = useState(false);
  const comEscolha = escolhasDaLista(conteudo);
  if (!comEscolha.length) return null;
  return (
    <View style={estilos.opcoes}>
      {/* Sobe de camada com o balão aberto: as linhas de baixo vêm depois no DOM e pintariam por cima dele. */}
      <View style={[estilos.cabecalho, dicaAberta && estilos.porCima]}>
        <Texto variante="bloco" nivel={3}>Opções das refeições</Texto>
        <View style={estilos.subtitulo}>
          <Texto variante="suave" style={estilos.encolhe}>Escolha a que entra na lista.</Texto>
          <DicaDeTexto rotulo="Sobre as opções das refeições" texto={EXPLICACAO} aoMudar={(aberto) => { setDicaAberta(aberto); aoMudarDica?.(aberto); }} />
        </View>
      </View>
      {comEscolha.map(({ refeicao: r, variacao }) => {
        const escolhida = r.opcoes.find((o) => o.uid === escolhas[r.uid]) ?? r.opcoes[0];
        const contexto = [variacao, r.horario].filter(Boolean).join(' · ');
        const resumo = escolhida?.itens.map((i) => i.nome.trim()).filter(Boolean).join(', ');
        return (
          <View key={r.uid} style={estilos.refeicao}>
            <View style={estilos.linha}>
              <View style={estilos.nome}>
                <Texto style={estilos.encolhe}>{r.nome || 'Refeição'}</Texto>
                {contexto ? <Texto variante="suave">{contexto}</Texto> : null}
              </View>
              <Escolha
                compacta
                descricao={`${contexto ? `${contexto} · ` : ''}${r.nome || 'Refeição'}`}
                opcoes={r.opcoes.map((o) => ({ valor: o.uid, rotulo: nomeDaOpcao(o.rotulo) }))}
                valor={escolhida?.uid ?? ''}
                aoMudar={(uid) => aoMudar({ ...escolhas, [r.uid]: uid })}
              />
            </View>
            {/* Na largura da linha, alinhado ao segmento: menos quebras que preso à largura dele. */}
            {resumo ? <Texto variante="suave" numberOfLines={2} style={estilos.resumo}>{resumo}</Texto> : null}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  opcoes: { gap: espaco(2) },
  cabecalho: { gap: espaco(0.5) },
  porCima: { zIndex: 10 },
  subtitulo: { flexDirection: 'row', alignItems: 'center', columnGap: espaco(0.5) },
  encolhe: { flexShrink: 1 },
  // Nome à esquerda e o segmento à direita, numa linha; sem espaço (texto grande), o segmento desce inteiro.
  refeicao: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  nome: { flexShrink: 1, flexBasis: 72, flexGrow: 1, minHeight: 44, justifyContent: 'center' },
  resumo: { textAlign: 'right' },
});
