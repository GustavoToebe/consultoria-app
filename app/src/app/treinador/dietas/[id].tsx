import { useSessao } from '../../../sessao/SessaoProvider';
import EditorDeDieta from '../../../treinador/dieta/EditorDeDieta';
import { PlanoSomenteLeitura } from '../../../treinador/plano/PlanoSomenteLeitura';

/** Com `DIETA_ALTERAR`, o editor; só com ler, a leitura (R1130-C26). A guarda da rota pede `DIETA_LER`. */
export default function Dieta() {
  const { pode } = useSessao();
  return pode('DIETA_ALTERAR') ? <EditorDeDieta /> : <PlanoSomenteLeitura tipo="dieta" />;
}
