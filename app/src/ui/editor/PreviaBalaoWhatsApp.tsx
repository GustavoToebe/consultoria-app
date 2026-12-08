import { Fragment, useMemo } from 'react';
import { StyleSheet, Text as Trecho, View } from 'react-native';

import { whatsappParaHtml } from '../../dominio/tagsDeLayout';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Texto } from '../Texto';

export interface PreviaBalaoWhatsAppProps {
  textoRenderizado: string;
  titulo?: string;
}

interface SegmentoBalao {
  tipo: 'texto' | 'b' | 'i' | 's' | 'code' | 'br';
  texto?: string;
}

function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parsearHtmlWhatsApp(html: string): SegmentoBalao[] {
  if (!html) return [];
  const segmentos: SegmentoBalao[] = [];
  const regex = /<br>|<(b|i|s|code)>([\s\S]*?)<\/\1>/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    if (m.index > ultimo) {
      segmentos.push({ tipo: 'texto', texto: decodificarEntidades(html.slice(ultimo, m.index)) });
    }
    if (m[0] === '<br>') {
      segmentos.push({ tipo: 'br' });
    } else {
      const tag = m[1] as 'b' | 'i' | 's' | 'code';
      segmentos.push({ tipo: tag, texto: decodificarEntidades(m[2]) });
    }
    ultimo = regex.lastIndex;
  }
  if (ultimo < html.length) {
    segmentos.push({ tipo: 'texto', texto: decodificarEntidades(html.slice(ultimo)) });
  }
  return segmentos;
}

export function PreviaBalaoWhatsApp({
  textoRenderizado,
  titulo = 'Prévia no WhatsApp',
}: PreviaBalaoWhatsAppProps) {
  const { cores, modo } = useTema();
  const escuro = modo === 'ESCURO';

  const segmentos = useMemo(
    () => parsearHtmlWhatsApp(whatsappParaHtml(textoRenderizado)),
    [textoRenderizado],
  );

  const fundoConversa = escuro ? '#0B141A' : '#EFEAE2';
  const fundoBalao = escuro ? '#005C4B' : '#D9FDD3';
  const corTextoBalao = escuro ? '#E9EDEF' : '#111B21';
  const corHora = escuro ? 'rgba(233, 237, 239, 0.72)' : 'rgba(17, 27, 33, 0.6)';
  const fundoCodigo = escuro ? 'rgba(0, 0, 0, 0.28)' : 'rgba(17, 27, 33, 0.08)';

  return (
    <View
      style={[
        estilos.container,
        { backgroundColor: cores.superficie, borderColor: cores.divisor },
      ]}>
      <Texto variante="secao" nivel={3} style={{ color: cores.texto }}>
        {titulo}
      </Texto>

      <View
        style={[
          estilos.conversa,
          { backgroundColor: fundoConversa, borderColor: cores.divisor },
        ]}>
        <View style={[estilos.balao, { backgroundColor: fundoBalao }]}>
          {segmentos.length === 0 ? (
            <Texto variante="pequeno" style={{ color: corHora }}>
              Digite a mensagem para ver a prévia aqui.
            </Texto>
          ) : (
            <Texto style={[estilos.textoBalao, { color: corTextoBalao }]}>
              {segmentos.map((seg, i) => {
                if (seg.tipo === 'br') return <Fragment key={i}>{'\n'}</Fragment>;
                if (seg.tipo === 'b') {
                  return (
                    <Trecho key={i} style={estilos.negrito}>
                      {seg.texto}
                    </Trecho>
                  );
                }
                if (seg.tipo === 'i') {
                  return (
                    <Trecho key={i} style={estilos.italico}>
                      {seg.texto}
                    </Trecho>
                  );
                }
                if (seg.tipo === 's') {
                  return (
                    <Trecho key={i} style={estilos.tachado}>
                      {seg.texto}
                    </Trecho>
                  );
                }
                if (seg.tipo === 'code') {
                  return (
                    <Trecho key={i} style={[estilos.codigo, { backgroundColor: fundoCodigo }]}>
                      {seg.texto}
                    </Trecho>
                  );
                }
                return <Fragment key={i}>{seg.texto}</Fragment>;
              })}
            </Texto>
          )}
          <View style={estilos.rodapeBalao}>
            <Texto variante="pequeno" style={{ color: corHora, fontSize: 11 }}>
              10:42 ✓✓
            </Texto>
          </View>
        </View>
      </View>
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
  conversa: {
    borderWidth: 1,
    borderRadius: RAIO,
    padding: espaco(2),
    minHeight: 180,
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
  },
  balao: {
    maxWidth: '92%',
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
