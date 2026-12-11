import { ScrollView, StyleSheet, Text as Trecho, View } from 'react-native';

import { trechosDoWhatsApp, type EstiloDoTrecho } from '../../dominio/previaDoWhatsApp';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Texto } from '../Texto';
import { CORES_DO_BALAO } from './coresDoBalao';

export interface PreviaBalaoWhatsAppProps {
  textoRenderizado: string;
  titulo?: string;
  /**
   * A conversa ocupa a altura que o pai der (a coluna do Editar layout, 11/12) e rola por dentro quando o balão passa dela.
   * Sem isto, a altura do balão (a folha de escolher o layout).
   */
  preencher?: boolean;
}

/**
 * Prévia de uma mensagem do WhatsApp: a conversa com o fundo do app e o balão de quem envia, à direita, com no máximo 75%
 * da largura (como no WhatsApp) e a formatação desenhada trecho a trecho (`dominio/previaDoWhatsApp`, sem HTML).
 */
export function PreviaBalaoWhatsApp({ textoRenderizado, titulo = 'Prévia no WhatsApp', preencher = false }: PreviaBalaoWhatsAppProps) {
  const { cores, modo } = useTema();
  const balao = modo === 'ESCURO' ? CORES_DO_BALAO.escuro : CORES_DO_BALAO.claro;
  const trechos = trechosDoWhatsApp(textoRenderizado);
  const estiloDe = (e: EstiloDoTrecho) => [
    e.negrito ? estilos.negrito : null,
    e.italico ? estilos.italico : null,
    e.tachado ? estilos.tachado : null,
    e.mono ? [estilos.codigo, { backgroundColor: balao.codigo }] : null,
  ];

  return (
    <View style={[estilos.container, preencher ? estilos.cresce : null, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
        {titulo}
      </Texto>
      <ScrollView
        style={[estilos.conversa, preencher ? estilos.cresce : null, { backgroundColor: balao.conversa, borderColor: cores.divisor }]}
        contentContainerStyle={estilos.conteudoConversa}>
        <View style={[estilos.balao, { backgroundColor: balao.balao }]}>
          {trechos.length === 0 ? (
            <Texto variante="pequeno" style={{ color: balao.secundario }}>
              Digite a mensagem para ver a prévia aqui.
            </Texto>
          ) : (
            <Texto style={[estilos.textoBalao, { color: balao.texto }]}>
              {trechos.map((t, i) => (
                <Trecho key={i} style={estiloDe(t.estilo)}>{t.texto}</Trecho>
              ))}
            </Texto>
          )}
          <View style={estilos.rodapeBalao}>
            {/* Hora e ✓✓ de enfeite: não são dado da mensagem, ficam fora da leitura. */}
            <Texto variante="pequeno" aria-hidden style={{ color: balao.secundario, fontSize: 12 }}>
              10:42 ✓✓
            </Texto>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(2),
    gap: espaco(1.5),
  },
  cresce: { flex: 1, minHeight: 0 },
  conversa: {
    borderWidth: 1,
    borderRadius: RAIO,
    minHeight: 180,
  },
  conteudoConversa: {
    padding: espaco(2),
    alignItems: 'flex-end',
  },
  balao: {
    maxWidth: '75%',
    minWidth: 120,
    borderRadius: 12,
    borderTopRightRadius: 4,
    paddingHorizontal: espaco(1.5),
    paddingVertical: espaco(1.25),
    gap: espaco(0.5),
  },
  textoBalao: {
    fontSize: 15,
    lineHeight: 21,
  },
  negrito: {
    fontFamily: fontes.negrito,
  },
  italico: {
    fontStyle: 'italic',
  },
  tachado: {
    textDecorationLine: 'line-through',
  },
  codigo: {
    fontFamily: fontes.mono,
    fontSize: 13,
  },
  rodapeBalao: {
    alignItems: 'flex-end',
  },
});
