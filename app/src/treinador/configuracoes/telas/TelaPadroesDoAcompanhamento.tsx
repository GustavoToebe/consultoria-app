import { FormAcompanhamento } from '../../marca/FormAcompanhamento';
import { TelaDaConsultoria } from './TelaDaConsultoria';

/**
 * Padrões do acompanhamento: prazo da atualização, meta do peso e textos do ciclo (Configurações › Alunos e atendimento).
 * Ocupa a área toda ao lado da lista (regra "sem faixa vazia", 07/12).
 */
export function TelaPadroesDoAcompanhamento() {
  return <TelaDaConsultoria titulo="Padrões do acompanhamento" descricao="O que vale para os alunos sem valor próprio no cadastro." formulario={(p) => <FormAcompanhamento {...p} />} />;
}
