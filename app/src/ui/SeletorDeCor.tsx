import { Check } from 'lucide-react-native';
import { type ReactNode, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { colunasSemBuraco } from '../dominio/colunasSemBuraco';
import { type AparenciaDoChip, corIgual, type Hex } from '../dominio/corDaTag';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { BotaoCorPersonalizada, comTitulo } from './BotaoCorPersonalizada';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useFaixaDeLargura } from './useFaixaDeLargura';

/** Anel de 32 px (28/11: dez cores cabem numa linha do painel; WCAG 2.5.8 pede 24) e bolinha de 24. */
const ANEL = 32;
const BOLINHA = 24;
const VAO = espaco(0.5);
/** Numa área larga as bolinhas ficam juntas, à esquerda, em vez de se espalharem pela linha. */
const CELULA_MAXIMA = 56;
type Focavel = { focus: () => void };

const dentro = (grupo: unknown, alvo: unknown) => typeof Node !== 'undefined' && grupo instanceof Node && alvo instanceof Node && grupo.contains(alvo);

/** A bolinha com a cor como ela aparece no uso (quem usa diz por `pintar`), o ✓ e o contorno quando some no fundo. */
function Bolinha({ aparencia, marcada }: { aparencia: AparenciaDoChip; marcada: boolean }) {
  return (
    <View aria-hidden style={[estilos.bolinha, { backgroundColor: aparencia.fundo, borderColor: aparencia.borda ?? aparencia.fundo }]}>
      {marcada ? <Check size={14} color={aparencia.texto} strokeWidth={3} /> : null}
    </View>
  );
}

/** Uma cor pronta: o valor que se grava (hex ou chave) e o nome (dica do mouse e leitor de tela: "Cor: Azul"). */
export interface CorPronta<T extends string> { valor: T; rotulo: string }

interface Props<T extends string> {
  /** Nome do grupo ("Cor da tag Online"): sem ele, N grupos iguais na leitura. */
  rotulo: string;
  prontas: readonly CorPronta<T>[];
  /** Uma das prontas ou o hex da personalizada. */
  valor: T | Hex;
  /** O hex em que o seletor livre abre (a cor escolhida, já no tema). */
  hex: string;
  /** Como a cor aparece no uso: fundo da bolinha, ✓ e contorno. */
  pintar: (valor: T | Hex) => AparenciaDoChip;
  /** A prévia dentro do seletor livre, na cor em edição (`largura`: a útil da caixa). */
  previa: (hex: Hex, largura: number) => ReactNode;
  aoEscolher: (valor: T | Hex) => void;
  /** Cada mudança com o seletor livre aberto; `null` ao fechar. */
  aoPrever?: (hex: Hex | null) => void;
  /** Altura do alvo de toque de cada cor; o desenho não muda. 32 (padrão) no painel denso das tags, 44 nos formulários. */
  alvo?: number;
  /** O nome da escolhida, escrito embaixo das bolinhas. */
  nomeDaEscolhida?: string;
  desabilitado?: boolean;
  /** Gravando outra coisa: as bolinhas não respondem (apagadas), mas continuam focáveis. */
  ocupado?: boolean;
}

/**
 * O seletor de cor do app (22/12, extraído das tags): cores prontas em bolinhas e o botão "Personalizada" (conta-gotas), que
 * abre o seletor livre (`ui/BotaoCorPersonalizada`). Usado nas Tags, na Agenda e na Cor de ação; a lista, o jeito de pintar e
 * a prévia vêm de quem usa. As prontas são um grupo de rádio (regra 17, 28/11: `radiogroup` com o nome do grupo, cada bolinha
 * `radio` com `aria-checked` e o nome, também no `title`); a escolhida tem o anel na cor do texto e o ✓. Teclado do rádio da
 * APG: um só ponto no Tab (a escolhida; com cor personalizada, a primeira), setas, Home e End movem o foco E escolhem,
 * Espaço escolhe a focada. Com `ocupado` nada responde e o foco fica onde está. Com cor personalizada nenhum rádio fica
 * marcado e o "Personalizada" mostra a bolinha dela com o ✓. O seletor livre só chama `aoEscolher` em "Usar esta cor" (uma
 * vez); enquanto está aberto, `aoPrever` recebe a cor em edição e `null` ao fechar.
 */
