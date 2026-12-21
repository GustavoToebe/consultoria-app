import { StyleSheet, View } from 'react-native';

import type { SerieCalculada } from '../dominio/cargas';
import { textoDaCarga } from '../dominio/unidadeDeCarga';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/**
 * Com a academia cadastrada (`dominio/cargasPossiveis`): as cargas que dá para montar perto da sugestão, cada uma um toque que
 * só preenche o campo (o ✓ continua sendo o aluno). Carga fixa do treinador que não fecha com o equipamento continua a do
 * treinador; a mais próxima vai como dica. Sem academia, sem tipo ou sem vizinha, não aparece nada.
 */
export function CargasQueDaParaMontar({ numero, calculada, aoUsar }: { numero: number; calculada: SerieCalculada; aoUsar: (kg: number) => void }) {
  const unidade = useUnidadeDeCarga();
  const proxima = calculada.cargaPossivelMaisProxima ?? null;
  const vizinhas = [calculada.vizinhas?.abaixo ?? null, calculada.vizinhas?.acima ?? null].filter((v): v is number => v != null);
  const opcoes = proxima != null ? [...new Set([proxima, ...vizinhas])].sort((a, b) => a - b) : vizinhas;
  if (!opcoes.length) return null;
  const titulo = proxima != null ? `Mais próxima que dá para montar: ${textoDaCarga(proxima, unidade)}` : 'Também dá para montar';
  return (
    <View testID={`cargas-possiveis-${numero}`} style={estilos.linha}>
      <Texto numerico variante="pequeno">{titulo}</Texto>
      <View style={estilos.opcoes}>
        {opcoes.map((kg) => (
          <Botao key={kg} rotulo={textoDaCarga(kg, unidade)} rotuloAcessivel={`Usar ${textoDaCarga(kg, unidade)} na série ${numero}`} tipo="secundario" tamanho="pequeno"
            aoTocar={() => aoUsar(kg)} />
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
