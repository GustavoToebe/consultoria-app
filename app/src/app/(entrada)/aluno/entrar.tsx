import { Redirect } from 'expo-router';

import { ehDesktop } from '../../../plataforma/ambiente';
import { EntradaDoPublico } from '../../../ui/EntradaDoPublico';

/** Entrada do aluno (`/aluno/entrar`). No grupo `(entrada)`, fora do layout guardado do aluno: abre sem login. */
export default function EntrarAluno() {
  // O Overtraining Desktop é exclusivo para treinadores e equipe.
  if (ehDesktop()) return <Redirect href="/treinador/entrar" />;
  return <EntradaDoPublico publico="ALUNO" />;
}
