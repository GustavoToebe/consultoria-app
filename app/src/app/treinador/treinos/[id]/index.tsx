import { PlanoSomenteLeitura } from '../../../../treinador/plano/PlanoSomenteLeitura';

/** Visualização do treino do aluno (link direto): abre com `TREINO_LER`; "Editar" leva ao `…/editar` de quem pode. */
export default function Treino() {
  return <PlanoSomenteLeitura tipo="treino" />;
}
