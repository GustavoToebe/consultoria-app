import { CircleCheck, type LucideIcon, UserX } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { ItemAberto } from './useItemAberto';

type Presenca = 'REALIZADO' | 'FALTOU';

/**
 * "Realizado" e "Falta" na base do balão: dois botões lado a lado (grupo de rádios com o estado lido pelo leitor de tela),
 * cada um com o alvo de 44 px; o escolhido ganha a cor da situação (sucesso e alerta, o mesmo par de cores do selo) e o
 * outro fica na superfície com contorno. Só com um aluno, depois do início, com `AGENDA_ALTERAR` e com o compromisso de pé.
 * Tocar no escolhido volta para agendado. Em grupo, a presença é por aluno, nos detalhes.
 */
// shortcut: sem navegação por setas dentro do grupo (cada botão é uma parada do Tab), trocar se o grupo passar de dois botões.
export function PresencaRapida({ aberto, aoAbrirDetalhes }: { aberto: ItemAberto; aoAbrirDetalhes?: () => void }) {
  const c = aberto.compromisso;
  if (!c || c.cancelado || !aberto.podeAlterar || !aberto.comecou) return null;
  if (c.participantes.length > 1) {
    return aoAbrirDetalhes ? <Botao rotulo="Marcar presença por aluno" tipo="secundario" aoTocar={aoAbrirDetalhes} /> : null;
  }
  const p = c.participantes[0];
  if (!p || p.situacao === 'CANCELADO') return null;
  const valor: Presenca | null = p.situacao === 'REALIZADO' || p.situacao === 'FALTOU' ? p.situacao : null;
  const ocupado = aberto.enviando !== null;
  const mudar = (v: Presenca) => aberto.marcar(p, v === valor ? { situacao: 'AGENDADO', rotulo: 'Voltar para agendado' }
    : v === 'REALIZADO' ? { situacao: v, rotulo: 'Marcar realizado' } : { situacao: v, rotulo: 'Marcar falta' });
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo">Presença</Texto>
      <View role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel="Presença" style={estilos.grupo}>
        <Opcao rotulo="Realizado" Icone={CircleCheck} tom="sucesso" ativa={valor === 'REALIZADO'} desabilitada={ocupado} aoTocar={() => mudar('REALIZADO')} />
        <Opcao rotulo="Falta" Icone={UserX} tom="atencao" ativa={valor === 'FALTOU'} desabilitada={ocupado} aoTocar={() => mudar('FALTOU')} />
      </View>
      {ocupado ? <Texto variante="pequeno" accessibilityLiveRegion="polite">Salvando.</Texto> : null}
    </View>
  );
}

function Opcao({ rotulo, Icone, tom, ativa, desabilitada, aoTocar }: {
  rotulo: string; Icone: LucideIcon; tom: 'sucesso' | 'atencao'; ativa: boolean; desabilitada: boolean; aoTocar: () => void;
}) {
  const { cores } = useTema();
  const suave = tom === 'sucesso' ? cores.sucessoSuave : cores.atencaoSuave;
  return (
    <Pressable role="radio" aria-checked={ativa} accessibilityRole="radio" accessibilityLabel={rotulo} accessibilityState={{ checked: ativa, disabled: desabilitada }}
      disabled={desabilitada} onPress={aoTocar}
      style={(estado) => [estilos.opcao, {
        backgroundColor: ativa ? suave : sobre(estado) && !desabilitada ? cores.superficie3 : cores.superficie,
        borderColor: ativa ? cores[tom] : cores.bordaCampo, opacity: desabilitada ? 0.5 : 1,
      }]}>
      <Icone size={16} color={ativa ? cores[tom] : cores.textoSuave} strokeWidth={2.25} />
      <Texto style={[estilos.texto, { color: ativa ? cores[tom] : cores.texto, fontFamily: ativa ? fontes.semi : fontes.medio }]}>{rotulo}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  campo: { gap: espaco(0.5) },
  grupo: { flexDirection: 'row', gap: espaco(1) },
  opcao: {
    flex: 1, minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75),
    borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1.5),
  },
  texto: { fontSize: 15, lineHeight: 20 },
});
