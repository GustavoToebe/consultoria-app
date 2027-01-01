import { View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { Texto } from '../ui/Texto';

/**
 * "Digitou, salvou" explicado uma vez, na primeira vez que o aluno abre um exercício neste aparelho (preferência
 * `dicaDoRegistroVista`). Some no "Entendi" e não volta.
 */
export function DicaDoRegistro() {
  const { preferencias, preferenciasLidas, escolherPreferencia } = useTema();
  // Antes de ler o aparelho não se sabe se já foi vista: nada, para ela não piscar.
  if (!preferenciasLidas || preferencias.dicaDoRegistroVista) return null;
  return (
    <Cartao titulo="Digitou, salvou">
      <Texto>Preencha o peso e as repetições e siga: a série é salva sozinha. Se anotar só o peso, toque no ✓.</Texto>
      <View style={{ alignItems: 'flex-start' }}>
        <Botao rotulo="Entendi" tipo="secundario" tamanho="pequeno" aoTocar={() => escolherPreferencia({ dicaDoRegistroVista: true })} />
      </View>
    </Cartao>
  );
}
