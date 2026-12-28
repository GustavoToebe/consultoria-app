import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { TagDeAluno } from '../../api/tipos';
import { aparenciaDoChip, superficiesDoChip } from '../../dominio/corDaTag';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/**
 * A tag como pílula de etiqueta (`docs/design-e-front.md` 4.5): fundo da cor livre da tag misturada um pouco com o cartão,
 * texto preto ou branco contra esse fundo (≥ 4,5:1) e contorno de 1 px quando o chip some no cartão, na linha (normal ou
 * marcada), na faixa ou no campo (< 3:1; `dominio/corDaTag.aparenciaDoChip`, testada em `ui/contrasteDasPecas.test.ts`). Só o nome, sem ícone (é etiqueta,
 * não status). A cor só diz qual é, nunca sozinha. Nome comprido corta numa linha (o nome inteiro vai no nome acessível
 * de quem usa). Com `aoRemover`, o X "Remover tag <nome>" tem alvo de 44 px (o desenho fica na pílula).
 */
export function ChipDeTag({ tag, aoRemover, desabilitado, larguraMaxima = 180 }: {
  tag: TagDeAluno; aoRemover?: () => void; desabilitado?: boolean; larguraMaxima?: number;
}) {
  const { cores } = useTema();
  // O removível mora dentro da caixa do campo; os outros, no cartão.
  const { texto: cor, fundo, borda } = aparenciaDoChip(tag.cor, aoRemover ? cores.campo : cores.superficie, superficiesDoChip(cores));
  return (
    <View style={[estilos.pilula, aoRemover ? estilos.removivel : null, { backgroundColor: fundo, borderColor: borda ?? fundo, maxWidth: larguraMaxima }]}>
      <Texto numberOfLines={1} style={[aoRemover ? estilos.textoMaior : estilos.texto, { color: cor }]}>{tag.nome}</Texto>
      {aoRemover ? (
        <View style={estilos.remover}>
          <IconeBotao Icone={X} compacto cor={cor} rotulo={`Remover tag ${tag.nome}`} desabilitado={desabilitado} aoTocar={aoRemover} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Contorno de 1 px sempre (na cor do fundo quando não precisa): trocar de cor não muda o tamanho do chip.
  // `flexShrink`/`minWidth`: numa linha mais estreita que o nome, a pílula encolhe e o nome corta com reticências.
  pilula: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', flexShrink: 1, minWidth: 0, minHeight: 22, borderWidth: 1, borderRadius: 999, paddingHorizontal: espaco(1), paddingVertical: 1 },
  // Removível: 32 px de desenho; o X (alvo de 44) sobra 6 px para cima e para baixo, sem mexer na altura da pílula.
  removivel: { minHeight: 32, paddingLeft: espaco(1.5), paddingRight: 0 },
  remover: { marginVertical: -6, marginLeft: -espaco(0.5) },
  texto: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  textoMaior: { fontFamily: fontes.medio, fontSize: 14, lineHeight: 20, flexShrink: 1 },
});
