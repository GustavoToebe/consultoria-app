import { Switch } from '../../components/ui/switch';
import { NOME_DO_AGENTE } from '../../dominio/agente';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { useAgente } from './agente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

/**
 * "Mostrar balão", na seção Layout de Aparência e preferências do treinador (`TelaAjustes`). Sem o assistente (aluno, chave desligada, sem a permissão) não desenha nada.
 */
export function OpcaoMostrarBalao() {
  const agente = useAgente();
  const { preferencias, mudar } = usePreferenciasDoBalao();
  if (!agente || !preferencias) return null;
  return (
    <LinhaDeConfiguracao nome="Mostrar balão" descricao={`O assistente ${NOME_DO_AGENTE} flutua no canto da tela. Sem o balão, ele fica no topo, ao lado do sino.`} forma="interruptor">
      <Switch checked={preferencias.visivel} onCheckedChange={(visivel) => mudar({ visivel })} accessibilityLabel="Mostrar balão" />
    </LinhaDeConfiguracao>
  );
}
