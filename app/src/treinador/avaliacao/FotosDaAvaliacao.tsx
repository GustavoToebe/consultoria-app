import { ScrollView, StyleSheet, View } from 'react-native';

import type { AvaliacaoFisica } from '../../api/avaliacaoFisicaTipos';
import { baixarFotoDeAvaliacao, baixarMinhaFotoDeAvaliacao } from '../../api/rotas';
import { origemDa, VISTAS } from '../../dominio/avaliacaoFisica';
import { dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { ImagemProtegida } from '../../ui/ImagemProtegida';
import { Texto } from '../../ui/Texto';

const LARGURA = 108;
const ALTURA = 144;

/**
 * As fotos das datas escolhidas no Comparar, lado a lado por vista. A data sem foto daquela vista fica vazia ("Sem foto"):
 * nunca se usa a foto de outra data nem de outra vista. Sem foto nenhuma, nada aparece.
 */
export function FotosComparadas({ alunoId, avaliacoes }: {
  /** Nulo = o próprio aluno. */
  alunoId: string | null;
  avaliacoes: readonly AvaliacaoFisica[];
}) {
  const { cores } = useTema();
  const vistas = VISTAS.filter((v) => avaliacoes.some((a) => a.fotos?.some((f) => f.vista === v.vista)));
  if (!vistas.length) return null;
  const carregar = (id: string) => (alunoId ? baixarFotoDeAvaliacao(alunoId, id) : baixarMinhaFotoDeAvaliacao(id));
  return (
    <View style={estilos.bloco}>
      <Texto variante="subtitulo" nivel={3}>Fotos por vista</Texto>
      {vistas.map((v) => (
        <View key={v.vista} style={estilos.vista}>
          <Texto variante="rotulo" cor={cores.texto}>{v.rotulo}</Texto>
          <ScrollView horizontal contentContainerStyle={estilos.fila}>
            {avaliacoes.map((a) => {
              const foto = a.fotos?.find((f) => f.vista === v.vista);
              const data = dataParaTela(a.data);
              return (
                <View key={a.id} style={estilos.item}>
                  {foto ? (
                    <ImagemProtegida chave={foto.id} carregar={() => carregar(foto.id)} descricao={`${v.rotulo} em ${data}`} tamanho={LARGURA} altura={ALTURA} />
                  ) : (
                    <View accessible accessibilityLabel={`${v.rotulo} em ${data}: sem foto`} style={[estilos.vazia, { borderColor: cores.bordaCampo }]}>
                      <Texto variante="pequeno">Sem foto</Texto>
                    </View>
                  )}
                  <Texto variante="pequeno" numerico>{data}</Texto>
                  {origemDa(a) === 'ALUNO' ? <Texto variante="pequeno">do aluno</Texto> : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  vista: { gap: espaco(0.75) },
  fila: { gap: espaco(1) },
  item: { alignItems: 'center', gap: espaco(0.25) },
  vazia: { width: LARGURA, height: ALTURA, borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO, alignItems: 'center', justifyContent: 'center' },
});
