import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { TagDeAluno } from '../../api/tipos';
import { useTema } from '../../tema/TemaProvider';
import { corDaTagNoTema, espaco, fontes } from '../../tema/tokens';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';

/**
 * A tag como pílula de etiqueta (`docs/design-e-front.md` 4.5, família "Identificação"): texto e fundo da cor da tag no
 * tema (`PALETA_DAS_TAGS`, ≥ 4,5:1 em `tokens.test.ts`), só o nome, sem ícone (é etiqueta, não status: nem no vermelho
 * nem no âmbar). A cor só diz qual é, nunca sozinha. Nome comprido corta numa linha (o nome inteiro vai no nome acessível
 * de quem usa). Com `aoRemover`, o X "Remover tag <nome>" tem alvo de 44 px (o desenho fica na pílula).
 */
export function ChipDeTag({ tag, aoRemover, desabilitado, larguraMaxima = 180 }: {
  tag: TagDeAluno; aoRemover?: () => void; desabilitado?: boolean; larguraMaxima?: number;
}) {
  const { variante } = useTema();
  const { texto: cor, fundo } = corDaTagNoTema(tag.cor, variante);
  return (
    <View style={[estilos.pilula, aoRemover ? estilos.removivel : null, { backgroundColor: fundo, maxWidth: larguraMaxima }]}>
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
  // `flexShrink`/`minWidth`: numa linha mais estreita que o nome, a pílula encolhe e o nome corta com reticências.
  pilula: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', flexShrink: 1, minWidth: 0, minHeight: 22, borderRadius: 999, paddingHorizontal: espaco(1), paddingVertical: 1 },
  // Removível: 32 px de desenho; o X (alvo de 44) sobra 6 px para cima e para baixo, sem mexer na altura da pílula.
  removivel: { minHeight: 32, paddingLeft: espaco(1.5), paddingRight: 0 },
  remover: { marginVertical: -6, marginLeft: -espaco(0.5) },
  texto: { fontFamily: fontes.medio, fontSize: 12, lineHeight: 16, flexShrink: 1 },
  textoMaior: { fontFamily: fontes.medio, fontSize: 14, lineHeight: 20, flexShrink: 1 },
});
