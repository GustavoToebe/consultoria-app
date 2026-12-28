import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ConteudoMobilidadeApi } from '../../api/tipos';
import { contagemDaSecao, contagemDoDia } from '../../dominio/mobilidadeFeita';
import { nomeDoBloco, textoDoQueFaltou, textoDosFeitosNoDia, type PassoDaMobilidade } from '../../dominio/mobilidadePassoAPasso';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { FileiraDeDias } from './FileiraDeDias';

/**
 * O fim do passo a passo. Com tudo feito, "Mobilidade concluída", os últimos dias e cada bloco com a contagem; faltando algo,
 * "Faltaram 2" e o que ficou, com "Fazer os que faltam" e "Terminar assim": nunca diz "concluída" com item pendente.
 */
export function FimDaMobilidade({ conteudo, passos, data, hoje, datas, feitos, comAlgoFeito, temTreino, aoSair, aoFazerOsQueFaltam, aoVoltar, rodape }: {
  conteudo: ConteudoMobilidadeApi;
  passos: readonly PassoDaMobilidade[];
  data: string;
  hoje: string;
  datas: readonly string[];
  feitos: ReadonlySet<string>;
  comAlgoFeito: (data: string) => boolean;
  /** Tem treino hoje, ainda não concluído. */
  temTreino: boolean;
  /** "Ir para o treino" ou "Voltar ao início". */
  aoSair: () => void;
  aoFazerOsQueFaltam: () => void;
  /** De volta à lista. */
  aoVoltar: () => void;
  /** Os botões entram no rodapé fixo do passo a passo. */
  rodape: (botoes: ReactNode) => ReactNode;
}) {
  const { cores } = useTema();
  const faltam = passos.filter((p) => !feitos.has(p.uid));
  const concluida = faltam.length === 0;
  const dias = datas.filter(comAlgoFeito).length;
  return (
    <>
      <ScrollView style={estilos.area} contentContainerStyle={estilos.conteudo}>
        <View style={estilos.topo}>
          {concluida ? (
            <View aria-hidden style={[estilos.visto, { backgroundColor: cores.sucessoSuave, borderColor: cores.sucesso }]}>
              <Check size={48} color={cores.sucesso} strokeWidth={3} />
            </View>
          ) : null}
          <View accessibilityLiveRegion="polite" style={estilos.topo}>
            <Texto variante="titulo" nivel={1} style={estilos.centro}>{concluida ? 'Mobilidade concluída' : textoDoQueFaltou(faltam.length)}</Texto>
            <Texto variante="suave" numerico style={estilos.centro}>{textoDosFeitosNoDia(contagemDoDia(conteudo, feitos), data, hoje)}</Texto>
          </View>
        </View>
        {concluida ? (
          <>
            <Cartao>
              <View style={estilos.linha}>
                <Texto nivel={2} style={estilos.nome}>{datas.length === 7 && datas[6] === hoje ? 'Últimos 7 dias' : 'Dias desta mobilidade'}</Texto>
                <Texto variante="suave" numerico>{dias} {dias === 1 ? 'dia' : 'dias'} com mobilidade</Texto>
              </View>
              <FileiraDeDias datas={datas} hoje={hoje} comAlgoFeito={comAlgoFeito} />
            </Cartao>
            <Lista itens={conteudo.secoes.map((s) => { const c = contagemDaSecao(s, feitos); return { chave: s.uid, nome: nomeDoBloco(s), lado: `${c.feitos} de ${c.total}` }; })} />
          </>
        ) : <Lista itens={faltam.map((p) => ({ chave: p.uid, nome: p.nome, lado: p.dose }))} />}
      </ScrollView>
      {rodape(concluida ? (
        <>
          <Botao rotulo={temTreino ? 'Ir para o treino' : 'Voltar ao início'} tipo="acaoCheia" cheio aoTocar={aoSair} />
          <Botao rotulo="Voltar à mobilidade" tipo="secundario" cheio aoTocar={aoVoltar} />
        </>
      ) : (
        <>
          <Botao rotulo="Fazer os que faltam" tipo="acaoCheia" cheio aoTocar={aoFazerOsQueFaltam} />
          <Botao rotulo="Terminar assim" tipo="secundario" cheio aoTocar={aoVoltar} />
        </>
      ))}
    </>
  );
}

function Lista({ itens }: { itens: readonly { chave: string; nome: string; lado: string | null }[] }) {
  const { cores } = useTema();
  return (
    <Cartao>
      <View role="list" style={estilos.lista}>
        {itens.map((i, n) => (
          <View key={i.chave} role="listitem" style={[estilos.linha, estilos.linhaDaLista, { borderTopColor: cores.divisor, borderTopWidth: n ? 1 : 0 }]}>
            <Texto numerico style={estilos.item}>{i.nome}</Texto>
            {i.lado ? <Texto numerico style={estilos.nome}>{i.lado}</Texto> : null}
          </View>
        ))}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  area: { flex: 1 },
  conteudo: { flexGrow: 1, justifyContent: 'center', gap: espaco(2), width: '100%', maxWidth: 640, alignSelf: 'center', padding: espaco(2) },
  topo: { alignItems: 'center', gap: espaco(1) },
  centro: { textAlign: 'center' },
  visto: { width: 96, height: 96, borderRadius: 48, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(2) },
  nome: { fontFamily: fontes.semi },
  // O respiro das linhas já é o do cartão.
  lista: { marginVertical: -espaco(1.25) },
  linhaDaLista: { paddingVertical: espaco(1.25) },
  item: { flexShrink: 1 },
});
