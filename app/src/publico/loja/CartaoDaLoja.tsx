import { ExternalLink } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { PrecoFormatado } from '../../aluno/vitrine/CartaoDoItem';
import { ROTULO_DO_BOTAO, type ItemDaLojaParaMostrar } from '../../dominio/loja';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE, textoSobre } from '../../tema/tokens';
import { CupomDoProduto } from '../../ui/AcoesDoProduto';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FotoPublicaDoItem } from './FotoPublicaDoItem';

/** `hrefAttrs` é do react-native-web (vira `target`/`rel` do `<a>`); o tipo do React Native não o conhece. */
type PropsDeAncora = PressableProps & { href: string; hrefAttrs: { target: string; rel: string } };

/**
 * Um item da página pública: foto (quando há), nome, descrição, preço, cupom e "Comprar". O que aparece já vem decidido
 * por `itemDaLojaParaMostrar` (no celular, só foto, nome e descrição). `compacto` (a seção "Produtos e parceiros" do perfil do
 * profissional): miniatura ao lado do texto, sem moldura própria, título h3 e "Comprar" neutro.
 */
export function CartaoDaLoja({ codigo, item, cor, compacto }: {
  codigo: string; item: ItemDaLojaParaMostrar; cor?: string; compacto?: boolean;
}) {
  const { cores } = useTema();
  const textos = (
    <>
      <Texto variante="subtitulo" nivel={compacto ? 3 : 2}>{item.nome}</Texto>
      {item.descricao ? <Texto variante="suave" numberOfLines={compacto ? 3 : undefined}>{item.descricao}</Texto> : null}
      {item.preco ? <PrecoFormatado preco={item.preco} /> : null}
    </>
  );
  const acoes = (
    <>
      {item.cupom ? <CupomDoProduto uid={item.id} nome={item.nome} cupom={item.cupom} /> : null}
      {item.linkUrl ? <Comprar href={item.linkUrl} nome={item.nome} cor={cor} /> : null}
    </>
  );
  if (compacto) {
    return (
      <View style={estilos.compacto} role="listitem" testID={`item-da-loja-${item.id}`}>
        {item.foto ? <FotoPublicaDoItem codigo={codigo} item={item} style={estilos.miniatura} /> : null}
        <View style={estilos.textosAoLado}>{textos}{acoes}</View>
      </View>
    );
  }
  return (
    <View style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]} role="listitem" testID={`item-da-loja-${item.id}`}>
      {item.foto ? <FotoPublicaDoItem codigo={codigo} item={item} style={estilos.foto} largura={800} /> : null}
      <View style={estilos.textos}>{textos}</View>
      {acoes}
    </View>
  );
}

/**
 * "Comprar": `<a href>` de verdade, em outra aba e com `rel="noopener noreferrer"` (a página de venda é do treinador, fora
 * do app). Na cor da consultoria na loja, onde é a ação de cada cartão, como o envio da inscrição; sem `cor`, secundário.
 */
function Comprar({ href, nome, cor }: { href: string; nome: string; cor?: string }) {
  const { cores } = useTema();
  const letra = cor ? textoSobre(cor) : cores.texto;
  const props: PropsDeAncora = {
    href,
    hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
    accessibilityRole: 'link',
    accessibilityLabel: `${ROTULO_DO_BOTAO} ${nome}, abre em outra aba`,
    style: (estado) => [estilos.comprar, cor
      ? { backgroundColor: cor, borderColor: cor, opacity: sobre(estado) ? 0.88 : 1 }
      : [estilos.comprarNeutro, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]],
  };
  return (
    <Pressable {...props}>
      <View style={estilos.conteudoDoComprar}>
        <Texto style={[estilos.rotulo, { color: letra }]}>{ROTULO_DO_BOTAO}</Texto>
        <ExternalLink size={18} color={letra} strokeWidth={2} aria-hidden />
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  cartao: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.25) },
  foto: { aspectRatio: 4 / 3 },
  textos: { gap: espaco(0.5) },
  compacto: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  miniatura: { width: 88, height: 88, flexShrink: 0 },
  textosAoLado: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  comprar: {
    minHeight: ALVO_TOQUE,
    borderRadius: RAIO,
    borderWidth: 1,
    paddingHorizontal: espaco(2),
    paddingVertical: espaco(0.75),
    justifyContent: 'center',
  },
  comprarNeutro: { alignSelf: 'flex-start', borderRadius: RAIO_CONTROLE },
  conteudoDoComprar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1) },
  rotulo: { fontFamily: fontes.semi, fontSize: 15 },
});