export function SeletorDeCor<T extends string>({
  rotulo, prontas, valor, hex, pintar, previa, aoEscolher, aoPrever, alvo = ANEL, nomeDaEscolhida, desabilitado, ocupado,
}: Props<T>) {
  const { cores } = useTema();
  const refs = useRef<(Focavel | null)[]>([]);
  const linha = useRef<View>(null);
  const indice = prontas.findIndex((c) => corIgual(c.valor, valor));
  const personalizada = indice < 0;
  // Quem fica no Tab: a escolhida, até as setas levarem o foco a outra (que fica no Tab até sair do grupo).
  const [noTab, setNoTab] = useState<number | null>(null);
  const indiceDoTab = noTab ?? Math.max(0, indice);
  const parado = !!desabilitado || !!ocupado;
  // Células iguais que enchem a linha (11/12, regra sem buraco): 10, 5 ou 2 por linha nas dez tags; antes da medida, todas.
  const { largura, aoMedir } = useFaixaDeLargura();
  const colunas = largura > 0 ? colunasSemBuraco(prontas.length, largura, ANEL, VAO) : prontas.length;
  const celula = largura > 0 ? (largura - 1 - VAO * (colunas - 1)) / colunas : ANEL;

  const escolher = (i: number) => {
    setNoTab(i);
    const cor = prontas[i];
    if (cor && !corIgual(cor.valor, valor)) aoEscolher(cor.valor);
  };
  const aoTeclar = (e: { key: string; repeat?: boolean; preventDefault: () => void }) => {
    const n = prontas.length;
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

  return (
    <View ref={linha} style={estilos.linha}>
      <View role="radiogroup" aria-label={rotulo} accessibilityLabel={rotulo} aria-disabled={parado} onLayout={aoMedir}
        style={[estilos.grupo, { maxWidth: prontas.length * CELULA_MAXIMA }]}
        // O foco saiu do grupo: na volta, o Tab cai de novo na escolhida.
        {...(Platform.OS === 'web' ? { onKeyDown: aoTeclar, onBlur: (e: { currentTarget: unknown; relatedTarget?: unknown }) => { if (!dentro(e.currentTarget, e.relatedTarget)) setNoTab(null); } } : null)}>
        {prontas.map((c, i) => {
          const marcada = i === indice;
          return (
            <View key={c.valor} style={[estilos.celula, { width: celula }]}>
              <Pressable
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
                style={[estilos.alvo, { height: alvo, width: Math.max(ANEL, Math.min(alvo, celula)), opacity: parado ? 0.5 : 1 }]}>
                {(estado) => (
                  <View style={[estilos.anel, {
                    borderColor: marcada ? cores.texto : 'transparent',
                    backgroundColor: sobre(estado) && !parado ? cores.sobre : 'transparent',
                  }]}>
                    <Bolinha aparencia={pintar(c.valor)} marcada={marcada} />
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
      {/* Decorativo para o leitor de tela: a bolinha marcada já diz o nome. */}
      {nomeDaEscolhida ? <Texto aria-hidden importantForAccessibility="no-hide-descendants" variante="pequeno" cor={cores.texto}>{nomeDaEscolhida}</Texto> : null}
      <BotaoCorPersonalizada forma="pilula" cor={hex} escolhida={personalizada} area={linha} parado={parado} desabilitado={desabilitado} alvo={alvo}
        amostraDaCor={<Bolinha aparencia={pintar(valor)} marcada />} aoPrever={aoPrever} aoEscolher={aoEscolher} previa={previa} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // As prontas em cima (cada uma no centro da sua célula) e o "Personalizada" na linha de baixo, à esquerda.
  linha: { gap: espaco(1), alignItems: 'flex-start' },
  grupo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: VAO, alignSelf: 'stretch' },
  celula: { alignItems: 'center' },
  alvo: { alignItems: 'center', justifyContent: 'center', borderRadius: ANEL / 2 },
  anel: { width: ANEL, height: ANEL, borderRadius: ANEL / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bolinha: { width: BOLINHA, height: BOLINHA, borderRadius: BOLINHA / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
