import { Plus, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { DocumentoDoPost } from '../../api/posts';
import { ALTURAS, LARGURA_DA_ARTE } from '../../dominio/arte';
import { PAGINAS_MAXIMAS, type MarcaDoPost } from '../../dominio/post';
import { moverPara } from '../../dominio/reordenar';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { AlcaDeArraste, ItemArrastavel, LARGURA_DA_ALCA, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { IconeBotao } from '../../ui/IconeBotao';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { PreviaDaPagina } from './PreviaDaPagina';

const LARGURA = 72;
/** A miniatura com a borda dela, a folga e o contorno do item. */
const larguraDaPagina = (miniatura: number) => miniatura + 2 + 2 * espaco(0.5) + 4;
/** Mais a alça de arrastar, à esquerda; o lugar dela fica mesmo sem alça, para a tira não andar quando a segunda página chega. */
const larguraDoItem = (miniatura: number) => LARGURA_DA_ALCA + larguraDaPagina(miniatura);
/** A coluna com a miniatura no mínimo e o lugar da barra de rolagem. */
export const LARGURA_DA_COLUNA_DE_PAGINAS = larguraDoItem(LARGURA) + espaco(1.5);
/** Quanto a miniatura em pé pode crescer com o que sobra na mesa. */
const CRESCE_ATE = 48;

/** Todas as páginas na ordem do arquivo, com o número e o alerta das que têm problema: em coluna ao lado da prévia (com `altura`) ou deitada embaixo dela. */
export function TiraDePaginas({ documento, atual, comProblema, marca, altura, sobra = 0, travada, baixar, aoEscolher, aoMover, aoAdicionar }: {
  documento: DocumentoDoPost;
  atual: number;
  comProblema: readonly boolean[];
  marca: MarcaDoPost;
  /** Em pé, com esta altura no máximo; sem ela, deitada. */
  altura?: number;
  /** O que sobra na largura da mesa: em pé, a miniatura cresce com ele. */
  sobra?: number;
  /** Por que não dá para incluir página agora (a imagem ainda está subindo); `null` libera. */
  travada: string | null;
  baixar: (imagemId: string) => Promise<Blob>;
  aoEscolher: (i: number) => void;
  /** Arrastar a página para outro lugar; as setas da barra de ações fazem o mesmo. */
  aoMover: (de: number, para: number) => void;
  aoAdicionar: () => void;
}) {
  const { cores, modo, preferencias } = useTema();
  const emPe = altura !== undefined;
  const cresce = emPe ? Math.min(CRESCE_ATE, sobra) : 0;
  const miniatura = LARGURA + cresce;
  const doItem = { width: larguraDoItem(miniatura) };
  const total = documento.paginas.length;
  const cheio = total >= PAGINAS_MAXIMAS;
  const rolagem = useRef<ScrollView>(null);
  // A borda da miniatura, a folga e o contorno do item, e a linha do número.
  const passo = emPe ? (miniatura * ALTURAS[documento.formato]) / LARGURA_DA_ARTE + 14 + espaco(3) : doItem.width + espaco(1);
  // A página nova ou movida pode estar fora da tira: ela vem para a vista sem mexer na rolagem da tela.
  useEffect(() => {
    const lugar = Math.max(0, (atual - 1) * passo);
    rolagem.current?.scrollTo({ x: emPe ? 0 : lugar, y: emPe ? lugar : 0, animated: false });
  }, [atual, total, emPe, passo]);
  // A página não tem id: a chave acompanha o arraste, senão a cópia encaixaria no lugar de onde saiu e as miniaturas piscariam.
  const [ordem, setOrdem] = useState<readonly number[]>([]);
  const chaves = ordem.length === total ? ordem : documento.paginas.map((_, i) => i);
  const arraste = useArrasteDaLista({
    total: travada === null ? total : 0, eixo: emPe ? 'vertical' : 'horizontal', folga: espaco(emPe ? 0.25 : 0.5),
    aoSoltar: (de, para) => { setOrdem(moverPara(chaves, de, para)); aoMover(de, para); },
  });
  const edicao = coresDaEdicao(cores);
  // Em pé, ela termina junto com a página ao lado: a marca diz isso ao guarda de rolagem interna (e2e).
  const fina = { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema', ...(emPe && { rolagemNaAlturaDoVizinho: 'sim' }) } } as object;
  const adicionar = (
    <View style={emPe ? [estilos.maisEmPe, doItem] : estilos.maisDeitado}>
      <IconeBotao moldura Icone={Plus} rotulo="Adicionar página" dica="Adicionar página" cor={cores.acao} aoTocar={aoAdicionar}
        desabilitado={travada !== null || cheio} motivo={travada ?? `O post tem até ${PAGINAS_MAXIMAS} páginas.`} />
      {cheio ? <Texto variante="pequeno" style={estilos.limite}>{`Até ${PAGINAS_MAXIMAS} páginas.`}</Texto> : null}
    </View>
  );
  return (
    <View style={emPe ? { width: LARGURA_DA_COLUNA_DE_PAGINAS + cresce, maxHeight: altura } : estilos.deitada}>
      <ScrollView ref={rolagem} horizontal={!emPe} style={emPe ? estilos.rolagemEmPe : null} contentContainerStyle={emPe ? null : estilos.linha}
        showsHorizontalScrollIndicator={Platform.OS === 'web'} {...fina}>
        <View role="list" aria-label="Páginas do post" style={emPe ? estilos.coluna : estilos.linha}>
          {documento.paginas.map((pagina, i) => {
            const aberta = i === atual;
            return (
              <View role="listitem" key={chaves[i]} style={doItem}><ItemArrastavel arraste={arraste} indice={i} style={estilos.item}>
                <AlcaDeArraste arraste={arraste} indice={i} rotulo="Reordenar a página" />
                <Pressable accessibilityRole="button" aria-current={aberta ? 'page' : undefined} accessibilityState={{ selected: aberta }}
                  accessibilityLabel={`Página ${i + 1} de ${total}${aberta ? ', aberta' : ''}${comProblema[i] ? ', com alerta' : ''}`} onPress={() => aoEscolher(i)}
                  style={(estado) => [estilos.pagina, { borderColor: aberta ? edicao.borda : sobre(estado) ? cores.bordaCampo : 'transparent', backgroundColor: aberta ? edicao.fundo : 'transparent' }]}>
                  <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.miniatura, { width: miniatura + 2, borderColor: cores.divisor }]}>
                    <PreviaDaPagina documento={documento} pagina={pagina} marca={marca} largura={miniatura} nome={`Página ${i + 1}`} baixar={baixar} />
                  </View>
                  <View aria-hidden style={estilos.numero}>
                    {comProblema[i] ? <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.25} /> : null}
                    <Texto variante="pequeno" cor={cores.texto} style={aberta ? estilos.forte : undefined}>{String(i + 1).padStart(2, '0')}</Texto>
                  </View>
                </Pressable>
              </ItemArrastavel></View>
            );
          })}
        </View>
        {emPe ? null : adicionar}
      </ScrollView>
      {emPe ? adicionar : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  deitada: { alignSelf: 'stretch' },
  rolagemEmPe: { flexGrow: 0, flexShrink: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  coluna: { gap: espaco(0.5) },
  item: { flexDirection: 'row', justifyContent: 'flex-end' },
  pagina: { padding: espaco(0.5), borderWidth: 2, borderRadius: RAIO_CONTROLE, gap: espaco(0.5) },
  miniatura: { borderWidth: 1, borderRadius: 6, overflow: 'hidden' },
  numero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  forte: { fontFamily: fontes.semi },
  maisEmPe: { alignItems: 'center', paddingTop: espaco(1), flexShrink: 0 },
  maisDeitado: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minWidth: ALVO_TOQUE },
  limite: { textAlign: 'center' },
});
