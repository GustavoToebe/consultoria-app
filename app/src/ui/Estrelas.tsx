import { Star } from 'lucide-react-native';
import { useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../tema/tokens';
import { MensagemDeErro, useAnunciarErro } from './Campo';
import { sobre } from './sobre';
import { Texto } from './Texto';

const NOTAS = [1, 2, 3, 4, 5] as const;

/** Estrela cheia ou só o contorno: neutras (`docs/design-e-front.md` 4.5), a diferença é a forma, não a cor. */
function Estrela({ cheia, lado }: { cheia: boolean; lado: number }) {
  const { cores } = useTema();
  return <Star size={lado} color={cheia ? cores.texto : cores.bordaCampo} fill={cheia ? cores.texto : 'transparent'} strokeWidth={1.75} aria-hidden />;
}

/** A nota de uma avaliação, só leitura. */
export function Estrelas({ nota, lado = 16 }: { nota: number; lado?: number }) {
  return (
    <View role="img" aria-label={`${nota} de 5 estrelas`} style={estilos.linha}>
      {NOTAS.map((n) => <Estrela key={n} cheia={n <= nota} lado={lado} />)}
    </View>
  );
}

/** Uma estrela e o número ("4,9"), para cartão e cabeçalho; quem usa diz a nota por extenso ao leitor de tela. */
export function EstrelaCheia({ lado = 16 }: { lado?: number }) {
  return <Estrela cheia lado={lado} />;
}

/** Dar a nota: cinco botões de rádio com alvo de 44 px. Não é o `SeletorDeNota`: "1 a 5 estrelas" é o que a página mostra. */
export function EscolhaDeEstrelas({ rotulo, valor, aoMudar, erro }: {
  rotulo: string; valor: number | null; aoMudar: (nota: number) => void; erro?: string | null;
}) {
  const { cores } = useTema();
  const botoes = useRef<(View | null)[]>([]);
  useAnunciarErro(erro, rotulo);
  // Na web, o teclado do grupo de rádio (APG): um item no Tab, as setas mudam a nota e o Espaço escolhe.
  const teclado = (n: number) => (Platform.OS !== 'web' ? null : {
    tabIndex: n === (valor ?? 1) ? 0 : -1,
    onKeyDown: (e: { key: string; preventDefault: () => void }) => {
      const passo = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!passo && e.key !== ' ') return;
      e.preventDefault();
      const nota = Math.min(5, Math.max(1, n + passo));
      aoMudar(nota);
      botoes.current[nota]?.focus();
    },
  }) as object | null;
  return (
    <View style={estilos.campo}>
      <Texto variante="rotulo" cor={cores.texto}>{rotulo}</Texto>
      <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} aria-invalid={!!erro} style={estilos.linhaDeBotoes}>
        {NOTAS.map((n) => (
          <Pressable key={n} ref={(no) => { botoes.current[n] = no; }} {...teclado(n)} accessibilityRole="radio" accessibilityState={{ checked: n === valor }} aria-checked={n === valor}
            accessibilityLabel={plural(n, 'estrela', 'estrelas')} onPress={() => aoMudar(n)}
            style={(estado) => [estilos.botao, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
            <Estrela cheia={valor !== null && n <= valor} lado={32} />
          </Pressable>
        ))}
        {valor === null ? null : <Texto variante="suave" aria-hidden>{`${valor} de 5`}</Texto>}
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', gap: 2 },
  campo: { gap: espaco(0.5) },
  // O desenho da primeira estrela alinha com o rótulo: o recuo do alvo é devolvido.
  linhaDeBotoes: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(0.5), marginLeft: -espaco(0.75) },
  botao: { width: ALVO_TOQUE, height: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center' },
});
