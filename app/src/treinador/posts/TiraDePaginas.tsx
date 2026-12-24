import { ArrowLeft, ArrowRight, Copy, Plus, Trash2, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { DocumentoDoPost } from '../../api/posts';
import { PAGINAS_MAXIMAS, type MarcaDoPost } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { coresDaEdicao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { PreviaDaPagina } from './PreviaDaPagina';

const LARGURA = 72;
/** A miniatura com a borda dela, a folga e o contorno do item. */
const LARGURA_DO_ITEM = LARGURA + 2 + 2 * espaco(0.5) + 4;

/** Todas as páginas na ordem do arquivo, com o número, o alerta das que têm problema e as ações da escolhida. */
export function TiraDePaginas({ documento, atual, comProblema, marca, travada, baixar, aoEscolher, aoMover, aoDuplicar, aoApagar, aoAdicionar }: {
  documento: DocumentoDoPost;
  atual: number;
  comProblema: readonly boolean[];
  marca: MarcaDoPost;
  /** Por que a ordem não muda agora (a imagem ainda está subindo); `null` libera. */
  travada: string | null;
  baixar: (imagemId: string) => Promise<Blob>;
  aoEscolher: (i: number) => void;
  aoMover: (sentido: -1 | 1) => void;
  aoDuplicar: () => void;
  aoApagar: () => void;
  aoAdicionar: () => void;
}) {
  const { cores } = useTema();
  const total = documento.paginas.length;
  const cheio = total >= PAGINAS_MAXIMAS ? `O post tem até ${PAGINAS_MAXIMAS} páginas.` : null;
  const rolagem = useRef<ScrollView>(null);
  // A página nova ou movida pode estar fora da tira: ela vem para a vista sem mexer na rolagem da tela.
  useEffect(() => {
    const x = atual * (LARGURA_DO_ITEM + espaco(1)) - LARGURA_DO_ITEM;
    rolagem.current?.scrollTo({ x: Math.max(0, x), animated: false });
  }, [atual, total]);
  const edicao = coresDaEdicao(cores);
  return (
    <View style={estilos.bloco}>
      <ScrollView ref={rolagem} horizontal showsHorizontalScrollIndicator={Platform.OS === 'web'} contentContainerStyle={estilos.tira}>
        <View role="list" aria-label="Páginas do post" style={estilos.tira}>
          {documento.paginas.map((pagina, i) => {
            const aberta = i === atual;
            return (
              <View role="listitem" key={i}>
                <Pressable accessibilityRole="button" aria-current={aberta ? 'page' : undefined} accessibilityState={{ selected: aberta }}
                  accessibilityLabel={`Página ${i + 1} de ${total}${aberta ? ', aberta' : ''}${comProblema[i] ? ', com alerta' : ''}`} onPress={() => aoEscolher(i)}
                  style={(estado) => [estilos.pagina, { borderColor: aberta ? edicao.borda : sobre(estado) ? cores.bordaCampo : 'transparent', backgroundColor: aberta ? edicao.fundo : 'transparent' }]}>
                  <View aria-hidden importantForAccessibility="no-hide-descendants" style={[estilos.miniatura, { borderColor: cores.divisor }]}>
                    <PreviaDaPagina documento={documento} pagina={pagina} marca={marca} largura={LARGURA} nome={`Página ${i + 1}`} baixar={baixar} />
                  </View>
                  <View aria-hidden style={estilos.numero}>
                    {comProblema[i] ? <TriangleAlert size={14} color={cores.atencao} strokeWidth={2.25} /> : null}
                    <Texto variante="pequeno" cor={cores.texto} style={aberta ? estilos.forte : undefined}>{String(i + 1).padStart(2, '0')}</Texto>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View style={estilos.acoes}>
        <View style={estilos.icones}>
          <IconeBotao Icone={ArrowLeft} rotulo="Mover página para antes" aoTocar={() => aoMover(-1)} desabilitado={travada !== null || atual === 0} motivo={travada ?? 'Já é a primeira página.'} />
          <IconeBotao Icone={ArrowRight} rotulo="Mover página para depois" aoTocar={() => aoMover(1)} desabilitado={travada !== null || atual === total - 1} motivo={travada ?? 'Já é a última página.'} />
          <IconeBotao Icone={Copy} rotulo="Duplicar página" aoTocar={aoDuplicar} desabilitado={travada !== null || cheio !== null} motivo={travada ?? cheio ?? undefined} />
          <IconeBotao Icone={Trash2} rotulo="Apagar página" cor={cores.perigo} aoTocar={aoApagar} desabilitado={travada !== null || total === 1} motivo={travada ?? 'O post precisa de uma página.'} />
        </View>
        <Botao rotulo="Página" rotuloAcessivel="Adicionar página" Icone={Plus} tipo="acao" aoTocar={aoAdicionar} desabilitado={travada !== null || cheio !== null} motivo={cheio ?? undefined} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1), alignSelf: 'stretch' },
  tira: { flexDirection: 'row', gap: espaco(1) },
  pagina: { padding: espaco(0.5), borderWidth: 2, borderRadius: RAIO_CONTROLE, gap: espaco(0.5) },
  miniatura: { borderWidth: 1, borderRadius: 6, overflow: 'hidden', width: LARGURA + 2 },
  numero: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.5) },
  forte: { fontFamily: fontes.semi },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  icones: { flexDirection: 'row' },
});
