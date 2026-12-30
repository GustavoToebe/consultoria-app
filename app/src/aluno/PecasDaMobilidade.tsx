import { Check, MessageSquare, Play } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ConteudoMobilidadeApi } from '../api/tipos';
import { itemParaTela } from '../dominio/mobilidade';
import { contagemDaSecao, secaoCompleta } from '../dominio/mobilidadeFeita';
import { nomeDoBloco, textoDosFeitos } from '../dominio/mobilidadePassoAPasso';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, LARGURA_TEXTO_CORRIDO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CabecalhoDeGrupo } from '../ui/CabecalhoDeGrupo';
import { Cartao } from '../ui/Cartao';
import { IconeBotao } from '../ui/IconeBotao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { coresDoFeito } from './coresDoFeito';
import { LinhaQueAbre } from './mobilidade/LinhaQueAbre';
import { ComecoDoRecado, RecadoDoTreinador } from './RecadoDoTreinador';

export type SecaoDaMobilidade = ConteudoMobilidadeApi['secoes'][number];
type Item = SecaoDaMobilidade['itens'][number];

/**
 * Um bloco da mobilidade como o aluno vê (28/12): a faixa com "0 de 4 feitos" e "Marcar todos", e cada item numa linha com o
 * nome (que abre o passo a passo nele), a dose numa pílula, a observação do treinador, o botão do vídeo (só se houver) e a
 * caixa de marcar. Usada pela tela do aluno e, só com `secao` e `aoVerVideo`, pela prévia e pela leitura do treinador
 * (`treinador/mobilidade`), para nunca divergirem.
 *
 * Com `feitos`, a linha feita fica verde, tenha sido marcada agora ou antes (decisão de 28/12, só na mobilidade: troca a regra
 * do recém-marcado). O bloco completo vira uma linha com o ✓, que abre no toque (`aberto`, `aoAlternar`). A cor nunca fala
 * sozinha: o ✓ e a contagem dizem o mesmo em texto.
 */
export function CartaoDaSecaoDaMobilidade({ secao, aoVerVideo, feitos, marcar, aoAbrirItem, aoMarcarTodos, aberto = true, aoAlternar, tituloDaObservacao }: {
  secao: SecaoDaMobilidade;
  aoVerVideo: (url: string, nome: string) => void;
  /** Itens feitos no dia aberto (só na mobilidade vigente, com dia para marcar). */
  feitos?: ReadonlySet<string>;
  /** A caixa de cada item; `completaOBloco`: marcar este item conclui o bloco (a vibração de "último"). */
  marcar?: (item: Item, completaOBloco: boolean) => ReactNode;
  /** Tocar no nome do item. */
  aoAbrirItem?: (item: Item) => void;
  aoMarcarTodos?: () => void;
  /** Bloco completo: mostra os itens ou só a linha do bloco. */
  aberto?: boolean;
  aoAlternar?: () => void;
  /** Na leitura do próprio treinador: "Do seu treinador" só vale para o aluno (e na prévia do que ele vê). */
  tituloDaObservacao?: string;
}) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const contagem = feitos ? contagemDaSecao(secao, feitos) : null;
  const completo = feitos ? secaoCompleta(secao, feitos) : false;
  const verde = coresDoFeito(cores, 'tudo');
  const titulo = nomeDoBloco(secao);
  const total = secao.itens.length;
  const resumo = contagem ? textoDosFeitos(contagem) : `${total} ${total === 1 ? 'item' : 'itens'}`;
  // As linhas vão de borda a borda do cartão: o corpo do `Cartao` tem este recuo.
  const recuo = espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  const linha = (item: Item, indice: number) => {
    const i = itemParaTela(item);
    const feito = !!feitos?.has(item.uid);
    const nome = <Texto numerico style={estilos.nome}>{`${indice + 1}. `}<Texto numerico style={estilos.nome}>{i.nome}</Texto></Texto>;
    return (
      <View key={item.uid} testID={`mobilidade-item-${item.uid}`}
        style={[estilos.bloco, { paddingHorizontal: recuo, borderTopColor: cores.divisor, borderTopWidth: indice ? 1 : 0, backgroundColor: feito ? verde.fundo : 'transparent' }]}>
        <View style={estilos.linha}>
          <View style={estilos.item}>
            {aoAbrirItem ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${i.nome} no passo a passo`} onPress={() => aoAbrirItem(item)}
                style={(estado) => [estilos.abrir, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>{nome}</Pressable>
            ) : nome}
            {item.prescricao?.trim() ? (
              <View style={[estilos.pilula, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
                <Texto numerico>{i.prescricao}</Texto>
              </View>
            ) : null}
          </View>
          {i.video ? <IconeBotao Icone={Play} rotulo={`Ver vídeo de ${i.nome}`} moldura aoTocar={() => aoVerVideo(i.video!, i.nome)} /> : null}
          {marcar?.(item, !!contagem && !feito && contagem.feitos === contagem.total - 1)}
        </View>
        <RecadoDoTreinador texto={i.observacao} titulo={tituloDaObservacao} />
      </View>
    );
  };
  return (
    <Cartao
      cabecalho={completo && aoAlternar ? (
        <LinhaQueAbre titulo={titulo} detalhe={resumo} aberta={aberto} aoAlternar={aoAlternar}
          inicio={<View style={[estilos.visto, { backgroundColor: verde.fundo }]}><Check size={18} color={verde.sinal} strokeWidth={3} /></View>} />
      ) : (
        <CabecalhoDeGrupo titulo={titulo} resumo={resumo} acoesJuntas
          acoes={aoMarcarTodos && total > 1 ? <Botao rotulo="Marcar todos" rotuloAcessivel={`Marcar todos de ${titulo}`} tipo="acao" tamanho="pequeno" aoTocar={aoMarcarTodos} /> : undefined} />
      )}>
      {completo && aoAlternar && !aberto ? null : <View style={{ margin: -recuo }}>{secao.itens.map(linha)}</View>}
    </Cartao>
  );
}

/**
 * As orientações do treinador numa linha que abre no toque, com o começo do texto à vista fechada (30/12); sem texto, nada. Sem `aoAlternar` (a prévia e a leitura do
 * treinador) o texto fica sempre à vista.
 */
export function CartaoDasOrientacoesDaMobilidade({ texto, aberta = true, aoAlternar }: { texto: string | null; aberta?: boolean; aoAlternar?: () => void }) {
  const { cores } = useTema();
  if (!texto?.trim()) return null;
  return (
    <Cartao cabecalho={<LinhaQueAbre titulo="Orientações do treinador" inicio={<MessageSquare size={20} color={cores.textoSuave} />} aberta={aberta} aoAlternar={aoAlternar} />}>
      <View style={estilos.orientacoes}>{aberta ? <Texto numerico style={estilos.corrido}>{texto}</Texto> : <ComecoDoRecado texto={texto} aoAbrir={aoAlternar} />}</View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1), paddingVertical: espaco(1.25) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  item: { flex: 1, minWidth: 0, gap: espaco(0.5), alignItems: 'flex-start' },
  nome: { fontFamily: fontes.semi, fontSize: 16 },
  // O alvo cresce para fora do texto, sem afastar a dose do nome.
  abrir: { minHeight: ALVO_TOQUE, justifyContent: 'center', borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.75), marginHorizontal: -espaco(0.75), marginBottom: -espaco(0.75) },
  pilula: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.25) },
  corrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  // Cola na linha do título: o recuo de cima do corpo do `Cartao` já separa o bastante.
  orientacoes: { marginTop: -espaco(1.5) },
  visto: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
