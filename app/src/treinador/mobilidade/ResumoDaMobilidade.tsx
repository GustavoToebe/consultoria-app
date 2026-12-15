import { Eye, LayoutList, PersonStanding } from 'lucide-react-native';
import { useState } from 'react';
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
import { LinhaDeContagens, type Contagem } from '../plano/SeloContagem';

/** Quantas pendências aparecem listadas; o resto fica atrás do "Mostrar mais N" (como os pontos do Resumo da sessão do treino). */
const PENDENCIAS_VISIVEIS = 5;

interface Props {
  conteudo: ConteudoMobilidade;
  /** "Publicado v1 · sem alterações" (só o plano do aluno tem versão). */
  situacao?: string;
  /** Tocar numa pendência leva à seção e abre o item dela. Sem ele (a visualização, onde nada se corrige), as pendências não aparecem. */
  aoAbrirPendencia?: (p: PendenciaDaMobilidade) => void;
  /** Sem ele (a prévia do aluno já está ao vivo na coluna ao lado, na ultralarga), o botão "Ver como o aluno vê" não aparece. */
  aoVerComoAluno?: () => void;
  /**
   * Abaixo da faixa larga (sem a 3ª coluna) e no celular: uma faixa acima das seções, com os totais, as pendências e o
   * "Ver como o aluno vê" à vista e os números e as barras recolhidos (o desenho compacto do Resumo da sessão do treino).
   */
  compacto?: boolean;
  /** Sem seções e itens (15/12), que o título "Seções" já mostra: ficam os vídeos ("X de N") e as barras. */
  semTotais?: boolean;
  /** Na coluna estreita da direita: os números um embaixo do outro, as barras embaixo deles. */
  naColuna?: boolean;
}

/** "3 seções" e "10 itens" em dois selos (10/12): o texto e a ordem do `textoDosTotais`. O título "Seções" e o Resumo usam. */
export function contagensDaMobilidade(secoes: number, itens: number): Contagem[] {
  const [s, i] = textoDosTotais(secoes, itens).split(' · ');
  return [
    { texto: s, Icone: LayoutList, cor: 'AZUL' },
    { texto: i, Icone: PersonStanding, cor: 'CIANO' },
  ];
}

/**
 * Resumo do editor de mobilidade (receita do treino, 30/11), a coluna fixa da direita: "3 seções · 10 itens", os números em
 * cartões pequenos e neutros (Seções, Itens, Com vídeo: número não é sinal, sem cor), as barras de itens por seção (cor de
 * identificação, a mesma das barras do treino) e as pendências em âmbar (aviso; o que trava o salvar fica vermelho no
 * próprio item). "Ver como o aluno vê" abre o modelo inteiro no painel lateral.
 */
export function ResumoDaMobilidade({ conteudo, situacao, aoAbrirPendencia, aoVerComoAluno, compacto, semTotais = false, naColuna = !semTotais }: Props) {
  const r = resumoDaMobilidade(conteudo);
  // 11/12: os totais em selos, os mesmos do título "Seções" (como o Resumo da sessão do treino).
  const totais = <LinhaDeContagens rotulo="Totais da mobilidade" contagens={contagensDaMobilidade(r.secoes, r.itens)} />;
  const ver = aoVerComoAluno ? <Botao rotulo="Ver como o aluno vê" tipo="secundario" Icone={Eye} aoTocar={aoVerComoAluno} /> : null;
  const pendencias = aoAbrirPendencia && r.pendencias.length ? <Pendencias pendencias={r.pendencias} aoAbrir={aoAbrirPendencia} emGrade={compacto} /> : null;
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
      {semTotais && !situacao ? null : <View style={estilos.textos}>{semTotais ? null : totais}{situacao ? <Texto variante="pequeno" numerico>{situacao}</Texto> : null}</View>}
      {pendencias}
      <Detalhe resumo={r} coluna={naColuna} semTotais={semTotais} />
      {ver}
    </View>
  );
}

