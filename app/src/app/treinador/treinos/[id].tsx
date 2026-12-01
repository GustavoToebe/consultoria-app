import { useSessao } from '../../../sessao/SessaoProvider';
import { PlanoSomenteLeitura } from '../../../treinador/plano/PlanoSomenteLeitura';
import EditorDeTreino from '../../../treinador/treino/EditorDeTreino';

/** Com `TREINO_ALTERAR`, o editor; só com ler, a leitura (R1130-C26). A guarda da rota pede `TREINO_LER`. */
export default function Treino() {
  const { pode } = useSessao();
  return pode('TREINO_ALTERAR') ? <EditorDeTreino /> : <PlanoSomenteLeitura tipo="treino" />;
}
