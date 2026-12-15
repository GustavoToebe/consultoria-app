import { Globe } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTema } from '../../tema/TemaProvider';
import { BANDEIRAS as DA_REGIAO } from './regiao';

type Tabela = Readonly<Record<string, string>>;

let demais: Tabela | null = null;
let pedido: Promise<Tabela> | null = null;

/**
 * As bandeiras fora da região vêm num pedaço à parte (`demais.ts`, ~140 KB de texto), buscado uma vez só, na primeira vez
 * que uma delas é pedida (a lista de países aberta ou um número salvo de fora). Falhou (sem internet na web): tenta de novo
 * na próxima, e até lá fica a moldura vazia.
 */
export function carregarDemaisBandeiras(): Promise<Tabela> {
  pedido ??= import('./demais').then(
    (m) => (demais = m.BANDEIRAS),
    (e: unknown) => { pedido = null; throw e; },
  );
  return pedido;
}

/**
 * Bandeira do país (SVG local 3:2: o Windows não desenha o emoji de bandeira), decorativa: o nome do país vai no rótulo de
 * quem a usa. Brasil e a região estão sempre no pacote; as outras chegam com `carregarDemaisBandeiras`, com a moldura do
 * mesmo tamanho no lugar enquanto isso (nada pula). `iso` nulo (DDI que não está na tabela) = globo.
 */
export function Bandeira({ iso, largura = 24 }: { iso: string | null; largura?: number }) {
  const { cores } = useTema();
  const [, setCarregou] = useState(0);
  const xml = iso ? (DA_REGIAO[iso] ?? demais?.[iso]) : undefined;
  const falta = !!iso && !xml;
  useEffect(() => {
    if (!falta) return undefined;
    let vivo = true;
    carregarDemaisBandeiras().then(() => { if (vivo) setCarregou((n) => n + 1); }, () => undefined);
    return () => { vivo = false; };
  }, [falta]);
  const altura = Math.round((largura * 2) / 3);
  if (!iso) return <View aria-hidden style={[estilos.centro, { width: largura, height: altura }]}><Globe size={altura + 2} color={cores.textoSuave} strokeWidth={2} /></View>;
  return (
    // O fio em volta separa do fundo as bandeiras claras (a branca do Japão no tema claro).
    <View aria-hidden testID={`bandeira-${iso}`} style={[estilos.moldura, { width: largura, height: altura, borderColor: cores.borda }]}>
      {xml ? <SvgXml xml={xml} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
  moldura: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 2, overflow: 'hidden' },
});
