import { Bell, CircleCheck, Smile } from 'lucide-react-native';

import { useAluno } from '../../offline/AlunoProvider';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';

export const ROTULO_MARCAR_ALIMENTOS = 'Marcar alimentos da dieta';
export const AJUDA_MARCAR_ALIMENTOS = 'O que você já marcou continua guardado.';

const COMO_FUNCIONA: readonly ItemComIcone[] = [
  { icone: CircleCheck, texto: 'Marque o que já comeu.' },
  { icone: Bell, texto: 'O app lembra o que faltou.' },
  { icone: Smile, texto: 'É opcional: só para te ajudar.' },
];

/**
 * "Marcar alimentos da dieta" (18/12, `docs/planos/marcar-alimentos-da-dieta-18-12.md`) em Aparência e preferências: ligada
 * por padrão; quem guarda e envia ao servidor (pela fila) é o `AlunoProvider`. Desligar só esconde a marcação: o que já foi
 * marcado fica guardado.
 */
export function InterruptorDeMarcarAlimentos() {
  const { ativa, definirAtiva } = useAluno().marcacaoDaDieta;
  return (
    <Cartao titulo="Dieta">
      <Interruptor rotulo={ROTULO_MARCAR_ALIMENTOS} ajuda={AJUDA_MARCAR_ALIMENTOS} valor={ativa} aoMudar={definirAtiva} />
      <ListaComIcones itens={COMO_FUNCIONA} compacta />
    </Cartao>
  );
}
