import { useSessao } from '../../../sessao/SessaoProvider';
import EditorDeMobilidade from '../../../treinador/mobilidade/EditorDeMobilidade';
import PlanoDeMobilidadeSomenteLeitura from '../../../treinador/mobilidade/MobilidadeSomenteLeitura';

/** Com `TREINO_ALTERAR`, o editor; só com ler, a leitura (R1130-C26). A guarda da rota pede `TREINO_LER`. */
export default function Mobilidade() {
  const { pode } = useSessao();
  return pode('TREINO_ALTERAR') ? <EditorDeMobilidade /> : <PlanoDeMobilidadeSomenteLeitura />;
}
