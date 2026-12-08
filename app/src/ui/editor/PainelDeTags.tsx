// STUB TEMPORÁRIO (feat/app-layouts) — descartar no merge em favor de feat/app-ui-editors-pdf.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { semAcento } from '../../dominio/telas';
import type { TagLayout } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../Campo';
import { Texto } from '../Texto';

export interface PainelDeTagsProps {
  tags: readonly TagLayout[];
  aoEscolher: (codigo: string) => void;
  titulo?: string;
  dica?: string;
  desabilitado?: boolean;
}

export function PainelDeTags({ tags, aoEscolher, titulo = 'Tags disponíveis', dica, desabilitado }: PainelDeTagsProps) {
  const { cores } = useTema();
  const [busca, setBusca] = useState('');
  const termo = semAcento(busca);
  const filtradas = termo
    ? tags.filter((t) => semAcento(`${t.codigo} ${t.descricao} ${t.grupo ?? ''}`).includes(termo))
    : tags;

  return (
    <View style={[estilos.caixa, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="bloco">{titulo}</Texto>
      {dica ? <Texto variante="pequeno">{dica}</Texto> : null}
      <Campo rotulo="Filtrar tags" rotuloOculto rotuloAcessivel="Filtrar tags" placeholder="Filtrar tags..." valor={busca} aoMudar={setBusca} />
      <View style={estilos.lista}>
        {filtradas.map((t) => (
          <Pressable
            key={t.codigo}
            accessibilityRole="button"
            accessibilityLabel={`Inserir tag ${t.codigo}: ${t.descricao}`}
            disabled={desabilitado}
            onPress={() => aoEscolher(t.codigo)}
            style={[estilos.item, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}
          >
            <Texto style={estilos.codigo}>{t.codigo}</Texto>
            <Texto variante="pequeno">{t.descricao}</Texto>
          </Pressable>
        ))}
        {filtradas.length === 0 ? <Texto variante="suave">Nenhuma tag encontrada.</Texto> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  caixa: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  lista: { gap: espaco(0.75) },
  item: { minHeight: ALVO_TOQUE, borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1), justifyContent: 'center', gap: 2 },
  codigo: { fontFamily: fontes.monoSemi, fontSize: 13 },
});
