import { router } from 'expo-router';
import { FileSignature } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { seloDoContratoDoAluno } from '../../dominio/contratos';
import { dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Selo } from '../../ui/Selo';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { useContratosDoAluno, useRecarregarContratosAoFocar } from './ContratosDoAlunoProvider';

/**
 * Cartão no topo do Início do aluno quando há contrato `PENDENTE` aguardando assinatura do aluno.
 * Mostra título, prazo/selo e botão "Ler e assinar" levando direto a `/aluno/contrato/[id]`.
 */
export function CartaoContratoPendenteInicio() {
  useRecarregarContratosAoFocar();
  const { contratos } = useContratosDoAluno();
  const { cores, variante, bordas } = useTema();

  const pendentes = (contratos ?? []).filter((c) => c.situacao === 'PENDENTE' && c.signatario === 'ALUNO');
  if (pendentes.length === 0) return null;

  const principal = pendentes[0];
  const selo = seloDoContratoDoAluno(principal);
  const prazoTexto = principal.prazoAte ? `Prazo até ${dataParaTela(dataEmBrasilia(principal.prazoAte))}` : null;
  const pintura = superficiePintada(cores.acao, cores.superficie, variante, cores);

  return (
    <View
      testID="cartao-contrato-pendente-inicio"
      role="region"
      aria-label="Contrato aguardando sua assinatura"
      style={[estilos.cartao, { borderWidth: bordas.bloco, borderColor: pintura.borda, boxShadow: cores.sombra }, fundoPintado(pintura)]}
    >
      <View style={estilos.icone} aria-hidden>
        <FileSignature size={20} color={cores.acao} />
      </View>
      <View style={estilos.textos}>
        <View style={estilos.cabecalho}>
          <Texto variante="bloco" nivel={2}>Contrato aguardando sua assinatura</Texto>
          <Selo texto={selo.texto} tipo={selo.tipo} />
        </View>
        <Texto variante="suave">
          {[principal.titulo, prazoTexto].filter(Boolean).join(' · ')}
          {pendentes.length > 1 ? ` (+${pendentes.length - 1} pendente${pendentes.length - 1 > 1 ? 's' : ''})` : ''}
        </Texto>
      </View>
      <View style={estilos.acoes}>
        <Botao
          rotulo="Ler e assinar"
          tipo="acao"
          aoTocar={() => router.push(`/aluno/contrato/${encodeURIComponent(principal.id)}` as never)}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espaco(1.5),
    borderRadius: RAIO,
    paddingVertical: espaco(1.5),
    paddingHorizontal: espaco(2),
  },
  icone: { alignItems: 'center', justifyContent: 'center' },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: espaco(0.5) },
  cabecalho: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  acoes: { flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' },
});
