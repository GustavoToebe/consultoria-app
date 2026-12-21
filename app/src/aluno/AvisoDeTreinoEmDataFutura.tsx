import { useState } from 'react';
import { View } from 'react-native';

import { dataCurta } from '../dominio/formatos';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Alerta } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';

/**
 * Registro antigo com data futura (hotfix de 17/12): o treino foi marcado numa data que ainda não chegou e por isso não
 * conclui. "Mover para hoje" leva todas as séries marcadas para hoje e some com o aviso; nada é apagado.
 */
export function AvisoDeTreinoEmDataFutura({ data, mover }: { data: string; mover: () => Promise<{ ok: true; movidas: number } | { ok: false; motivo: string }> }) {
  const { avisar } = useAviso();
  const [movendo, setMovendo] = useState(false);
  const aoTocar = async () => {
    setMovendo(true);
    try {
      const r = await mover();
      if (r.ok) avisar('Treino movido para hoje. Suas séries continuam marcadas.', 'sucesso');
      else avisar(r.motivo, 'perigo');
    } catch (erro) {
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      setMovendo(false);
    }
  };
  return (
    <Alerta tom="atencao" titulo={`Este treino está marcado para ter ${dataCurta(data)}`} texto="Enquanto estiver nessa data ele não pode ser concluído. Mova para hoje: todas as séries marcadas ficam como estão.">
      <View style={{ marginTop: espaco(1) }}>
        <Botao rotulo="Mover para hoje" cheio carregando={movendo} aoTocar={() => void aoTocar()} />
      </View>
    </Alerta>
  );
}
