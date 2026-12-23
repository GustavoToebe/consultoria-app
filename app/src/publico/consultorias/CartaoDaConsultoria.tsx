import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Marca } from '../../api/tipos';
import { colunasDe } from '../../dominio/grade';
import { itensDoCartao, type ItemDoMarketplaceParaMostrar, type LojaDoMarketplaceParaMostrar } from '../../dominio/marketplace';
import { contornoDoCartao } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { LogoDaConsultoria } from '../../ui/EntrarComo';
import { Grade } from '../../ui/Grade';
import { MarcaTitulo } from '../../ui/MarcaTitulo';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FotoPublicaDoItem } from '../loja/FotoPublicaDoItem';

const VAO_DOS_ITENS = espaco(1.5);

/**
 * Uma consultoria na vitrine de consultorias: a marca, os primeiros itens e o caminho para a página dela. A única ação é "Ver
 * página" (neutra: com várias marcas na tela, um botão na cor de cada uma viraria ruído). O que aparece já vem decidido por
 * `lojaDoMarketplaceParaMostrar` (no celular, item sem preço).
 */
export function CartaoDaConsultoria({ loja }: { loja: LojaDoMarketplaceParaMostrar }) {
  const { cores, bordas, preferencias } = useTema();
  const { visiveis, restantes } = itensDoCartao(loja.itens);
  // A API não manda o id da consultoria; a peça só usa nome, cor, fonte e logo.
  const marca: Marca = { id: '', ...loja.marca };
  return (
    <View role="listitem" testID={`consultoria-${loja.codigo}`}
      style={[estilos.cartao, { backgroundColor: cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste), borderWidth: bordas.bloco }]}>
      <View style={estilos.topo}>
        {/* A logo pequena nem sempre se lê e pode não carregar (cai na inicial): o nome escrito é sempre o título. */}
        <LogoDaConsultoria nome={loja.nome} logoUrl={marca.logoUrl} />
        <View style={estilos.nome}><MarcaTitulo marca={{ ...marca, logoUrl: null }} nivel={2} fundo={cores.superficie} /></View>
      </View>
      <Grade gap={VAO_DOS_ITENS} colunas={colunasDe(280, VAO_DOS_ITENS, visiveis.length)}>
        {visiveis.map((item) => <ItemDaConsultoria key={item.id} codigo={loja.codigo} item={item} />)}
      </Grade>
      <View style={estilos.rodape}>
        {restantes ? <Texto variante="suave" style={estilos.restantes}>{restantes}</Texto> : null}
        <Pressable accessibilityRole="link" accessibilityLabel={`Ver página de ${loja.nome}`} {...propsDeLink(loja.caminho, () => router.push(loja.caminho))}
          style={(estado) => [estilos.verPagina, { backgroundColor: cores.superficie2, borderColor: sobre(estado) ? cores.bordaCampo : cores.borda }]}>
          <Texto style={estilos.rotulo}>Ver página</Texto>
          <ChevronRight size={18} color={cores.texto} strokeWidth={2} aria-hidden />
        </Pressable>
      </View>
    </View>
  );
}

function ItemDaConsultoria({ codigo, item }: { codigo: string; item: ItemDoMarketplaceParaMostrar }) {
  return (
    <View style={estilos.item} testID={`item-da-vitrine-de-consultorias-${item.id}`}>
      <FotoPublicaDoItem codigo={codigo} item={item} style={estilos.foto} />
      <View style={estilos.textos}>
        <Texto variante="subtitulo" nivel={3} numberOfLines={2}>{item.nome}</Texto>
        {item.descricao ? <Texto variante="suave" numberOfLines={2}>{item.descricao}</Texto> : null}
        {item.preco ? <Texto numerico style={estilos.preco} accessibilityLabel={`Preço: ${item.preco}`}>{item.preco}</Texto> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Na linha da grade os cartões têm a mesma altura; `marginTop: auto` do rodapé deixa o "Ver página" sempre embaixo.
  cartao: { flexGrow: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(2) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE },
  nome: { flex: 1, minWidth: 0 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  foto: { width: 88, height: 88, flexShrink: 0 },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  preco: { fontFamily: fontes.semi },
  rodape: { marginTop: 'auto', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  restantes: { flexShrink: 1 },
  verPagina: {
    marginLeft: 'auto', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderWidth: 1,
    borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(2), paddingVertical: espaco(0.75),
  },
  rotulo: { fontFamily: fontes.semi, fontSize: 15 },
});