/**
 * Caixa âmbar: aviso, não erro. Cada pendência é um botão que abre o item (ou a seção vazia). Na faixa compacta (sem a 3ª
 * coluna) elas vão em grade, lado a lado quando cabem (01/12: uma por linha, seis pendências enchiam a primeira tela em 1366 e
 * empurravam a seção para baixo); na coluna de 320, uma por linha. Passadas as 5 primeiras, "Mostrar mais N" abre o resto
 * (antes, um "e mais N" sem saída).
 */
function Pendencias({ pendencias, aoAbrir, emGrade }: { pendencias: PendenciaDaMobilidade[]; aoAbrir: (p: PendenciaDaMobilidade) => void; emGrade?: boolean }) {
  const { cores } = useTema();
  const [todas, setTodas] = useState(false);
  const resto = pendencias.length - PENDENCIAS_VISIVEIS;
  const fundo = (s: Parameters<typeof sobre>[0]) => ({ backgroundColor: sobre(s) ? cores.sobre : 'transparent' });
  return (
    <Alerta tom="atencao" titulo={textoDasPendencias(pendencias.length)}>
      <View style={emGrade ? estilos.grade : null}>
        {(todas ? pendencias : pendencias.slice(0, PENDENCIAS_VISIVEIS)).map((p) => (
          <Pressable key={`${p.secaoUid}-${p.itemUid}-${p.tipo}`} accessibilityRole="button" accessibilityLabel={`Abrir: ${p.texto}`} onPress={() => aoAbrir(p)}
            style={(s) => [estilos.pendencia, emGrade ? estilos.pendenciaNaGrade : estilos.pendenciaNaLista, fundo(s)]}>
            <Texto variante="pequeno" cor={cores.texto}>{p.texto}</Texto>
          </Pressable>
        ))}
      </View>
      {resto > 0 ? (
        <Pressable accessibilityRole="button" aria-expanded={todas} accessibilityState={{ expanded: todas }} onPress={() => setTodas((t) => !t)}
          style={(s) => [estilos.pendencia, estilos.pendenciaNaLista, estilos.mostrarMais, fundo(s)]}>
          <Texto variante="pequeno" style={[estilos.semi, { color: cores.texto }]}>{todas ? 'Mostrar menos' : `Mostrar mais ${resto}`}</Texto>
        </Pressable>
      ) : null}
    </Alerta>
  );
}

function Detalhe({ resumo: r, coluna = false, semTotais = false }: { resumo: ReturnType<typeof resumoDaMobilidade>; coluna?: boolean; semTotais?: boolean }) {
  const { cores, identificacao } = useTema();
  const maior = Math.max(1, ...r.porSecao.map((s) => s.itens));
  const numeros: readonly (readonly [string, number | string])[] = semTotais ? [['Com vídeo', `${r.comVideo} de ${r.itens}`]] : [['Seções', r.secoes], ['Itens', r.itens], ['Com vídeo', r.comVideo]];
  return (
    // `colunasLivres` (15/12): o "Com vídeo" ao lado das barras acaba antes delas; a diferença fica no fim da coluna.
    <View style={[estilos.detalhe, coluna ? estilos.detalheEmColuna : null, { borderTopColor: cores.divisor }]} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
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
  // Alvo de 44 com o texto rente ao do título: na lista o recuo sai pela margem negativa; na grade, não (a margem negativa
  // desalinhava as colunas), então o fundo do hover fica dentro da célula.
  pendencia: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: 8, paddingHorizontal: espaco(0.75) },
  pendenciaNaLista: { marginHorizontal: -espaco(0.75) },
  grade: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(1), marginHorizontal: -espaco(0.75) },
  // Células de 320 sem crescer: as colunas ficam alinhadas (a última linha não estica); estreita, a célula encolhe e vira lista.
  pendenciaNaGrade: { flexBasis: 320, flexShrink: 1, minWidth: 0 },
  mostrarMais: { alignSelf: 'flex-start' },
  semi: { fontFamily: fontes.semi },
});
