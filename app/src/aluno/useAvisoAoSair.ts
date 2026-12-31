import { useEffect, useState } from 'react';

import { ehDesktop } from '../plataforma/ambiente';
import { avisoAoSairComPendencias, naoEnviadosDoAparelho, perdaAoApagar } from '../dominio/treinosNaoEnviados';
import { useAluno } from '../offline/AlunoProvider';
import { bancoSoNaMemoria } from '../offline/repositorioDesktop';

/**
 * O aviso do "Sair" do aluno: o que ainda não foi enviado (treinos, mobilidade, água, notas de exercício, fotos e vídeo)
 * e o que acontece com isso ao sair (`aviso`), e o que "Sair e apagar deste aparelho" perde (`perda`); nulos sem nada. No
 * computador compartilhado o "Sair" já apaga, então não há `perda`. Dentro do `AlunoProvider`.
 */
export function useAvisoAoSair(): { aviso: string | null; perda: string | null } {
  const [apaga, setApaga] = useState(false);
  useEffect(() => {
    if (ehDesktop()) void bancoSoNaMemoria().then(setApaga);
  }, []);
  const fila = naoEnviadosDoAparelho(useAluno());
  return { aviso: avisoAoSairComPendencias(...fila, apaga), perda: apaga ? null : perdaAoApagar(...fila) };
}
