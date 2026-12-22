import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextStyle } from 'react-native';

import { escalar } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { DicaDeTexto } from '../ui/DicaDeTexto';
import { Texto } from '../ui/Texto';
import { ESTILOS_TEXTO } from '../ui/tipografia';

const quebra = Platform.OS === 'web' ? { overflowWrap: 'anywhere', hyphens: 'none' } as TextStyle : undefined;
const titulo = ESTILOS_TEXTO.titulo;

export function TituloDoExercicio({ nome, nivel = 1 }: { nome: string; nivel?: 1 | 2 }) {
  const { fatorTexto } = useTema();
  const { fontScale } = useWindowDimensions();
  const [largura, medirLargura] = useState(0);
  const limiteDeDuasLinhas = 2 * escalar(titulo.lineHeight as number, fatorTexto) * Math.min(fontScale, 1.5);
  return (
    <View style={estilos.container} onLayout={(e) => medirLargura(Math.floor(e.nativeEvent.layout.width))}>
      <TituloMedido key={`${nome}|${largura}|${limiteDeDuasLinhas}`} nome={nome} nivel={nivel} limiteDeDuasLinhas={limiteDeDuasLinhas} />
    </View>
  );
}

function TituloMedido({ nome, nivel, limiteDeDuasLinhas }: { nome: string; nivel: 1 | 2; limiteDeDuasLinhas: number }) {
  const [compacto, setCompacto] = useState(false);
  return (
    <Texto variante={compacto ? 'subtitulo' : 'titulo'} nivel={nivel} android_hyphenationFrequency="none" style={quebra}
      onLayout={({ nativeEvent: { layout } }) => {
        if (!compacto && layout.height > limiteDeDuasLinhas + 1) setCompacto(true);
      }}>{nome}</Texto>
  );
}

/** Em listas compactas, mostrar o nome completo é uma ação separada do item. */
export function NomeCompactoDoExercicio({ nome, forte = false }: { nome: string; forte?: boolean }) {
  const container = useRef<View>(null);
  const [altura, medir] = useState(0);
  const [alturaCompacta, medirCompacta] = useState(0);
  const [corteWeb, setCorteWeb] = useState(false);
  const { fatorTexto } = useTema();
  const web = Platform.OS === 'web';
  const verificarCorteWeb = useCallback(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined' || !(container.current instanceof HTMLElement)) return;
    const texto = container.current.firstElementChild;
    if (texto) setCorteWeb(texto.scrollHeight > texto.clientHeight + 1);
  }, []);
  useEffect(() => verificarCorteWeb(), [verificarCorteWeb, nome, fatorTexto]);
  const cortado = web ? corteWeb : alturaCompacta > 0 && altura > alturaCompacta + 1;
  return (
    <View style={estilos.linha}>
      <View ref={container} style={estilos.container} onLayout={web ? verificarCorteWeb : undefined}>
        <Texto variante={forte ? 'bloco' : 'corpo'} numberOfLines={2} accessibilityLabel={nome}
          android_hyphenationFrequency="none" style={quebra}
          onLayout={web ? verificarCorteWeb : (e) => medirCompacta(e.nativeEvent.layout.height)}>{nome}</Texto>
        {!web && <Texto variante={forte ? 'bloco' : 'corpo'} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          android_hyphenationFrequency="none" pointerEvents="none" style={estilos.medicao}
          onLayout={(e) => medir(e.nativeEvent.layout.height)}>{nome}</Texto>}
      </View>
      {cortado && <DicaDeTexto rotulo="Ver nome completo do exercício" texto={`Nome completo: ${nome}`} />}
    </View>
  );
}

/** O Próximo fixo do rodapé, na cor de ação cheia (22/12); `secundario` quando outro botão é o principal da tela. */
export function BotaoProximoDoExercicio({ nome, rotulo, secundario = false, aoTocar }: {
  nome: string; rotulo: string; secundario?: boolean; aoTocar: () => void;
}) {
  return (
    <View style={estilos.linha}>
      <View style={estilos.container}>
        <Botao rotulo={`${rotulo}: ${nome} ›`} rotuloAcessivel={`${rotulo}: ${nome}`}
          tipo={secundario ? 'secundario' : 'acaoCheia'} cheio aoTocar={aoTocar} />
      </View>
      {nome.length > 36 && <DicaDeTexto rotulo="Ver nome completo do próximo exercício" texto={nome} />}
    </View>
  );
}

const estilos = StyleSheet.create({
  container: { minWidth: 0, flexShrink: 1, flexGrow: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0 },
  medicao: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
});
