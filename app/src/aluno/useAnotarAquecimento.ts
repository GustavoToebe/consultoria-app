import { anotaAquecimento } from '../dominio/preferencias';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';

/**
 * "Anotar aquecimento e feeder" do aluno: o que vale agora e como mudar. O padrão vem do `/eu`, guardado com o perfil no
 * aparelho; a escolha dele mora nas preferências. Os dois funcionam sem internet.
 */
export function useAnotarAquecimento() {
  const { alunosAnotamAquecimento } = useSessao();
  const { preferencias, escolherPreferencia } = useTema();
  return {
    ligado: anotaAquecimento(preferencias.anotarAquecimento, alunosAnotamAquecimento),
    mudar: (anotarAquecimento: boolean) => escolherPreferencia({ anotarAquecimento }),
  };
}
