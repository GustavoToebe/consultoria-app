import { CircleCheck, Crosshair, Hand, PersonStanding, TriangleAlert, ZoomIn } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';

export const APROXIMADO = 'Não deu para igualar tudo: chegamos o mais perto possível.';

const VAO = espaco(1);
/** Largura da coluna da prévia a partir da qual o resultado cabe ao lado do botão, e a dica numa linha só. */
const LARGURA_EM_LINHA = 560;
/** Duas linhas do texto pequeno: o resultado mais comprido, na coluna estreita. */
const ALTURA_DO_RESULTADO = 36;
const ALTURA_DA_DICA_EMPILHADA = 112;

/** O que este bloco toma da coluna da prévia quando ela fica ao lado dos controles. */
export function alturaDoAlinhar(largura: number, comDica: boolean): number {
  const emLinha = largura >= LARGURA_EM_LINHA;
  const dica = comDica ? VAO + (emLinha ? ALVO_TOQUE : ALTURA_DA_DICA_EMPILHADA) : 0;
  return VAO + ALVO_TOQUE + (emLinha ? 0 : VAO + ALTURA_DO_RESULTADO) + dica;
}

/**
 * Embaixo da prévia, à vista em qualquer aba: "Alinhar corpos", o que aconteceu (ou por que ainda não dá) e, na primeira vez,
 * a dica de como mexer nas fotos. O lugar do resultado é fixo: alinhar não move a prévia nem as abas.
 */
export function AlinharJuntoDaPrevia({ motivo, alinhamento, comPontos, comDica, largura, aoAlinhar, aoCorrigir, aoEntender }: {
  /** Por que ainda não se alinha nada (as fotos não abriram). */
  motivo?: string;
  alinhamento: { aproximado: boolean } | null;
  /** Há pontos marcados nas fotos desta imagem. */
  comPontos: boolean;
  comDica: boolean;
  /** Da coluna da prévia. */
  largura: number;
  aoAlinhar: () => void;
  aoCorrigir: () => void;
  aoEntender: () => void;
}) {
  const { cores } = useTema();
  const emLinha = largura >= LARGURA_EM_LINHA;
  const Icone = alinhamento?.aproximado ? TriangleAlert : CircleCheck;
  const comMouse = Platform.OS === 'web' && emLinha;
  const resultado = motivo ? <Texto variante="pequeno" role="status">{motivo}</Texto> : alinhamento ? (
    <View style={estilos.resultado}>
      <Icone size={16} color={alinhamento.aproximado ? cores.atencao : cores.sucesso} strokeWidth={2.5} style={estilos.icone} aria-hidden />
      <Texto variante="pequeno" style={estilos.encolhe}>{alinhamento.aproximado ? APROXIMADO : 'Corpos alinhados: mesmo tamanho e mesma altura.'}</Texto>
    </View>
  ) : comDica ? null : <Texto variante="pequeno">Deixa os corpos do mesmo tamanho e na mesma altura.</Texto>;
  return (
    <View testID="alinhar-junto-da-previa" style={estilos.bloco}>
      <View style={estilos.linha}>
        <View style={emLinha ? null : estilos.cresce}>
          <Botao rotulo="Alinhar corpos" tipo="acao" Icone={PersonStanding} cheio={!emLinha} desabilitado={!!motivo} aoTocar={aoAlinhar} />
        </View>
        {comPontos && !motivo ? <IconeBotao Icone={Crosshair} rotulo="Corrigir os pontos" dica="Corrigir os pontos" moldura aoTocar={aoCorrigir} /> : null}
        {emLinha ? <View style={estilos.encolhe}>{resultado}</View> : null}
      </View>
      {!emLinha && !(comDica && !resultado) ? <View style={estilos.lugarDoResultado}>{resultado}</View> : null}
      {comDica ? (
        <View testID="dica-da-primeira-vez" style={estilos.linha}>
          <View style={estilos.cresce}>
            <ListaComIcones compacta colunas={emLinha ? 3 : 1} itens={[
              { icone: Hand, texto: comMouse ? 'Arraste a foto para mover.' : 'Toque na foto e arraste para mover.' },
              { icone: ZoomIn, texto: comMouse ? 'Aproxime com a roda do mouse.' : 'Aproxime com dois dedos.' },
              { icone: PersonStanding, texto: 'Alinhe os corpos marcando dois pontos.' },
            ]} />
          </View>
          <Botao rotulo="Entendi" tipo="secundario" tamanho="pequeno" aoTocar={aoEntender} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: VAO },
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO, minHeight: ALVO_TOQUE },
  cresce: { flexGrow: 1, flexShrink: 1 },
  encolhe: { flexShrink: 1 },
  lugarDoResultado: { minHeight: ALTURA_DO_RESULTADO },
  resultado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  icone: { flexShrink: 0 },
});
