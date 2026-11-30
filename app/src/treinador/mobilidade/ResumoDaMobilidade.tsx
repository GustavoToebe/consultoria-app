import { Eye } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ConteudoMobilidade } from '../../dominio/mobilidade';
import { type PendenciaDaMobilidade, resumoDaMobilidade, textoDasPendencias, textoDosTotais } from '../../dominio/resumoDaMobilidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Quantas pendências aparecem listadas; o resto vira "e mais N" (como os pontos do Resumo da sessão do treino). */
const PENDENCIAS_VISIVEIS = 5;

interface Props {
  conteudo: ConteudoMobilidade;
  /** "Publicado v1 · sem alterações" (só o plano do aluno tem versão). */
  situacao?: string;
  /** Tocar numa pendência leva à seção e abre o item dela. */
  aoAbrirPendencia: (p: PendenciaDaMobilidade) => void;
  aoVerComoAluno: () => void;
  /**
   * Abaixo da faixa larga (sem a 3ª coluna) e no celular: uma faixa acima das seções, com os totais, as pendências e o
   * "Ver como o aluno vê" à vista e os números e as barras recolhidos (o desenho compacto do Resumo da sessão do treino).
   */
  compacto?: boolean;
}

/**
 * Resumo do editor de mobilidade (receita do treino, 30/11), a coluna fixa da direita: "3 seções · 10 itens", os números em
 * cartões pequenos e neutros (Seções, Itens, Com vídeo: número não é sinal, sem cor), as barras de itens por seção (cor de
 * identificação, a mesma das barras do treino) e as pendências em âmbar (aviso; o que trava o salvar fica vermelho no
 * próprio item). "Ver como o aluno vê" abre o modelo inteiro no painel lateral.
 */
export function ResumoDaMobilidade({ conteudo, situacao, aoAbrirPendencia, aoVerComoAluno, compacto }: Props) {
  const r = resumoDaMobilidade(conteudo);
  const totais = <Texto variante="suave" numerico>{textoDosTotais(r.secoes, r.itens)}</Texto>;
  const ver = <Botao rotulo="Ver como o aluno vê" tipo="secundario" Icone={Eye} aoTocar={aoVerComoAluno} />;
  const pendencias = r.pendencias.length ? <Pendencias pendencias={r.pendencias} aoAbrir={aoAbrirPendencia} /> : null;
  if (compacto) {
    return (
      <View style={estilos.resumo} testID="faixa-resumo-mobilidade">
        <View style={estilos.linhaCompacta}>
          <View style={estilos.textos}>{totais}{situacao ? <Texto variante="pequeno" numerico>{situacao}</Texto> : null}</View>
          {ver}
        </View>
        {pendencias}
        <SecaoRecolhivel titulo="Números e itens por seção" nivel={3}>
          <Detalhe resumo={r} />
        </SecaoRecolhivel>
      </View>
    );
  }
  return (
    <View style={estilos.resumo}>
      <View style={estilos.textos}>{totais}{situacao ? <Texto variante="pequeno" numerico>{situacao}</Texto> : null}</View>
      {pendencias}
      <Detalhe resumo={r} coluna />
      {ver}
    </View>
  );
}

/** Caixa âmbar: aviso, não erro. Cada pendência é um botão que abre o item (ou a seção vazia). */
function Pendencias({ pendencias, aoAbrir }: { pendencias: PendenciaDaMobilidade[]; aoAbrir: (p: PendenciaDaMobilidade) => void }) {
  const { cores } = useTema();
  const resto = pendencias.length - PENDENCIAS_VISIVEIS;
  return (
    <Alerta tom="atencao" titulo={textoDasPendencias(pendencias.length)}>
      <View>
        {pendencias.slice(0, PENDENCIAS_VISIVEIS).map((p) => (
          <Pressable key={`${p.secaoUid}-${p.itemUid}-${p.tipo}`} accessibilityRole="button" accessibilityLabel={`Abrir: ${p.texto}`} onPress={() => aoAbrir(p)}
            style={(s) => [estilos.pendencia, { backgroundColor: sobre(s) ? cores.sobre : 'transparent' }]}>
            <Texto variante="pequeno" cor={cores.texto}>{p.texto}</Texto>
          </Pressable>
        ))}
        {resto > 0 ? <Texto variante="pequeno" cor={cores.texto}>{`e mais ${resto}`}</Texto> : null}
      </View>
    </Alerta>
  );
}

function Detalhe({ resumo: r, coluna = false }: { resumo: ReturnType<typeof resumoDaMobilidade>; coluna?: boolean }) {
  const { cores, identificacao } = useTema();
  const maior = Math.max(1, ...r.porSecao.map((s) => s.itens));
  const numeros = [['Seções', r.secoes], ['Itens', r.itens], ['Com vídeo', r.comVideo]] as const;
  return (
    <View style={[estilos.detalhe, coluna ? estilos.detalheEmColuna : null, { borderTopColor: cores.divisor }]}>
      <View style={[estilos.numeros, coluna ? null : estilos.parte]}>
        {numeros.map(([nome, n]) => (
          <View key={nome} accessible accessibilityLabel={`${nome}: ${n}`}
            style={[estilos.numero, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
            <Texto variante="pequeno" numberOfLines={1}>{nome}</Texto>
            <Texto numerico style={estilos.valorGrande}>{n}</Texto>
          </View>
        ))}
      </View>
      <View style={[estilos.barras, coluna ? null : estilos.parte]}>
        <Texto variante="rotulo" cor="suave">Itens por seção</Texto>
        {r.porSecao.length ? r.porSecao.map((s) => (
          <View key={s.uid} style={estilos.barra} accessible accessibilityLabel={`${s.titulo}: ${s.itens}`}>
            <Texto variante="pequeno" cor="suave" numberOfLines={1} style={estilos.nomeDaSecao}>{s.titulo}</Texto>
            <View style={[estilos.trilho, { backgroundColor: cores.superficie2 }]}>
              <View style={[estilos.preenchido, { width: `${(s.itens / maior) * 100}%`, backgroundColor: identificacao.CIANO.cor }]} />
            </View>
            <Texto numerico style={estilos.valor}>{s.itens}</Texto>
          </View>
        )) : <Texto variante="suave">—</Texto>}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  resumo: { gap: espaco(1.5) },
  textos: { gap: 2, flexShrink: 1 },
  linhaCompacta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  detalhe: { borderTopWidth: 1, paddingTop: espaco(1.5), flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3) },
  detalheEmColuna: { flexDirection: 'column', flexWrap: 'nowrap', gap: espaco(2) },
  parte: { flexGrow: 1, flexBasis: 300, minWidth: 0 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  numero: { flexGrow: 1, flexBasis: 80, minWidth: 72, borderWidth: 1, borderRadius: 12, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25), gap: 2 },
  valorGrande: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  barras: { gap: espaco(1) },
  barra: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25) },
  nomeDaSecao: { width: 96 },
  trilho: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  preenchido: { height: 6, borderRadius: 3 },
  valor: { fontFamily: fontes.semi, minWidth: 18, textAlign: 'right' },
  pendencia: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: 8, paddingHorizontal: espaco(0.75), marginHorizontal: -espaco(0.75) },
});
