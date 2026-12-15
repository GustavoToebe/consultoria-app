import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';

import { subtituloDoContrato } from '../../dominio/avisosDoInicio';
import { seloDoContratoDoAluno } from '../../dominio/contratos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { CartaoDeAviso } from '../inicio/CartaoDeAviso';
import { useContratosDoAluno, useRecarregarContratosAoFocar } from './ContratosDoAlunoProvider';

export const TITULO_DO_CONTRATO_PENDENTE = 'Contrato para assinar';

/**
 * "Contrato para assinar" no topo do Início do aluno quando há contrato `PENDENTE` do aluno: o selo âmbar (com o prazo,
 * quando há), o nome do contrato (genérico ou vazio vira "Enviado por <consultoria> · há N dias") e "Ler e assinar", que
 * abre `/aluno/contrato/[id]`. Não se dispensa: some quando o aluno assina.
 */
export function CartaoContratoPendenteInicio() {
  useRecarregarContratosAoFocar();
  const { contratos } = useContratosDoAluno();
  const { marca } = useSessao();
  const { cores } = useTema();

  const pendentes = (contratos ?? []).filter((c) => c.situacao === 'PENDENTE' && c.signatario === 'ALUNO');
  if (pendentes.length === 0) return null;

  const principal = pendentes[0];
  const outros = pendentes.length - 1;
  return (
    <CartaoDeAviso
      testID="cartao-contrato-pendente-inicio"
      titulo={TITULO_DO_CONTRATO_PENDENTE}
      subtitulo={subtituloDoContrato(principal.titulo, marca?.nome, principal.geradoEm) + (outros > 0 ? ` (+${outros} pendente${outros > 1 ? 's' : ''})` : '')}
      Icone={FileText}
      cor={cores.atencao}
      selo={seloDoContratoDoAluno(principal)}
      acao={{ rotulo: 'Ler e assinar', aoTocar: () => router.push(`/aluno/contrato/${encodeURIComponent(principal.id)}` as never) }}
    />
  );
}
