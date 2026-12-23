import { Platform, StyleSheet, View } from 'react-native';

import type { PodResumo } from '../../api/comunidadeTipos';
import { ROTULO_DO_MURAL_GERAL } from '../../dominio/comunidade';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Escolha } from '../../ui/Escolha';
import { FaixaDeChips } from '../../ui/FaixaDeChips';
import { Texto } from '../../ui/Texto';

// Valor interno do Geral (`null` da API): não colide com um id de pod (UUID).
const GERAL = '__geral';

/**
 * Qual mural a equipe vê: Geral ou um grupo, numa linha só que rola para o lado quando há muitos (22/12). Criar, renomear e
 * excluir ficam em "Configurações do mural". `travado` ("Só denunciadas", que vêm de todos os grupos) troca a escolha pelo
 * motivo. Sem grupo nenhum não há o que escolher.
 */
export function SeletorDoMural({ grupos, valor, aoMudar, travado }: {
  grupos: readonly PodResumo[];
  valor: string | null;
  aoMudar: (podId: string | null) => void;
  travado?: string;
}) {
  const { cores } = useTema();
  if (!grupos.length) return null;
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto}>Mural</Texto>
      {travado ? <View style={estilos.motivo}><Texto variante="suave">{travado}</Texto></View> : (
        <FaixaDeChips contentContainerStyle={estilos.semSobra}>
          <Escolha descricao="Mural" valor={valor ?? GERAL} aoMudar={(v) => aoMudar(v === GERAL ? null : v)}
            opcoes={[{ valor: GERAL, rotulo: ROTULO_DO_MURAL_GERAL }, ...grupos.map((p) => ({ valor: p.id, rotulo: p.nome }))]} />
        </FaixaDeChips>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Divide a linha com a busca sem quebrar para a de baixo; com poucos grupos, não passa do tamanho deles.
  campo: {
    gap: espaco(0.5), flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0,
    ...(Platform.OS === 'web' ? ({ maxWidth: 'max-content' } as object) : null),
  },
  motivo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  semSobra: { paddingRight: 0 },
});
