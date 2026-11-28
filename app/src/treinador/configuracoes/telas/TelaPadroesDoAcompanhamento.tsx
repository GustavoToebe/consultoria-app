import { larguraDoBloco } from '../../../dominio/colunasDoAcompanhamento';
import { useSessao } from '../../../sessao/SessaoProvider';
import { FormAcompanhamento } from '../../marca/FormAcompanhamento';
import { TelaDaConsultoria } from './TelaDaConsultoria';

/** Padrões do acompanhamento: prazo da atualização, meta do peso e textos do ciclo (Configurações › Alunos e atendimento). */
export function TelaPadroesDoAcompanhamento() {
  const { cicloHabilitado } = useSessao();
  return <TelaDaConsultoria titulo="Padrões do acompanhamento" descricao="O que vale para os alunos sem valor próprio no cadastro." largura={larguraDoBloco(cicloHabilitado)} formulario={(p) => <FormAcompanhamento {...p} />} />;
}
