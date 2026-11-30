import { useSessao } from '../../../sessao/SessaoProvider';
import { LARGURA_FORMULARIO } from '../../../tema/tokens';
import { FormAcompanhamento } from '../../marca/FormAcompanhamento';
import { TelaDaConsultoria } from './TelaDaConsultoria';

/**
 * Padrões do acompanhamento: prazo da atualização, meta do peso e textos do ciclo (Configurações › Alunos e atendimento).
 * Com o ciclo, sem teto próprio (30/11): vale o da `Tela` (nenhum em Automática, 1800 em Limitada). Sem ele, o formulário curto.
 */
export function TelaPadroesDoAcompanhamento() {
  const { cicloHabilitado } = useSessao();
  return <TelaDaConsultoria titulo="Padrões do acompanhamento" descricao="O que vale para os alunos sem valor próprio no cadastro." largura={cicloHabilitado ? undefined : LARGURA_FORMULARIO} formulario={(p) => <FormAcompanhamento {...p} />} />;
}
