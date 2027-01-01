import { Dumbbell, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Sessao } from '../../api/tipos';
import { partesDaSessao } from '../../dominio/abasDasSessoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { DestinoDeArraste, type DestinosDeArraste, useArrasteDaLista } from '../../ui/ArrasteDaLista';
import { ChipArrastavel } from '../../ui/ChipArrastavel';
import { FaixaDeChips } from '../../ui/FaixaDeChips';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ChipDaSessao, estilosDoChip, ICONE_DA_SESSAO } from './ChipDaSessao';

interface Props {
  sessoes: Sessao[];
  selecionada: string | null;
  /** Uids das sessões com erro de validação (ponto vermelho). */
  comProblema: ReadonlySet<string>;
  aoSelecionar: (uid: string) => void;
  /** "+ Sessão" no fim; sem ele (a visualização do treino, Frente 4) a faixa só troca de sessão. */
  aoAdicionar?: () => void;
  /**
   * Arrastar o chip para reordenar (21/12), pela alça ⠿ dele ou por ele inteiro (22/12); sem ele (a visualização) não há
   * alça nem arraste. Devolve o Desfazer do aviso.
   */
  aoMover?: (de: number, para: number) => () => void;
  /** As outras abas recebem um exercício arrastado da lista (o "Mover para outra sessão"). */
  destinosDeArraste?: DestinosDeArraste;
}

/**
 * Uma sessão por vez, em abas (proposta de 27/11): ícone + dia curto (secundário) + nome (pleno) + quantos exercícios,
 * que quebram linha no PC e rolam no celular. O dia de descanso fica discreto (cama, tudo em texto secundário, sem
 * contagem). A aba ativa usa o destaque da cor de ação (`acaoSuave` com contorno `acao`), ponto vermelho nas sessões com
 * erro e "+ Sessão" tracejado no fim. Os totais do plano ficam no cabeçalho "Sessões" (`ContadoresDoTreino`) e os da
 * sessão aberta, no cabeçalho dela (`CartaoSessao`).
 */
export function SeletorDeSessoes({ sessoes, selecionada, comProblema, aoSelecionar, aoAdicionar, aoMover, destinosDeArraste }: Props) {
  const { cores } = useTema();
  // Os chips quebram linha no PC (`linhas`); no celular são uma fileira só, que a mesma regra atende.
  const arraste = useArrasteDaLista({ total: aoMover ? sessoes.length : 0, eixo: 'linhas', folga: espaco(0.5), aoSoltar: (de, para) => aoMover?.(de, para) });
  return (
    <View style={estilos.barra}>
      <View style={estilos.rolagem}><FaixaDeChips quebrar accessibilityRole="tablist" accessibilityLabel="Sessões do plano">
        {sessoes.map((s, i) => {
          const partes = partesDaSessao(s, i);
          const erro = comProblema.has(s.uid);
          const chip = (
            <ChipDaSessao papel="tab" Icone={ICONE_DA_SESSAO[s.tipo] ?? Dumbbell} apoio={partes.dia} nome={partes.nome}
              // Descanso não tem contagem.
              contagem={partes.descanso ? null : s.exercicios.length} apagado={partes.descanso} ativo={s.uid === selecionada} erro={erro} comAlca={arraste.ativo}
              rotuloAcessivel={`${partes.rotuloAcessivel}${erro ? ', precisa corrigir' : ''}`}
              // Soltar depois de arrastar não vale também como clique.
              aoTocar={() => { if (!arraste.arrastouHaPouco()) aoSelecionar(s.uid); }} />
          );
          return (
            <ChipArrastavel key={s.uid} arraste={arraste} indice={i} aberta={s.uid === selecionada}>
              {destinosDeArraste ? <DestinoDeArraste destinos={destinosDeArraste} chave={s.uid}>{chip}</DestinoDeArraste> : chip}
            </ChipArrastavel>
          );
        })}
        {aoAdicionar ? <Pressable
          accessibilityRole="button"
          accessibilityLabel="Adicionar sessão"
          onPress={aoAdicionar}
          style={(st) => [
            estilosDoChip.chip,
            estilos.adicionar,
            { borderColor: cores.bordaCampo, backgroundColor: sobre(st) ? cores.sobre : 'transparent' },
          ]}>
          <Plus size={16} color={cores.texto} strokeWidth={2} />
          <Texto style={[estilosDoChip.nome, { color: cores.texto }]}>Sessão</Texto>
        </Pressable> : null}
      </FaixaDeChips></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  rolagem: { flex: 1, flexGrow: 1 },
  adicionar: { borderStyle: 'dashed' },
});
