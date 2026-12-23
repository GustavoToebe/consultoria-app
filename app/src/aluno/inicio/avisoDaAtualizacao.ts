import { router } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';

import type { ProximaAtualizacao } from '../../dominio/proximaAtualizacao';
import type { Aviso } from './CartaoDeAviso';

/**
 * O aviso da atualização no Início (pedido do Saraiva, 01/12; no cartão dos avisos desde 23/12). Antes do dia, o cartão
 * inteiro é o link, com a seta; no dia e atrasada, "Enviar". Quem monta decide se há o que mostrar
 * (`dominio/proximaAtualizacao`, lida da cópia do `AlunoProvider`: funciona sem internet).
 */
export function avisoDaAtualizacao({ situacao, titulo, detalhe, destino }: ProximaAtualizacao): Aviso {
  const abrir = () => router.navigate(destino);
  const base = { testID: 'aviso-atualizacao', titulo, detalhe, Icone: CalendarDays };
  if (situacao === 'FUTURA') {
    return { ...base, cor: 'acao', link: { href: destino, rotuloAcessivel: `${titulo}: ${detalhe}. Ver a atualização`, aoTocar: abrir } };
  }
  const atrasada = situacao === 'ATRASADA';
  return {
    ...base,
    cor: atrasada ? 'perigo' : 'acao',
    selo: atrasada ? { texto: 'Atrasada', tipo: 'perigo' } : { texto: 'Hoje', tipo: 'neutro' },
    acao: { rotulo: 'Enviar', rotuloAcessivel: 'Enviar a atualização', aoTocar: abrir },
  };
}
