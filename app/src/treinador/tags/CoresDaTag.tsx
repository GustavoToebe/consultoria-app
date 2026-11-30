import { Check, Pipette } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { CorDaTag } from '../../api/tipos';
import { aparenciaDoChip, hexDaTag, mesmaCor } from '../../dominio/corDaTag';
import type { Retangulo } from '../../dominio/selosDaLinhaDeAluno';
import { COR_DAS_TAGS } from '../../dominio/tagsDeAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { SeletorDeCorPersonalizada } from './SeletorDeCorPersonalizada';

/** Alvo de 32 px (pedido de 28/11: dez cores cabem numa linha do painel; WCAG 2.5.8 pede 24) e bolinha de 24. */
const ALVO = 32;
const BOLINHA = 24;
type Focavel = { focus: () => void };

/** O react-native-web não repassa `title`: vai direto no elemento (só na web; reforço do mouse, nunca o único caminho). */
const dentro = (grupo: unknown, alvo: unknown) => typeof Node !== 'undefined' && grupo instanceof Node && alvo instanceof Node && grupo.contains(alvo);
const comTitulo = (dica: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', dica);
};

/** A bolinha com a cor como o chip a pinta no tema (o que se escolhe é o que aparece), o ✓ e o contorno quando some. */
function Bolinha({ cor, marcada, superficie }: { cor: string; marcada: boolean; superficie: string }) {
  const { fundo, texto, borda } = aparenciaDoChip(cor, superficie);
  return (
    <View aria-hidden style={[estilos.bolinha, { backgroundColor: fundo, borderColor: borda ?? fundo }]}>
      {marcada ? <Check size={14} color={texto} strokeWidth={3} /> : null}
    </View>
  );
}

/**
 * A cor da tag: os 10 atalhos (`COR_DAS_TAGS`) em bolinhas de 24 px com alvo de 32 e o botão "Personalizada" (conta-gotas)
 * que abre o seletor livre (`SeletorDeCorPersonalizada`). Atalhos = grupo de rádio (regra 17, 28/11: `radiogroup` com o
 * nome do grupo, cada bolinha `radio` com `aria-checked` e o nome, "Cor: Verde-água", e o nome no `title`); a escolhida
 * tem o anel na cor do texto e o ✓. Teclado do rádio da APG: um só ponto no Tab (a escolhida; com cor personalizada, a
 * primeira), setas, Home e End movem o foco E escolhem, Espaço escolhe a focada. No painel da tag cada atalho grava na
 * hora; com `ocupado` (uma gravação em curso) nada responde e o foco fica onde está. Com cor personalizada nenhum rádio
 * fica marcado e o "Personalizada" mostra a cor, o anel e o ✓. O seletor livre só grava em "Usar esta cor" (uma vez);
 * enquanto ele está aberto, `aoPrever` recebe a cor em edição (a prévia "Como aparece") e `null` ao fechar.
 */
