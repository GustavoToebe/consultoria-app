import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { coresDaSelecao } from '../../ui/selecao';
import { Texto } from '../../ui/Texto';

/** Algarismos com a mesma largura, na fonte do texto (a Agenda não usa a mono desde 22/12). */
export const TABULAR = { fontVariant: ['tabular-nums' as const] };

interface Props {
  dia: number;
  hoje: boolean;
  /** A data aberta: seleção neutra (contorno). Hoje aberto continua o círculo cheio. */
  marcado?: boolean;
  /** Dia de fora do mês. */
  apagado?: boolean;
  forte?: boolean;
  /** Diâmetro do círculo. */
  tamanho?: number;
  grande?: boolean;
  /** Fundo do dia comum com o mouse em cima (o mini calendário). */
  fundo?: string;
}

/**
 * O número do dia, igual na grade, no Mês, no Ano e no mini calendário (22/12): hoje é o número dentro de um círculo
 * preenchido na cor de ação, como no cartão Agenda do Início. O nome acessível de quem o usa diz "hoje".
 */
export function NumeroDoDia({ dia, hoje, marcado = false, apagado = false, forte = false, tamanho = 28, grande = false, fundo }: Props) {
  const { cores } = useTema();
  const selecao = coresDaSelecao(cores, true);
  return (
    <View testID={hoje ? 'hoje-no-circulo' : undefined} style={[estilos.numero, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 },
      hoje ? { backgroundColor: cores.acao } : marcado ? { backgroundColor: selecao.fundo, borderWidth: 1, borderColor: selecao.borda } : fundo ? { backgroundColor: fundo } : null]}>
      <Texto variante={grande ? 'bloco' : 'pequeno'} style={[TABULAR, (hoje || marcado || forte) && estilos.forte]}
        cor={hoje ? cores.sobreAcao : marcado ? selecao.texto : apagado ? cores.textoSuave : cores.texto}>{String(dia)}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  numero: { alignItems: 'center', justifyContent: 'center' },
  forte: { fontFamily: fontes.semi },
});
