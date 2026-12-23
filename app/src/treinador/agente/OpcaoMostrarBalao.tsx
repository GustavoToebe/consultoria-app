import { Switch } from '../../components/ui/switch';
import { LinhaDeConfiguracao } from '../../ui/LinhaDeConfiguracao';
import { useAgente, useIdentidadeDoAgente } from './agente';
import { usePreferenciasDoBalao } from './preferenciasDoBalao';

/**
 * "Mostrar balão" para uma `SecaoDeConfiguracao` de Aparência e preferências: `useAgente() ? <OpcaoMostrarBalao key="balao" /> : null`
 * na lista de linhas da seção Layout. Sem o assistente (aluno, chave desligada, sem a permissão) não desenha nada.
 */
export function OpcaoMostrarBalao() {
  const agente = useAgente();
  const { nome } = useIdentidadeDoAgente();
  const { preferencias, mudar } = usePreferenciasDoBalao();
  if (!agente || !preferencias) return null;
  return (
    <LinhaDeConfiguracao nome="Mostrar balão" descricao={`O assistente ${nome} flutua no canto da tela. Sem o balão, ele fica no topo, ao lado do sino.`} forma="interruptor">
      <Switch checked={preferencias.visivel} onCheckedChange={(visivel) => mudar({ visivel })} accessibilityLabel="Mostrar balão" />
    </LinhaDeConfiguracao>
  );
}
