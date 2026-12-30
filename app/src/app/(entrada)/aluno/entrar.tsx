import { Redirect } from 'expo-router';

import { ehDesktop } from '../../../plataforma/ambiente';
import { useAdiantarArea } from '../../../roteador/useAdiantarArea';
import { EntradaDoPublico } from '../../../ui/EntradaDoPublico';

/** Entrada do aluno (`/aluno/entrar`). No grupo `(entrada)`, fora do layout guardado do aluno: abre sem login. */
export default function EntrarAluno() {
  useAdiantarArea('aluno');
  // O Overtraining Desktop é exclusivo para treinadores e equipe.
  if (ehDesktop()) return <Redirect href="/treinador/entrar" />;
  return <EntradaDoPublico publico="ALUNO" />;
}
