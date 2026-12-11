import { PlanoSomenteLeitura } from '../../../../treinador/plano/PlanoSomenteLeitura';

/** Visualização da dieta do aluno (link direto): abre com `DIETA_LER`; "Editar" leva ao `…/editar` de quem pode. */
export default function Dieta() {
  return <PlanoSomenteLeitura tipo="dieta" />;
}
