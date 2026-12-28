import { CircleCheck, Crosshair, PersonStanding, TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ehPadrao, PASSO_DO_ZOOM, type Enquadramento, type Sentido } from '../../dominio/enquadramento';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { IconeBotao } from '../../ui/IconeBotao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { ControlesDoEnquadramento, SetasDeMover } from '../ControlesDoEnquadramento';

export const APROXIMADO = 'Não deu para igualar tudo: chegamos o mais perto possível.';

/** A foto tocada na prévia, com o ajuste que está valendo. */
export interface FotoDaVez {
  rotulo: string;
  ajuste: Enquadramento;
  /** Fatores de zoom até onde ela (ou o grupo, com "juntas") pode ir. */
  limites: { minimo: number; maximo: number };
  /** Os ajustes que o "Restaurar" desfaz (o grupo inteiro, com "juntas"). */
  ajustes: readonly Enquadramento[];
  /** Ligado ou não; `null` = não vale aqui (sem moldura, o quadro é o da imagem). */
  inteira: boolean | null;
}

/** Aba "Ajustar" da folha "Criar imagem": alinhar os corpos, a foto tocada e, recolhido, o que quase ninguém precisa. */
export function AbaDeAjustar({ motivo, alinhamento, comPontos, foto, duas, juntas, aoAlinhar, aoCorrigir, aoZoom, aoGirar, aoRestaurar, aoMexer, aoMudarJuntas, aoMudarInteira, aoMover }: {
  /** Por que ainda não se ajusta nada (as fotos não abriram). */
  motivo?: string;
  alinhamento: { aproximado: boolean } | null;
  /** Há pontos marcados nas fotos desta imagem. */
  comPontos: boolean;
  foto: FotoDaVez | null;
  duas: boolean;
  juntas: boolean;
  aoAlinhar: () => void;
  aoCorrigir: () => void;
  /** Fator sobre o zoom de agora; `dizer`: o leitor de tela ouve o zoom novo. */
  aoZoom: (fator: number, dizer?: boolean) => void;
  aoGirar: (sentido: Sentido) => void;
  aoRestaurar: () => void;
  aoMexer: (ativo: boolean) => void;
  aoMudarJuntas: (juntas: boolean) => void;
  aoMudarInteira: (inteira: boolean) => void;
  aoMover: (direcaoX: -1 | 0 | 1, direcaoY: -1 | 0 | 1) => void;
}) {
  const { cores } = useTema();
  const Icone = alinhamento?.aproximado ? TriangleAlert : CircleCheck;
  return (
    <View style={estilos.aba}>
      <View style={estilos.pilha}>
        <View style={estilos.linha}>
          <View style={estilos.cresce}>
            <Botao rotulo="Alinhar corpos" tipo="acao" Icone={PersonStanding} cheio desabilitado={!!motivo} aoTocar={aoAlinhar} />
          </View>
          {comPontos && !motivo ? <IconeBotao Icone={Crosshair} rotulo="Corrigir os pontos" dica="Corrigir os pontos" moldura aoTocar={aoCorrigir} /> : null}
        </View>
        {motivo ? <Texto variante="pequeno" role="status">{motivo}</Texto> : alinhamento ? (
          <View style={estilos.resultado}>
            <Icone size={16} color={alinhamento.aproximado ? cores.atencao : cores.sucesso} strokeWidth={2.5} style={estilos.icone} aria-hidden />
            <Texto variante="suave" style={estilos.encolhe}>{alinhamento.aproximado ? APROXIMADO : 'Corpos alinhados: mesmo tamanho e mesma altura.'}</Texto>
          </View>
        ) : <Texto variante="pequeno">Deixa os corpos do mesmo tamanho e na mesma altura.</Texto>}
      </View>
      {foto ? (
        <View testID="controles-da-foto" role="group" accessibilityLabel={`Ajustar foto de ${foto.rotulo}`} style={estilos.pilha}>
          <Texto variante="rotulo" cor={cores.texto}>Foto de {foto.rotulo}</Texto>
          <ControlesDoEnquadramento
            zoom={foto.ajuste.zoom}
            minimo={foto.ajuste.zoom * foto.limites.minimo}
            maximo={foto.ajuste.zoom * foto.limites.maximo}
            padrao={foto.ajustes.every(ehPadrao)}
            motivoDoMinimo="Menos que isso deixaria uma faixa vazia na foto."
            aoZoom={(z) => aoZoom(z / foto.ajuste.zoom)}
            aoPasso={(d) => aoZoom((foto.ajuste.zoom + d * PASSO_DO_ZOOM) / foto.ajuste.zoom, true)}
            aoGirar={aoGirar}
            aoRestaurar={aoRestaurar}
            aoMexer={aoMexer}
          />
        </View>
      ) : motivo ? null : <Texto variante="suave">Toque numa foto da prévia para aproximar, mover ou girar.</Texto>}
      <SecaoRecolhivel titulo="Mais ajustes" resumo={juntas ? 'As fotos se mexem juntas' : undefined}>
        <Interruptor rotulo={duas ? 'Mexer nas duas juntas' : 'Mexer em todas juntas'} valor={juntas} aoMudar={aoMudarJuntas} />
        {foto && foto.inteira !== null ? <Interruptor rotulo="Ver a foto inteira" valor={foto.inteira} aoMudar={aoMudarInteira} /> : null}
        {foto ? <SetasDeMover aoMover={aoMover} /> : null}
      </SecaoRecolhivel>
    </View>
  );
}

const estilos = StyleSheet.create({
  aba: { gap: espaco(2) },
  pilha: { gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  cresce: { flexGrow: 1 },
  encolhe: { flexShrink: 1 },
  resultado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  icone: { marginTop: 2 },
});