export function CoresDaTag({ rotulo, valor, nomeDaTag, aoEscolher, aoPrever, desabilitado, ocupado }: {
  /** Nome do grupo, com o nome da tag na linha ("Cor da tag Online"): sem ele, N grupos iguais na leitura. */
  rotulo: string; valor: CorDaTag; nomeDaTag: string; aoEscolher: (cor: CorDaTag) => void;
  aoPrever?: (cor: CorDaTag | null) => void; desabilitado?: boolean;
  /** Gravando outra coisa: as bolinhas não respondem (apagadas), mas continuam focáveis. */
  ocupado?: boolean;
}) {
  const { cores } = useTema();
  const refs = useRef<(Focavel | null)[]>([]);
  const botao = useRef<View>(null);
  const linha = useRef<View>(null);
  const indice = COR_DAS_TAGS.findIndex((c) => mesmaCor(c.valor, valor));
  const personalizada = indice < 0;
  // Quem fica no Tab: a escolhida, até as setas levarem o foco a outra (que fica no Tab até sair do grupo).
  const [noTab, setNoTab] = useState<number | null>(null);
  const indiceDoTab = noTab ?? Math.max(0, indice);
  const parado = !!desabilitado || !!ocupado;
  // O botão e a linha inteira, medidos na janela: o seletor abre fora dos dois.
  const [aberto, setAberto] = useState<{ ancora: Retangulo; area: Retangulo } | null>(null);
  // Já fechou: uma prévia que chegue depois (o blur do campo HEX no Esc) não volta a pintar o "Como aparece".
  const seletorAberto = useRef(false);

  const escolher = (i: number) => {
    setNoTab(i);
    const cor = COR_DAS_TAGS[i];
    if (cor && !mesmaCor(cor.valor, valor)) aoEscolher(cor.valor);
  };
  const aoTeclar = (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    const n = COR_DAS_TAGS.length;
    const de = indiceDoTab;
    if (e.key === ' ') {
      e.preventDefault();
      if (!parado && !e.repeat) escolher(de);
      return;
    }
    const destino = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (de + 1) % n
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (de - 1 + n) % n
        : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (destino === null) return;
    e.preventDefault();
    if (parado) return;
    refs.current[destino]?.focus();
    escolher(destino);
  };

  const abrir = () => {
    if (parado) return;
    botao.current?.measureInWindow((x, y, w, h) => {
      const ancora = { x, y, w, h };
      const abrirCom = (area: Retangulo) => { seletorAberto.current = true; setAberto({ ancora, area }); };
      if (linha.current) linha.current.measureInWindow((lx, ly, lw, lh) => abrirCom({ x: lx, y: ly, w: lw, h: lh }));
      else abrirCom(ancora);
    });
  };
  const fechar = () => {
    seletorAberto.current = false;
    setAberto(null);
    aoPrever?.(null);
    // O Modal sai do DOM e o foco cairia no corpo da página: volta ao "Personalizada".
    if (Platform.OS === 'web') setTimeout(() => (botao.current as unknown as HTMLElement | null)?.focus?.(), 0);
  };
  const rotuloDoBotao = personalizada ? `Cor personalizada: ${hexDaTag(valor)}, escolhida` : 'Cor personalizada';

  return (
    <View ref={linha} style={estilos.linha}>
      <View role="radiogroup" aria-label={rotulo} accessibilityLabel={rotulo} aria-disabled={parado} style={estilos.grupo}
        // O foco saiu do grupo: na volta, o Tab cai de novo na escolhida.
        {...(Platform.OS === 'web' ? { onKeyDown: aoTeclar, onBlur: (e: { currentTarget: unknown; relatedTarget?: unknown }) => { if (!dentro(e.currentTarget, e.relatedTarget)) setNoTab(null); } } : null)}>
        {COR_DAS_TAGS.map((c, i) => {
          const marcada = i === indice;
          return (
            <Pressable
              key={c.valor}
              ref={(no) => { refs.current[i] = no as Focavel | null; comTitulo(c.rotulo)(no); }}
              role="radio"
              accessibilityRole="radio"
              accessibilityLabel={`Cor: ${c.rotulo}`}
              aria-checked={marcada}
              accessibilityState={{ checked: marcada, disabled: parado }}
              aria-disabled={parado}
              // Só o `desabilitado` de verdade tira o toque; o `ocupado` ignora no `onPress` para o foco não cair.
              disabled={desabilitado}
              tabIndex={i === indiceDoTab ? 0 : -1}
              onPress={() => { if (!parado) escolher(i); }}
              style={(estado) => [estilos.alvo, {
                borderColor: marcada ? cores.texto : 'transparent',
                backgroundColor: sobre(estado) && !parado ? cores.sobre : 'transparent',
                opacity: parado ? 0.5 : 1,
              }]}>
              <Bolinha cor={c.valor} marcada={marcada} superficie={cores.superficie} />
            </Pressable>
          );
        })}
      </View>
      <Pressable
        ref={(no) => { botao.current = no; comTitulo('Escolher qualquer cor')(no); }}
        accessibilityRole="button"
        accessibilityLabel={rotuloDoBotao}
        aria-haspopup="dialog"
        aria-expanded={!!aberto}
        accessibilityState={{ expanded: !!aberto, disabled: parado }}
        aria-disabled={parado}
        disabled={desabilitado}
        onPress={abrir}
        style={(estado) => [estilos.personalizada, {
          borderColor: personalizada ? cores.texto : cores.bordaCampo,
          borderWidth: personalizada ? 2 : 1,
          backgroundColor: sobre(estado) && !parado ? cores.sobre : 'transparent',
          opacity: parado ? 0.5 : 1,
        }]}>
        {personalizada ? <Bolinha cor={valor} marcada superficie={cores.superficie} /> : (
          <View aria-hidden style={estilos.icone}><Pipette size={16} color={cores.texto} strokeWidth={2} /></View>
        )}
        <Texto style={[estilos.textoDoBotao, { color: cores.texto }]}>Personalizada</Texto>
      </Pressable>
      {aberto ? (
        <SeletorDeCorPersonalizada ancora={aberto.ancora} area={aberto.area} cor={valor} nomeDaTag={nomeDaTag}
          aoMudar={(c) => { if (seletorAberto.current) aoPrever?.(c); }} aoCancelar={fechar}
          aoAplicar={(c) => { fechar(); if (!mesmaCor(c, valor)) aoEscolher(c); }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Os dez atalhos numa linha (4 px entre os alvos: 356 px); o "Personalizada" ao lado quando cabe, senão na linha de baixo.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(1) },
  grupo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5) },
  alvo: { width: ALVO, height: ALVO, borderRadius: ALVO / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bolinha: { width: BOLINHA, height: BOLINHA, borderRadius: BOLINHA / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  // Pílula de 32 px (como os alvos), com o conta-gotas ou a cor escolhida antes do texto.
  personalizada: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), height: ALVO, borderRadius: ALVO / 2, paddingLeft: 3, paddingRight: espaco(1.5) },
  icone: { width: BOLINHA, height: BOLINHA, alignItems: 'center', justifyContent: 'center' },
  textoDoBotao: { fontFamily: fontes.medio, fontSize: 13, lineHeight: 18 },
});
