import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { EstiloDoElo, Rank } from '../api/gamificacaoTipos';
import type { MolduraDoPerfil } from '../dominio/perfilDaComunidade';
import { useTema } from '../tema/TemaProvider';
import { tonsDaPatente } from '../ui/EnfeitesDaPatente';
import { Patente } from '../ui/Patente';

const LINHA = 2;
const GROSSA = 5;
const FOLGA = 3;

/**
 * Moldura da foto do perfil na Comunidade, na cor de destaque do aluno. Cada moldura tem uma FORMA própria (linha fina, duas
 * linhas, traços, linha larga), para nunca depender só da cor; o nome dela vem sempre escrito ao lado. A dupla são dois anéis
 * porque o `borderStyle` do React Native não tem "double". `tamanho` é o do conteúdo (a foto); a moldura cresce por fora.
 */
export function MolduraDaFoto({ moldura, cor, tamanho, children }: { moldura: MolduraDoPerfil; cor: string; tamanho: number; children: ReactNode }) {
  const anel = (dentro: number, largura: number, conteudo: ReactNode, tracejada = false) => {
    const lado = dentro + 2 * (largura + FOLGA);
    return (
      <View style={[estilos.anel, { width: lado, height: lado, borderRadius: lado / 2, borderWidth: largura, borderColor: cor, borderStyle: tracejada ? 'dashed' : 'solid' }]}>
        {conteudo}
      </View>
    );
  };
  if (moldura === 'DUPLA') return anel(tamanho + 2 * (LINHA + FOLGA), LINHA, anel(tamanho, LINHA, children));
  if (moldura === 'GROSSA') return anel(tamanho, GROSSA, children);
  return anel(tamanho, LINHA, children, moldura === 'TRACEJADA');
}

/**
 * A moldura do rank final da temporada anterior: dois anéis nas cores da patente e o símbolo embaixo, que diz qual é sem
 * depender da cor. Mede o mesmo que a "Dupla", fora o símbolo, que passa um pouco da borda.
 */
export function MolduraDoRank({ rank, estilo, tamanho, children }: { rank: Rank; estilo?: EstiloDoElo; tamanho: number; children: ReactNode }) {
  const { luz, cor } = tonsDaPatente(rank.codigo, useTema().modo);
  const simbolo = Math.max(24, Math.round(tamanho * 0.36));
  return (
    <View testID="moldura-do-rank">
      <MolduraDaFoto moldura="SIMPLES" cor={luz} tamanho={tamanho + 2 * (LINHA + FOLGA)}>
        <MolduraDaFoto moldura="SIMPLES" cor={cor} tamanho={tamanho}>{children}</MolduraDaFoto>
      </MolduraDaFoto>
      <View style={[estilos.simbolo, { marginLeft: -simbolo / 2, bottom: -simbolo / 4 }]}><Patente patente={rank} estilo={estilo} tamanho={simbolo} /></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  simbolo: { position: 'absolute', left: '50%' },
  anel: { alignItems: 'center', justifyContent: 'center' },
});
