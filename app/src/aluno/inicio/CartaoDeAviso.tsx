import type { LucideIcon } from 'lucide-react-native';
import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { contornoDoCartao } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, misturar, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo, type TipoSelo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const CIRCULO = 40;

interface Props {
  testID: string;
  titulo: string;
  /** Uma linha só (corta com reticências). */
  subtitulo: string;
  Icone: LucideIcon;
  /** Cor do aviso: o ícone e o círculo (a cor a 16% sobre o cartão). */
  cor: string;
  /** Só no que pede ação do aluno (âmbar). Vai na linha do subtítulo, para o cabeçalho ter a mesma altura em todos. */
  selo?: { texto: string; tipo: TipoSelo };
  acao: { rotulo: string; rotuloAcessivel?: string; aoTocar: () => void; carregando?: boolean };
  /** "×" para dispensar; ausente = o aviso não se dispensa (contrato para assinar). */
  dispensar?: { rotulo: string; aoTocar: () => void };
}

/**
 * Cartão de aviso do topo do Início do aluno (15/12): ícone num círculo da cor do aviso, título, subtítulo de uma linha,
 * selo opcional e a ação tonal (`acao`) sempre na ponta direita. O "×", quando existe, fica antes da ação, para a ação
 * ficar no mesmo lugar nos avisos que se dispensam e nos que não. Cartão neutro (superfície e contorno de sempre).
 */
export function CartaoDeAviso({ testID, titulo, subtitulo, Icone, cor, selo, acao, dispensar }: Props) {
  const { cores, bordas, preferencias } = useTema();
  return (
    <View testID={testID} role="region" aria-label={titulo}
      style={[estilos.cartao, { backgroundColor: cores.superficie, borderWidth: bordas.bloco, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra }]}>
      <View testID={`${testID}-cabecalho`} style={estilos.cabecalho}>
        <View testID={`${testID}-icone`} aria-hidden style={[estilos.circulo, { backgroundColor: misturar(cores.superficie, cor, 0.16) }]}>
          <Icone size={20} color={cor} strokeWidth={2} />
        </View>
        <View style={estilos.textos}>
          <Texto variante="bloco" nivel={2}>{titulo}</Texto>
          <View style={estilos.linha}>
            {selo ? <Selo texto={selo.texto} tipo={selo.tipo} /> : null}
            <Texto variante="suave" numberOfLines={1} style={estilos.subtitulo}>{subtitulo}</Texto>
          </View>
        </View>
      </View>
      <View style={estilos.acoes}>
        {dispensar ? <IconeBotao Icone={X} rotulo={dispensar.rotulo} aoTocar={dispensar.aoTocar} /> : null}
        <Botao testID={`${testID}-acao`} rotulo={acao.rotulo} rotuloAcessivel={acao.rotuloAcessivel} tipo="acao" carregando={acao.carregando} aoTocar={acao.aoTocar} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5), borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2) },
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  circulo: { width: CIRCULO, height: CIRCULO, borderRadius: CIRCULO / 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  // Ícone preso ao topo: com o título em duas linhas ele não desce. Mesma altura da linha com e sem o selo (o selo tem 22).
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 22 },
  subtitulo: { flexShrink: 1, minWidth: 0 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), marginLeft: 'auto' },
});
