import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';

import { subtituloDoContrato } from '../../dominio/avisosDoInicio';
import { seloDoContratoDoAluno } from '../../dominio/contratos';
import { useSessao } from '../../sessao/SessaoProvider';
import type { Aviso } from '../inicio/CartaoDeAviso';
import { useContratosDoAluno, useRecarregarContratosAoFocar } from './ContratosDoAlunoProvider';

/**
 * "Contrato para assinar" nos avisos do Início quando há contrato `PENDENTE` do aluno: o selo âmbar (com o prazo, quando há;
 * vermelho com o prazo terminado), o nome do contrato (genérico ou vazio vira "Enviado por <consultoria>") e "Ler e assinar",
 * que abre `/aluno/contrato/[id]`. Não se dispensa: some quando o aluno assina.
 */
export function useAvisoDoContrato(): Aviso | null {
  useRecarregarContratosAoFocar();
  const { contratos } = useContratosDoAluno();
  const { marca } = useSessao();

  const pendentes = (contratos ?? []).filter((c) => c.situacao === 'PENDENTE' && c.signatario === 'ALUNO');
  if (pendentes.length === 0) return null;

  const principal = pendentes[0];
  const outros = pendentes.length - 1;
  const selo = seloDoContratoDoAluno(principal);
  return {
    testID: 'cartao-contrato-pendente-inicio',
    titulo: 'Contrato para assinar',
    detalhe: subtituloDoContrato(principal.titulo, marca?.nome) + (outros > 0 ? ` (+${outros} pendente${outros > 1 ? 's' : ''})` : ''),
    Icone: FileText,
    cor: selo.tipo === 'perigo' ? 'perigo' : 'atencao',
    selo,
    acao: { rotulo: 'Ler e assinar', aoTocar: () => router.push(`/aluno/contrato/${encodeURIComponent(principal.id)}` as never) },
  };
}
