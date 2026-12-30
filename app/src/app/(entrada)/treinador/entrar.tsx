import { useAdiantarArea } from '../../../roteador/useAdiantarArea';
import { EntradaDoPublico } from '../../../ui/EntradaDoPublico';

/** Entrada do treinador e da equipe (`/treinador/entrar`). No grupo `(entrada)`, fora do layout guardado: abre sem login. */
export default function EntrarTreinador() {
  useAdiantarArea('treinador');
  return <EntradaDoPublico publico="TREINADOR" />;
}
