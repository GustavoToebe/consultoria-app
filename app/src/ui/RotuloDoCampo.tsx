import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Lock } from 'lucide-react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../tema/tokens';
import { DicaDeTexto } from './DicaDeTexto';
import type { ItemComIcone } from './ListaComIcones';
import { Selo } from './Selo';
import { Texto } from './Texto';
import { useRotuloSemCorte } from './useRotuloSemCorte';

/** O selo de privacidade de um rótulo: o texto curto e a explicação dele (na dica; com `itens`, a lista com ícones). */
export interface PrivacidadeDoRotulo { texto: string; dica: string; itens?: readonly ItemComIcone[] }

const largura = (e: LayoutChangeEvent) => Math.ceil(e.nativeEvent.layout.width);

/**
 * Rótulo de campo (21/12): `[Rótulo (opcional)] [ⓘ]` à esquerda e o `selo` à direita, no mesmo centro. A altura é sempre a do
 * texto, a do rótulo do `Campo` e da `Escolha`: o ⓘ e o selo passam dela sem empurrar nada, então campos lado a lado começam
 * juntos com ou sem eles. Faltou espaço, nesta ordem (22/12): o selo vira só o cadeado (a dica continua), o "(opcional)" sai e o
 * texto quebra em duas linhas; nunca corta com "…" (`useRotuloSemCorte`) e o ⓘ nunca desce. O campo vai com `rotuloOculto` e o
 * leitor de tela lê o rótulo dele; este é só o desenho.
 */
export function RotuloDoCampo({ rotulo, dica, itensDaDica, selo }: {
  rotulo: string;
  dica?: string;
  /** Duas ou mais ideias na dica: a lista com ícones (`dica` continua sendo o texto lido). */
  itensDaDica?: readonly ItemComIcone[];
  selo?: PrivacidadeDoRotulo;
}) {
  const { cores } = useTema();
  const semCorte = useRotuloSemCorte(rotulo);
  const [linha, setLinha] = useState(0);
  // As larguras naturais, medidas só com o selo inteiro: com ele encolhido, valem as últimas (para saber quando volta a caber).
  const [texto, setTexto] = useState(0);
  const [pilula, setPilula] = useState(0);
  const compacto = !!selo && linha > 0 && texto + pilula + espaco(1) > linha;
  return (
    <View testID="rotulo-do-campo" style={estilos.linha} onLayout={(e) => { setLinha(largura(e)); semCorte.aoMedir(e); }}>
      <View style={[estilos.esquerda, selo && !compacto ? null : estilos.encolhe]} onLayout={(e) => { if (!compacto) setTexto(largura(e)); }}>
        <Texto variante="rotulo" cor={cores.texto} aria-hidden style={estilos.encolhe}>{semCorte.texto}</Texto>
        {dica ? (
          <View style={[estilos.semAltura, estilos.dica]}>
            <DicaDeTexto rotulo={`Sobre ${rotulo.replace(/ \(opcional\)$/, '')}`} texto={dica} itens={itensDaDica} />
          </View>
        ) : null}
      </View>
      {selo ? (
        <View style={estilos.semAltura} onLayout={(e) => { if (!compacto) setPilula(largura(e)); }}><SeloDePrivacidade {...selo} compacto={compacto} /></View>
      ) : null}
    </View>
  );
}

/**
 * Selo de privacidade (o cadeado e o texto curto): CPF, tags, objetivo, lesão, exames. Neutro, em pílula, para não se confundir
 * com situação. A própria pílula abre a explicação (mouse, foco ou toque), sem um ⓘ ao lado. `compacto`: só o cadeado.
 */
export function SeloDePrivacidade({ texto, dica, itens, compacto = false }: PrivacidadeDoRotulo & { compacto?: boolean }) {
  const { cores } = useTema();
  return (
    <DicaDeTexto rotulo={texto} texto={dica} itens={itens} estiloDoAlvo={[estilos.alvo, compacto ? estilos.alvoCompacto : null]}
      desenho={() => (compacto ? (
        <View style={[estilos.cadeado, { backgroundColor: cores.superficie3, borderColor: cores.borda }]}><Lock size={12} color={cores.texto} strokeWidth={2.5} /></View>
      ) : <Selo texto={texto} Icone={Lock} pilula />)} />
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  esquerda: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  encolhe: { flexShrink: 1 },
  // Fora da conta da altura: o alvo de 44 fica centrado na linha do texto e passa dela por cima e por baixo.
  semAltura: { height: 0, justifyContent: 'center', flexShrink: 0 },
  // O alvo tem 13 px de folga em volta do ícone: a margem deixa o ⓘ a 7 px do rótulo, e o fundo do hover não cobre a última letra.
  dica: { marginHorizontal: -espaco(0.75) },
  alvo: { minHeight: ALVO_TOQUE, minWidth: ALVO_TOQUE, justifyContent: 'center' },
  // No fim da linha do rótulo: o cadeado encosta na borda do campo.
  alvoCompacto: { alignItems: 'flex-end' },
  cadeado: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
